import { create } from "zustand";
import { api, getInstance, tokenStore, type Instance } from "@/lib/api";
import { Gateway, Op } from "@/lib/gateway";
import { notifyMessage } from "@/lib/notify";
import { ChannelType, type Channel, type Emoji, type Guild, type Member, type Message, type PrivateUser, type Reaction, type User } from "@/lib/types";
import { snowflakeDate } from "@/lib/utils";

type Status = "idle" | "connecting" | "ready" | "reconnecting" | "closed";

export interface ReadState {
  /** Last message the user has seen in this channel, or null if never read. */
  last: string | null;
  mentions: number;
}

export type SettingsTab = "account" | "profile" | "appearance";

interface State {
  instance: Instance | null;
  status: Status;
  me: PrivateUser | null;
  /** Which User Settings tab is open, or null when settings are closed. */
  settingsTab: SettingsTab | null;
  guilds: Record<string, Guild>;
  guildOrder: string[];
  /** All channels by id: guild channels and DMs. */
  channels: Record<string, Channel>;
  dmIds: string[];
  messages: Record<string, Message[]>;
  hasMore: Record<string, boolean>;
  members: Record<string, Member[]>;
  presences: Record<string, string>;
  /** channelId → userId → expiry timestamp. */
  typing: Record<string, Record<string, number>>;
  readStates: Record<string, ReadState>;
  /** The channel on screen, so new messages there count as read. */
  activeChannelId: string | null;

  start: (token: string) => Promise<void>;
  logout: () => void;
  loadMessages: (channelId: string, older?: boolean) => Promise<void>;
  sendMessage: (channelId: string, content: string, files?: File[], replyTo?: string | null) => Promise<void>;
  editMessage: (channelId: string, messageId: string, content: string) => Promise<void>;
  deleteMessage: (channelId: string, messageId: string) => Promise<void>;
  toggleReaction: (channelId: string, messageId: string, emoji: Emoji) => Promise<void>;
  loadMembers: (guildId: string) => Promise<void>;
  sendTyping: (channelId: string) => void;
  setActiveChannel: (channelId: string | null) => void;
  ackChannel: (channelId: string) => void;
  openDm: (userId: string) => Promise<string>;
  openSettings: (tab: SettingsTab | null) => void;
  /** Merges fields of the signed-in user (from a PATCH response or USER_UPDATE) everywhere they're shown. */
  applyMe: (patch: Partial<PrivateUser> & { token?: string; newToken?: string }) => void;
}

let gateway: Gateway | null = null;

/** Members arrive with `roles` as ids or as full role objects depending on the event; keep ids. */
function normalizeMember(m: any): Member {
  return { ...m, roles: (m.roles ?? []).map((r: any) => (typeof r === "string" ? r : r.id)) };
}

/** Per-channel typing throttle, reset when a message is sent. */
const lastTypingSent: Record<string, number> = {};
/** Per-channel last ack sent, so repeated acks for the same message are skipped. */
const lastAckSent: Record<string, string> = {};

const sortByPosition = (a: Channel, b: Channel) => (a.position ?? 0) - (b.position ?? 0);
const isDmType = (t: number) => t === ChannelType.DM || t === ChannelType.GroupDM;

const isSnowflake = (x: string | null | undefined): x is string => !!x && /^\d+$/.test(x);

/** Is snowflake `a` newer than `b`? Optimistic "pending-…" ids are never newer. */
export const newer = (a: string | null | undefined, b: string | null | undefined) => {
  if (!isSnowflake(a)) return false;
  if (!isSnowflake(b)) return true;
  return BigInt(a) > BigInt(b);
};

/**
 * Spacebar sends guilds in two shapes: the classic one (name, icon, ... at the top level)
 * and the "client state v2" one used by GUILD_CREATE, where those live under `properties`.
 */
function normalizeGuild(raw: any): Guild {
  const g = raw.properties ? { ...raw.properties, ...raw, id: raw.id } : { ...raw };
  delete g.properties;
  g.name ??= "Unnamed server";
  g.roles ??= [];
  g.channels = (g.channels ?? []).map((c: Channel) => ({ ...c, guild_id: g.id })).sort(sortByPosition);
  return g as Guild;
}

/** Applies a reaction add/remove to a message's reaction list. */
function applyReaction(list: Reaction[] | undefined, emoji: Emoji, delta: 1 | -1, mine: boolean): Reaction[] {
  const same = (r: Reaction) => (emoji.id ? r.emoji.id === emoji.id : r.emoji.name === emoji.name);
  const out = [...(list ?? [])];
  const i = out.findIndex(same);
  if (i < 0) {
    if (delta > 0) out.push({ emoji, count: 1, me: mine });
    return out;
  }
  const r = out[i]!;
  const count = r.count + delta;
  if (count <= 0) out.splice(i, 1);
  else out[i] = { ...r, count, me: mine ? delta > 0 : r.me };
  return out;
}

export const useStore = create<State>((set, get) => {
  const upsertMessage = (m: Message) =>
    set((s) => {
      const list = s.messages[m.channel_id];
      if (!list) return {}; // channel not loaded yet; history fetch will include it
      const idx = list.findIndex((x) => x.id === m.id || (m.nonce && x.nonce === m.nonce));
      const next = idx >= 0 ? list.map((x, i) => (i === idx ? { ...m, pending: false } : x)) : [...list, m];
      return { messages: { ...s.messages, [m.channel_id]: next } };
    });

  const patchMessage = (channelId: string, messageId: string, fn: (m: Message) => Message) =>
    set((s) => {
      const list = s.messages[channelId];
      if (!list) return {};
      return { messages: { ...s.messages, [channelId]: list.map((m) => (m.id === messageId ? fn(m) : m)) } };
    });

  const putChannel = (c: Channel) =>
    set((s) => {
      const channels = { ...s.channels, [c.id]: { ...s.channels[c.id], ...c } };
      if (c.guild_id && s.guilds[c.guild_id]) {
        const g = s.guilds[c.guild_id]!;
        const list = g.channels.some((x) => x.id === c.id) ? g.channels.map((x) => (x.id === c.id ? c : x)) : [...g.channels, c];
        return { channels, guilds: { ...s.guilds, [g.id]: { ...g, channels: list.sort(sortByPosition) } } };
      }
      const dmIds = c.guild_id ? s.dmIds : [c.id, ...s.dmIds.filter((x) => x !== c.id)];
      return { channels, dmIds };
    });

  const addGuild = (raw: unknown) =>
    set((s) => {
      const g = normalizeGuild(raw);
      const channels = { ...s.channels };
      for (const c of g.channels) channels[c.id] = c;
      // Joining a server shouldn't light up its whole history as unread.
      const readStates = { ...s.readStates };
      for (const c of g.channels) if (c.last_message_id && !readStates[c.id]) readStates[c.id] = { last: c.last_message_id, mentions: 0 };
      return {
        guilds: { ...s.guilds, [g.id]: g },
        guildOrder: s.guildOrder.includes(g.id) ? s.guildOrder : [...s.guildOrder, g.id],
        channels,
        readStates,
      };
    });

  /** Does this message mention the signed-in user (directly, by role, or @everyone)? */
  const mentionsMe = (m: Message) => {
    const s = get();
    const me = s.me;
    if (!me || m.author.id === me.id) return false;
    if (m.mentions?.some((u) => u.id === me.id)) return true;
    if (m.mention_everyone) return true;
    const guildId = s.channels[m.channel_id]?.guild_id;
    if (guildId && m.mention_roles?.length) {
      const mine = s.members[guildId]?.find((x) => x.user.id === me.id)?.roles ?? [];
      if (m.mention_roles.some((r) => mine.includes(r))) return true;
    }
    return false;
  };

  const onDispatch = (t: string, d: any) => {
    switch (t) {
      case "READY": {
        const guilds: Record<string, Guild> = {};
        const channels: Record<string, Channel> = {};
        for (const raw of d.guilds as any[]) {
          if (raw.unavailable) continue;
          const g = normalizeGuild(raw);
          guilds[g.id] = g;
          for (const c of g.channels) channels[c.id] = c;
        }
        const dms = (d.private_channels ?? []) as Channel[];
        for (const c of dms) channels[c.id] = c;
        dms.sort((a, b) => (BigInt(b.last_message_id ?? b.id) > BigInt(a.last_message_id ?? a.id) ? 1 : -1));

        // Read states come either as { entries: [...] } or a bare array depending on the server version.
        const entries: any[] = Array.isArray(d.read_state) ? d.read_state : (d.read_state?.entries ?? []);
        const readStates: Record<string, ReadState> = {};
        for (const e of entries) readStates[e.channel_id ?? e.id] = { last: e.last_message_id ?? null, mentions: e.mention_count ?? 0 };
        // A guild channel with no read state counts as read up to when we joined, so old history isn't "unread".
        for (const g of Object.values(guilds)) {
          const joined = g.joined_at ? new Date(g.joined_at).getTime() : Infinity;
          for (const c of g.channels) {
            if (readStates[c.id] || !c.last_message_id) continue;
            if (snowflakeDate(c.last_message_id).getTime() <= joined) readStates[c.id] = { last: c.last_message_id, mentions: 0 };
          }
        }

        // A fresh session may have missed events, so drop cached history and let open panes refetch.
        set({ me: d.user, guilds, guildOrder: Object.keys(guilds), channels, dmIds: dms.map((c) => c.id), readStates, messages: {}, hasMore: {}, members: {} });
        break;
      }
      case "USER_UPDATE":
        if (d.id === get().me?.id) get().applyMe(d);
        break;
      case "__AUTH_FAILED":
        get().logout();
        break;
      case "GUILD_CREATE":
        addGuild(d);
        break;
      case "GUILD_UPDATE":
        set((s) => {
          const prev = s.guilds[d.id];
          if (!prev) return {};
          const next = normalizeGuild({ ...prev, ...d, channels: prev.channels });
          return { guilds: { ...s.guilds, [d.id]: next } };
        });
        break;
      case "GUILD_DELETE":
        set((s) => {
          const guilds = { ...s.guilds };
          delete guilds[d.id];
          return { guilds, guildOrder: s.guildOrder.filter((x) => x !== d.id) };
        });
        break;
      case "CHANNEL_CREATE":
      case "CHANNEL_UPDATE":
        putChannel(d);
        break;
      case "CHANNEL_DELETE":
        set((s) => {
          const channels = { ...s.channels };
          delete channels[d.id];
          const g = d.guild_id ? s.guilds[d.guild_id] : undefined;
          return {
            channels,
            dmIds: s.dmIds.filter((x) => x !== d.id),
            guilds: g ? { ...s.guilds, [g.id]: { ...g, channels: g.channels.filter((c) => c.id !== d.id) } } : s.guilds,
          };
        });
        break;
      case "MESSAGE_CREATE": {
        const m = d as Message;
        upsertMessage(m);
        const s = get();
        const mine = m.author.id === s.me?.id;
        const ch = s.channels[m.channel_id];
        const watching = s.activeChannelId === m.channel_id && document.visibilityState === "visible";
        const mention = mentionsMe(m);
        set((s) => {
          const typing = { ...s.typing[m.channel_id] };
          delete typing[m.author.id];
          const prevRead = s.readStates[m.channel_id] ?? { last: null, mentions: 0 };
          const read: ReadState = mine || watching ? { last: m.id, mentions: 0 } : { ...prevRead, mentions: prevRead.mentions + (mention ? 1 : 0) };
          // A DM that gets a new message moves to the top of the list.
          const dmIds = ch && isDmType(ch.type) ? [ch.id, ...s.dmIds.filter((x) => x !== ch.id)] : s.dmIds;
          return {
            typing: { ...s.typing, [m.channel_id]: typing },
            channels: ch ? { ...s.channels, [ch.id]: { ...ch, last_message_id: m.id } } : s.channels,
            readStates: { ...s.readStates, [m.channel_id]: read },
            dmIds,
          };
        });
        if (watching && !mine) get().ackChannel(m.channel_id);
        if (!mine && !watching && (mention || (ch && isDmType(ch.type)))) notifyMessage(m, ch, s.guilds[ch?.guild_id ?? ""]);
        break;
      }
      case "MESSAGE_UPDATE":
        patchMessage(d.channel_id, d.id, (m) => ({ ...m, ...d }));
        break;
      case "MESSAGE_DELETE":
        set((s) => {
          const list = s.messages[d.channel_id];
          if (!list) return {};
          return { messages: { ...s.messages, [d.channel_id]: list.filter((m) => m.id !== d.id) } };
        });
        break;
      case "MESSAGE_DELETE_BULK":
        set((s) => {
          const list = s.messages[d.channel_id];
          if (!list) return {};
          const gone = new Set<string>(d.ids ?? []);
          return { messages: { ...s.messages, [d.channel_id]: list.filter((m) => !gone.has(m.id)) } };
        });
        break;
      case "MESSAGE_REACTION_ADD":
      case "MESSAGE_REACTION_REMOVE": {
        const mine = d.user_id === get().me?.id;
        const add = t === "MESSAGE_REACTION_ADD";
        patchMessage(d.channel_id, d.message_id, (m) => {
          // Our own reactions were applied optimistically; skip the echo if it's already reflected.
          const r = m.reactions?.find((x) => (d.emoji.id ? x.emoji.id === d.emoji.id : x.emoji.name === d.emoji.name));
          if (mine && add === !!r?.me) return m;
          return { ...m, reactions: applyReaction(m.reactions, d.emoji, add ? 1 : -1, mine) };
        });
        break;
      }
      case "MESSAGE_REACTION_REMOVE_ALL":
        patchMessage(d.channel_id, d.message_id, (m) => ({ ...m, reactions: [] }));
        break;
      case "MESSAGE_REACTION_REMOVE_EMOJI":
        patchMessage(d.channel_id, d.message_id, (m) => ({
          ...m,
          reactions: (m.reactions ?? []).filter((r) => (d.emoji.id ? r.emoji.id !== d.emoji.id : r.emoji.name !== d.emoji.name)),
        }));
        break;
      case "MESSAGE_ACK":
        set((s) => ({ readStates: { ...s.readStates, [d.channel_id]: { last: d.message_id, mentions: 0 } } }));
        break;
      case "TYPING_START":
        if (d.user_id === get().me?.id) break;
        set((s) => ({ typing: { ...s.typing, [d.channel_id]: { ...s.typing[d.channel_id], [d.user_id]: Date.now() + 10_000 } } }));
        break;
      case "PRESENCE_UPDATE":
        if (d.user?.id) set((s) => ({ presences: { ...s.presences, [d.user.id]: d.status } }));
        break;
      case "GUILD_MEMBER_ADD":
      case "GUILD_MEMBER_UPDATE":
        set((s) => {
          const list = s.members[d.guild_id];
          if (!list) return {};
          const member = normalizeMember(d);
          const exists = list.some((m) => m.user.id === d.user.id);
          const next = exists ? list.map((m) => (m.user.id === d.user.id ? { ...m, ...member } : m)) : [...list, member];
          return { members: { ...s.members, [d.guild_id]: next } };
        });
        break;
      case "GUILD_MEMBERS_CHUNK": {
        const incoming = (d.members ?? []).map(normalizeMember) as Member[];
        set((s) => {
          const prev = d.chunk_index > 0 ? (s.members[d.guild_id] ?? []) : [];
          const presences = { ...s.presences };
          for (const p of d.presences ?? []) if (p.user?.id) presences[p.user.id] = p.status;
          return { members: { ...s.members, [d.guild_id]: [...prev, ...incoming] }, presences };
        });
        break;
      }
      case "GUILD_MEMBER_REMOVE":
        set((s) => {
          const list = s.members[d.guild_id];
          if (!list) return {};
          return { members: { ...s.members, [d.guild_id]: list.filter((m) => m.user.id !== d.user.id) } };
        });
        break;
    }
  };

  return {
    instance: null,
    status: "idle",
    me: null,
    settingsTab: null,
    guilds: {},
    guildOrder: [],
    channels: {},
    dmIds: [],
    messages: {},
    hasMore: {},
    members: {},
    presences: {},
    typing: {},
    readStates: {},
    activeChannelId: null,

    async start(token) {
      gateway?.close();
      // Leave "idle" right away so routes don't bounce a signed-in user to /login while we discover the instance.
      set({ status: "connecting" });
      const instance = await getInstance();
      set({ instance });
      gateway = new Gateway(instance.gateway, token, onDispatch, (status) => set({ status }));
      gateway.connect();
    },

    logout() {
      gateway?.close();
      gateway = null;
      tokenStore.clear();
      set({
        status: "idle",
        me: null,
        settingsTab: null,
        guilds: {},
        guildOrder: [],
        channels: {},
        dmIds: [],
        messages: {},
        members: {},
        hasMore: {},
        readStates: {},
        activeChannelId: null,
      });
    },

    async loadMessages(channelId, older = false) {
      const existing = get().messages[channelId];
      if (existing && !older) return;
      const before = older && existing?.length ? `&before=${existing[0]!.id}` : "";
      const batch = await api<Message[]>(`/channels/${channelId}/messages?limit=50${before}`);
      const asc = [...batch].reverse();
      set((s) => ({
        messages: { ...s.messages, [channelId]: older ? [...asc, ...(s.messages[channelId] ?? [])] : asc },
        hasMore: { ...s.hasMore, [channelId]: batch.length === 50 },
      }));
    },

    async sendMessage(channelId, content, files = [], replyTo = null) {
      const me = get().me;
      if (!me || (!content.trim() && files.length === 0)) return;
      delete lastTypingSent[channelId];
      const nonce = String(Date.now() * 1000 + Math.floor(Math.random() * 1000));
      const reference = replyTo ? { message_id: replyTo, channel_id: channelId } : undefined;
      const referenced = replyTo ? (get().messages[channelId]?.find((m) => m.id === replyTo) ?? null) : null;
      const optimistic: Message = {
        id: `pending-${nonce}`,
        channel_id: channelId,
        author: me,
        content,
        timestamp: new Date().toISOString(),
        attachments: [],
        nonce,
        pending: true,
        message_reference: reference,
        referenced_message: referenced,
      };
      upsertMessage(optimistic);
      try {
        let msg: Message;
        const payload = { content, nonce, ...(reference ? { message_reference: reference } : {}) };
        if (files.length) {
          const form = new FormData();
          form.append("payload_json", JSON.stringify(payload));
          files.forEach((f, i) => form.append(`files[${i}]`, f, f.name));
          msg = await api<Message>(`/channels/${channelId}/messages`, { method: "POST", body: form });
        } else {
          msg = await api<Message>(`/channels/${channelId}/messages`, { method: "POST", json: payload });
        }
        upsertMessage({ ...msg, nonce });
      } catch (e) {
        set((s) => ({
          messages: { ...s.messages, [channelId]: (s.messages[channelId] ?? []).filter((m) => m.nonce !== nonce) },
        }));
        throw e;
      }
    },

    async editMessage(channelId, messageId, content) {
      const msg = await api<Message>(`/channels/${channelId}/messages/${messageId}`, { method: "PATCH", json: { content } });
      patchMessage(channelId, messageId, (m) => ({ ...m, ...msg }));
    },

    async deleteMessage(channelId, messageId) {
      await api(`/channels/${channelId}/messages/${messageId}`, { method: "DELETE" });
      set((s) => ({ messages: { ...s.messages, [channelId]: (s.messages[channelId] ?? []).filter((m) => m.id !== messageId) } }));
    },

    async toggleReaction(channelId, messageId, emoji) {
      const msg = get().messages[channelId]?.find((m) => m.id === messageId);
      const existing = msg?.reactions?.find((r) => (emoji.id ? r.emoji.id === emoji.id : r.emoji.name === emoji.name));
      const remove = !!existing?.me;
      const code = encodeURIComponent(emoji.id ? `${emoji.name}:${emoji.id}` : emoji.name);
      // Optimistic; the gateway echo is ignored for our own reactions because `me` already matches.
      patchMessage(channelId, messageId, (m) => ({ ...m, reactions: applyReaction(m.reactions, emoji, remove ? -1 : 1, true) }));
      try {
        await api(`/channels/${channelId}/messages/${messageId}/reactions/${code}/@me`, { method: remove ? "DELETE" : "PUT" });
      } catch (e) {
        patchMessage(channelId, messageId, (m) => ({ ...m, reactions: applyReaction(m.reactions, emoji, remove ? 1 : -1, true) }));
        throw e;
      }
    },

    async loadMembers(guildId) {
      if (get().members[guildId]) return;
      // REST /guilds/:id/members omits user objects on Spacebar, so ask the gateway (op 8);
      // the reply arrives as GUILD_MEMBERS_CHUNK events.
      gateway?.send(Op.RequestGuildMembers, { guild_id: guildId, query: "", limit: 0, presences: true });
    },

    sendTyping(channelId) {
      if (Date.now() - (lastTypingSent[channelId] ?? 0) < 8000) return;
      lastTypingSent[channelId] = Date.now();
      api(`/channels/${channelId}/typing`, { method: "POST" }).catch(() => {});
    },

    setActiveChannel(channelId) {
      set({ activeChannelId: channelId });
      if (channelId) get().ackChannel(channelId);
    },

    ackChannel(channelId) {
      const s = get();
      const last = s.channels[channelId]?.last_message_id ?? s.messages[channelId]?.at(-1)?.id;
      if (!last || last.startsWith("pending-")) return;
      const read = s.readStates[channelId];
      if (read && !newer(last, read.last) && read.mentions === 0) return;
      set((s) => ({ readStates: { ...s.readStates, [channelId]: { last, mentions: 0 } } }));
      if (lastAckSent[channelId] === last) return;
      lastAckSent[channelId] = last;
      api(`/channels/${channelId}/messages/${last}/ack`, { method: "POST", json: {} }).catch(() => {});
    },

    openSettings(tab) {
      set({ settingsTab: tab });
    },

    applyMe(patch) {
      const { token, newToken, ...fields } = patch;
      // A password change signs out other sessions and hands this one a fresh token.
      const fresh = newToken ?? token;
      if (fresh) {
        tokenStore.set(fresh);
        gateway?.setToken(fresh);
      }
      const me = get().me;
      if (!me) return;
      // Only keep keys the server actually sent; USER_UPDATE carries the whole user.
      const next: PrivateUser = { ...me, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) };
      const pub: User = { id: next.id, username: next.username, discriminator: next.discriminator, global_name: next.global_name, avatar: next.avatar, bot: next.bot };
      set((s) => {
        const messages: Record<string, Message[]> = {};
        for (const [cid, list] of Object.entries(s.messages))
          messages[cid] = list.some((m) => m.author.id === me.id) ? list.map((m) => (m.author.id === me.id ? { ...m, author: { ...m.author, ...pub } } : m)) : list;
        const members: Record<string, Member[]> = {};
        for (const [gid, list] of Object.entries(s.members)) members[gid] = list.map((m) => (m.user.id === me.id ? { ...m, user: { ...m.user, ...pub } } : m));
        return { me: next, messages, members };
      });
    },

    async openDm(userId) {
      const existing = get().dmIds.find((id) => {
        const c = get().channels[id];
        return c?.type === ChannelType.DM && c.recipients?.length === 1 && c.recipients[0]!.id === userId;
      });
      if (existing) return existing;
      const ch = await api<Channel>("/users/@me/channels", { method: "POST", json: { recipients: [userId] } });
      putChannel(ch);
      return ch.id;
    },
  };
});

/** Is this channel unread for the signed-in user? */
export function isUnread(s: Pick<State, "readStates" | "channels">, channelId: string): boolean {
  const c = s.channels[channelId];
  if (!c?.last_message_id) return false;
  const r = s.readStates[channelId];
  return !r || newer(c.last_message_id, r.last);
}
