import { create } from "zustand";
import { api, getInstance, tokenStore, type Instance } from "@/lib/api";
import { Gateway, Op } from "@/lib/gateway";
import type { Channel, Guild, Member, Message, User } from "@/lib/types";

type Status = "idle" | "connecting" | "ready" | "reconnecting" | "closed";

interface State {
  instance: Instance | null;
  status: Status;
  me: User | null;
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

  start: (token: string) => Promise<void>;
  logout: () => void;
  loadMessages: (channelId: string, older?: boolean) => Promise<void>;
  sendMessage: (channelId: string, content: string, files?: File[]) => Promise<void>;
  loadMembers: (guildId: string) => Promise<void>;
  sendTyping: (channelId: string) => void;
}

let gateway: Gateway | null = null;

/** Members arrive with `roles` as ids or as full role objects depending on the event; keep ids. */
function normalizeMember(m: any): Member {
  return { ...m, roles: (m.roles ?? []).map((r: any) => (typeof r === "string" ? r : r.id)) };
}
let lastTypingSent = 0;

const sortByPosition = (a: Channel, b: Channel) => (a.position ?? 0) - (b.position ?? 0);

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

export const useStore = create<State>((set, get) => {
  const upsertMessage = (m: Message) =>
    set((s) => {
      const list = s.messages[m.channel_id];
      if (!list) return {}; // channel not loaded yet; history fetch will include it
      const idx = list.findIndex((x) => x.id === m.id || (m.nonce && x.nonce === m.nonce));
      const next = idx >= 0 ? list.map((x, i) => (i === idx ? { ...m, pending: false } : x)) : [...list, m];
      return { messages: { ...s.messages, [m.channel_id]: next } };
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
      return {
        guilds: { ...s.guilds, [g.id]: g },
        guildOrder: s.guildOrder.includes(g.id) ? s.guildOrder : [...s.guildOrder, g.id],
        channels,
      };
    });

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
        set({ me: d.user, guilds, guildOrder: Object.keys(guilds), channels, dmIds: dms.map((c) => c.id) });
        break;
      }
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
      case "MESSAGE_CREATE":
        upsertMessage(d);
        set((s) => {
          const typing = { ...s.typing[d.channel_id] };
          delete typing[d.author.id];
          const ch = s.channels[d.channel_id];
          return {
            typing: { ...s.typing, [d.channel_id]: typing },
            channels: ch ? { ...s.channels, [ch.id]: { ...ch, last_message_id: d.id } } : s.channels,
          };
        });
        break;
      case "MESSAGE_UPDATE":
        set((s) => {
          const list = s.messages[d.channel_id];
          if (!list) return {};
          return { messages: { ...s.messages, [d.channel_id]: list.map((m) => (m.id === d.id ? { ...m, ...d } : m)) } };
        });
        break;
      case "MESSAGE_DELETE":
        set((s) => {
          const list = s.messages[d.channel_id];
          if (!list) return {};
          return { messages: { ...s.messages, [d.channel_id]: list.filter((m) => m.id !== d.id) } };
        });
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
    guilds: {},
    guildOrder: [],
    channels: {},
    dmIds: [],
    messages: {},
    hasMore: {},
    members: {},
    presences: {},
    typing: {},

    async start(token) {
      gateway?.close();
      const instance = await getInstance();
      set({ instance, status: "connecting" });
      gateway = new Gateway(instance.gateway, token, onDispatch, (status) => set({ status }));
      gateway.connect();
    },

    logout() {
      gateway?.close();
      gateway = null;
      tokenStore.clear();
      set({ status: "idle", me: null, guilds: {}, guildOrder: [], channels: {}, dmIds: [], messages: {}, members: {}, hasMore: {} });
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

    async sendMessage(channelId, content, files = []) {
      const me = get().me;
      if (!me || (!content.trim() && files.length === 0)) return;
      const nonce = String(Date.now() * 1000 + Math.floor(Math.random() * 1000));
      const optimistic: Message = {
        id: `pending-${nonce}`,
        channel_id: channelId,
        author: me,
        content,
        timestamp: new Date().toISOString(),
        attachments: [],
        nonce,
        pending: true,
      };
      upsertMessage(optimistic);
      try {
        let msg: Message;
        if (files.length) {
          const form = new FormData();
          form.append("payload_json", JSON.stringify({ content, nonce }));
          files.forEach((f, i) => form.append(`files[${i}]`, f, f.name));
          msg = await api<Message>(`/channels/${channelId}/messages`, { method: "POST", body: form });
        } else {
          msg = await api<Message>(`/channels/${channelId}/messages`, { method: "POST", json: { content, nonce } });
        }
        upsertMessage({ ...msg, nonce });
      } catch (e) {
        set((s) => ({
          messages: { ...s.messages, [channelId]: (s.messages[channelId] ?? []).filter((m) => m.nonce !== nonce) },
        }));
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
      if (Date.now() - lastTypingSent < 8000) return;
      lastTypingSent = Date.now();
      api(`/channels/${channelId}/typing`, { method: "POST" }).catch(() => {});
    },
  };
});
