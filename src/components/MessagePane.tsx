import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDown, Copy, CornerUpLeft, FileText, Hash, Menu, Paperclip, Pencil, SendHorizontal, Smile, SmilePlus, Trash2, Users, X } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { EmojiPicker } from "@/components/EmojiPicker";
import { UserPopover } from "@/components/UserPopover";
import { Markdown } from "@/lib/markdown";
import { QUICK_REACTIONS, replaceShortcodes, searchEmoji } from "@/lib/emoji";
import { ChannelType, type Attachment, type Channel, type Message, type User } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { newer, useStore } from "@/store";

const GROUP_MS = 7 * 60 * 1000;

function useDisplayName(user: User, guildId?: string | null) {
  const nick = useStore((s) => (guildId ? s.members[guildId]?.find((x) => x.user.id === user.id)?.nick : undefined));
  return nick || user.global_name || user.username;
}

/** Messages relayed through a webhook share one author id, so group by the shown name too. */
const authorKey = (m: Message) => (m.webhook_id ? `${m.webhook_id}:${m.author.username}` : m.author.id);

function AttachmentView({ a }: { a: Attachment }) {
  const isImage = a.content_type?.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(a.filename);
  if (isImage)
    return (
      <a href={a.url} target="_blank" rel="noreferrer" className="mt-1 block w-fit">
        <img src={a.proxy_url || a.url} alt={a.filename} className="max-h-80 max-w-[min(100%,420px)] rounded-lg" />
      </a>
    );
  return (
    <a href={a.url} target="_blank" rel="noreferrer" className="mt-1 flex w-fit items-center gap-3 rounded-lg border border-line bg-sidebar px-3 py-2">
      <FileText className="h-8 w-8 text-muted" />
      <div>
        <div className="text-sm text-sky-400 hover:underline">{a.filename}</div>
        <div className="text-xs text-faint">{(a.size / 1024).toFixed(1)} KB</div>
      </div>
    </a>
  );
}

function ReplyPreview({ m, guildId, onJump }: { m: Message; guildId?: string | null; onJump: (id: string) => void }) {
  const ref = m.referenced_message;
  const name = useDisplayName(ref?.author ?? m.author, guildId);
  return (
    <div className="relative mb-0.5 ml-14 flex min-w-0 items-center gap-1.5 text-[13px] text-muted before:absolute before:-left-9 before:top-1/2 before:h-2.5 before:w-8 before:rounded-tl-md before:border-l-2 before:border-t-2 before:border-line">
      {ref ? (
        <>
          <UserAvatar user={ref.author} size={16} />
          <span className="shrink-0 font-semibold text-fg/80">@{name}</span>
          <button onClick={() => onJump(ref.id)} className="truncate text-left hover:text-fg">
            {ref.content ? replaceShortcodes(ref.content) : ref.attachments?.length ? "Click to see attachment" : "…"}
          </button>
        </>
      ) : (
        <span className="italic">Original message was deleted</span>
      )}
    </div>
  );
}

function ToolbarButton({ label, onClick, danger, children }: { label: string; onClick?: (e: React.MouseEvent) => void; danger?: boolean; children: ReactNode }) {
  return (
    <Tooltip label={label} side="top">
      <button onClick={onClick} aria-label={label} className={cn("flex h-8 w-8 items-center justify-center text-muted hover:bg-hover", danger ? "hover:text-danger" : "hover:text-fg")}>
        {children}
      </button>
    </Tooltip>
  );
}

function MessageRow({
  m,
  grouped,
  guildId,
  canDelete,
  editing,
  highlight,
  onReply,
  onEdit,
  onStopEdit,
  onJump,
}: {
  m: Message;
  grouped: boolean;
  guildId?: string | null;
  canDelete: boolean;
  editing: boolean;
  highlight: boolean;
  onReply: () => void;
  onEdit: () => void;
  onStopEdit: () => void;
  onJump: (id: string) => void;
}) {
  const meId = useStore((s) => s.me?.id);
  const toggleReaction = useStore((s) => s.toggleReaction);
  const deleteMessage = useStore((s) => s.deleteMessage);
  const name = useDisplayName(m.author, guildId);
  const time = new Date(m.timestamp);
  const mine = m.author.id === meId;
  const mentioned = !mine && (m.mentions?.some((u) => u.id === meId) || m.mention_everyone);
  const isReply = !!m.message_reference?.message_id && m.type !== 21;
  const react = (e: string) => toggleReaction(m.channel_id, m.id, { name: e }).catch(() => {});

  async function remove(e: React.MouseEvent) {
    if (!e.shiftKey && !window.confirm("Delete this message?")) return;
    await deleteMessage(m.channel_id, m.id).catch((err) => window.alert((err as Error).message));
  }

  return (
    <div
      id={`msg-${m.id}`}
      className={cn(
        "group relative px-4 py-0.5",
        !grouped && "mt-4",
        mentioned
          ? "bg-amber-400/10 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-amber-400 hover:bg-amber-400/15"
          : "hover:bg-black/10",
        highlight && "bg-accent/15",
      )}
    >
      {isReply && <ReplyPreview m={m} guildId={guildId} onJump={onJump} />}
      <div className="flex gap-4">
        <div className="w-10 shrink-0">
          {grouped ? (
            <span className="invisible -ml-2 block whitespace-nowrap pt-1 text-right text-[10px] text-muted group-hover:visible">
              {time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          ) : (
            <UserPopover user={m.author} guildId={guildId}>
              <button aria-label={`Profile of ${name}`} className="rounded-full">
                <UserAvatar user={m.author} size={40} />
              </button>
            </UserPopover>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {!grouped && (
            <div className="flex items-baseline gap-2">
              <UserPopover user={m.author} guildId={guildId}>
                <button className="font-semibold text-fg hover:underline">{name}</button>
              </UserPopover>
              {(m.author.bot || m.webhook_id) && (
                <span className="rounded bg-accent px-1 text-[10px] font-semibold uppercase text-accent-fg">{m.webhook_id ? "app" : "bot"}</span>
              )}
              <time dateTime={m.timestamp} title={time.toLocaleString()} className="text-xs text-muted">
                {formatTime(time)}
              </time>
            </div>
          )}
          {editing ? (
            <EditBox m={m} onDone={onStopEdit} />
          ) : (
            <div className={cn("whitespace-pre-wrap break-words text-[15px] leading-relaxed", m.pending && "opacity-50")}>
              <Markdown text={m.content} />
              {m.edited_timestamp && <span className="ml-1 text-[10px] text-muted">(edited)</span>}
            </div>
          )}
          {m.attachments?.map((a) => <AttachmentView key={a.id} a={a} />)}
          {!!m.reactions?.length && (
            <div className="mt-1 flex flex-wrap gap-1">
              {m.reactions.map((r) => (
                <button
                  key={r.emoji.id ?? r.emoji.name}
                  onClick={() => toggleReaction(m.channel_id, m.id, r.emoji).catch(() => {})}
                  aria-pressed={!!r.me}
                  aria-label={`${r.emoji.name} ${r.count} reaction${r.count === 1 ? "" : "s"}${r.me ? ", including you" : ""}`}
                  className={cn(
                    "flex h-6 items-center gap-1 rounded-md border px-1.5 text-sm",
                    r.me ? "border-accent bg-accent/20 text-fg" : "border-transparent bg-elevated text-muted hover:border-line",
                  )}
                >
                  <span>{r.emoji.name}</span>
                  <span className="text-xs font-semibold">{r.count}</span>
                </button>
              ))}
              <EmojiPicker
                side="top"
                onPick={react}
                trigger={
                  <button aria-label="Add reaction" className="flex h-6 items-center rounded-md bg-elevated px-1.5 text-muted opacity-0 hover:text-fg group-hover:opacity-100 focus:opacity-100">
                    <SmilePlus className="h-4 w-4" />
                  </button>
                }
              />
            </div>
          )}
        </div>
      </div>
      {!m.pending && !editing && (
        <div className="absolute -top-4 right-4 z-10 hidden overflow-hidden rounded-md border border-line bg-sidebar shadow-md group-focus-within:flex group-hover:flex">
          {QUICK_REACTIONS.slice(0, 3).map((e) => (
            <ToolbarButton key={e} label={`React with ${e}`} onClick={() => react(e)}>
              <span className="text-base">{e}</span>
            </ToolbarButton>
          ))}
          <EmojiPicker
            side="left"
            onPick={react}
            trigger={
              <button aria-label="Add reaction" className="flex h-8 w-8 items-center justify-center text-muted hover:bg-hover hover:text-fg">
                <SmilePlus className="h-4 w-4" />
              </button>
            }
          />
          <ToolbarButton label="Reply" onClick={onReply}>
            <CornerUpLeft className="h-4 w-4" />
          </ToolbarButton>
          {mine && (
            <ToolbarButton label="Edit" onClick={onEdit}>
              <Pencil className="h-4 w-4" />
            </ToolbarButton>
          )}
          <ToolbarButton label="Copy text" onClick={() => navigator.clipboard?.writeText(m.content)}>
            <Copy className="h-4 w-4" />
          </ToolbarButton>
          {canDelete && (
            <ToolbarButton label="Delete (hold Shift to skip confirm)" onClick={remove} danger>
              <Trash2 className="h-4 w-4" />
            </ToolbarButton>
          )}
        </div>
      )}
    </div>
  );
}

function EditBox({ m, onDone }: { m: Message; onDone: () => void }) {
  const edit = useStore((s) => s.editMessage);
  const [text, setText] = useState(m.content);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);
  async function save() {
    if (text === m.content) return onDone();
    try {
      await edit(m.channel_id, m.id, replaceShortcodes(text));
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="my-1">
      <textarea
        ref={ref}
        value={text}
        aria-label="Edit message"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone();
          else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            save();
          }
        }}
        className="w-full resize-none rounded-lg bg-elevated px-3 py-2 text-[15px] focus:outline-none"
      />
      <p className="text-xs text-muted">
        escape to <button className="text-sky-400 hover:underline" onClick={onDone}>cancel</button> • enter to{" "}
        <button className="text-sky-400 hover:underline" onClick={save}>save</button>
      </p>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

function TypingIndicator({ channelId, guildId }: { channelId: string; guildId?: string | null }) {
  const typing = useStore((s) => s.typing[channelId]);
  const members = useStore((s) => (guildId ? s.members[guildId] : undefined));
  const recipients = useStore((s) => s.channels[channelId]?.recipients);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 2000);
    return () => window.clearInterval(t);
  }, []);
  const now = Date.now();
  const ids = Object.entries(typing ?? {})
    .filter(([, exp]) => exp > now)
    .map(([id]) => id);
  const names = ids.map((id) => {
    const member = members?.find((m) => m.user.id === id);
    const user = member?.user ?? recipients?.find((u) => u.id === id);
    return member?.nick || user?.global_name || user?.username || "Someone";
  });
  return (
    <div className="h-6 px-4 text-xs text-muted" aria-live="polite">
      {names.length > 0 && (
        <span>
          <span className="mr-1 inline-flex gap-0.5 align-middle" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
          <strong className="text-fg">{names.length > 3 ? "Several people" : names.join(", ")}</strong> {names.length > 1 ? "are" : "is"} typing…
        </span>
      )}
    </div>
  );
}

type Suggestion = { key: string; label: ReactNode; insert: string };

/** People and channels that can be mentioned from this channel. */
function useMentionables(channel: Channel | undefined) {
  const guildId = channel?.guild_id;
  const members = useStore((s) => (guildId ? s.members[guildId] : undefined));
  const guild = useStore((s) => (guildId ? s.guilds[guildId] : undefined));
  const me = useStore((s) => s.me);
  return useMemo(() => {
    const users: { user: User; name: string }[] = guildId
      ? (members ?? []).map((m) => ({ user: m.user, name: m.nick || m.user.global_name || m.user.username }))
      : [...(channel?.recipients ?? []), ...(me ? [me] : [])].map((u) => ({ user: u, name: u.global_name || u.username }));
    const channels = (guild?.channels ?? []).filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    return { users, channels };
  }, [guildId, members, guild, channel, me]);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Composer({
  channel,
  placeholder,
  replyTo,
  onCancelReply,
  onEditLast,
  files,
  setFiles,
}: {
  channel: Channel;
  placeholder: string;
  replyTo: Message | null;
  onCancelReply: () => void;
  onEditLast: () => void;
  files: File[];
  setFiles: (f: File[]) => void;
}) {
  const channelId = channel.id;
  const send = useStore((s) => s.sendMessage);
  const sendTyping = useStore((s) => s.sendTyping);
  const { users, channels } = useMentionables(channel);
  const replyName = useDisplayName(replyTo?.author ?? { id: "0", username: "" }, channel.guild_id);
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const previews = useMemo(() => files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : null)), [files]);
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);

  useEffect(() => area.current?.focus(), [channelId, replyTo]);

  // Autocomplete for @people, #channels and :emoji: based on the word before the caret.
  const token = /(?:^|\s)([@#:])([\w.-]*)$/.exec(text.slice(0, caret));
  const suggestions: Suggestion[] = useMemo(() => {
    if (!token) return [];
    const [, kind, q] = token as unknown as [string, string, string];
    const ql = q.toLowerCase();
    if (kind === "@")
      return users
        .filter((u) => u.name.toLowerCase().includes(ql) || u.user.username.toLowerCase().includes(ql))
        .slice(0, 8)
        .map((u) => ({
          key: u.user.id,
          insert: `@${u.user.username} `,
          label: (
            <span className="flex items-center gap-2">
              <UserAvatar user={u.user} size={20} /> {u.name} <span className="text-faint">{u.user.username}</span>
            </span>
          ),
        }));
    if (kind === "#")
      return channels
        .filter((c) => (c.name ?? "").toLowerCase().includes(ql))
        .slice(0, 8)
        .map((c) => ({ key: c.id, insert: `#${c.name} `, label: <span className="flex items-center gap-1"><Hash className="h-4 w-4 text-faint" />{c.name}</span> }));
    if (q.length < 2) return [];
    return searchEmoji(ql).map((e) => ({ key: e.code, insert: `${e.char} `, label: <span>{e.char} :{e.code}:</span> }));
  }, [token?.[0], users, channels]); // eslint-disable-line react-hooks/exhaustive-deps

  const sel = Math.min(selected, Math.max(0, suggestions.length - 1));

  function choose(s: Suggestion) {
    setSelected(0);
    const before = text.slice(0, caret).replace(/[@#:][\w.-]*$/, s.insert);
    const next = before + text.slice(caret);
    setText(next);
    setCaret(before.length);
    requestAnimationFrame(() => area.current?.setSelectionRange(before.length, before.length));
  }

  /** Turns "@name" and "#channel" back into Discord mention syntax, and :codes: into emoji. */
  function encode(content: string) {
    let out = replaceShortcodes(content);
    const byLength = [...users].sort((a, b) => b.user.username.length - a.user.username.length);
    for (const u of byLength) out = out.replace(new RegExp(`(^|\\s)@${escapeRe(u.user.username)}(?![\\w.-])`, "g"), `$1<@${u.user.id}>`);
    for (const c of channels) if (c.name) out = out.replace(new RegExp(`(^|\\s)#${escapeRe(c.name)}(?![\\w-])`, "g"), `$1<#${c.id}>`);
    return out;
  }

  async function submit() {
    const content = text;
    const toSend = files;
    if (!content.trim() && toSend.length === 0) return;
    setText("");
    setFiles([]);
    setError(null);
    const reply = replyTo?.id ?? null;
    onCancelReply();
    try {
      await send(channelId, encode(content), toSend, reply);
    } catch (e) {
      setText(content);
      setFiles(toSend);
      setError((e as Error).message);
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((sel + (e.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        choose(suggestions[sel]!);
        return;
      }
    }
    if (e.key === "Escape" && replyTo) {
      onCancelReply();
      return;
    }
    if (e.key === "ArrowUp" && !text) {
      e.preventDefault();
      onEditLast();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="relative px-4">
      {suggestions.length > 0 && (
        <ul role="listbox" aria-label="Suggestions" className="absolute bottom-full left-4 right-4 mb-2 overflow-hidden rounded-lg bg-sidebar py-1 shadow-xl ring-1 ring-line">
          {suggestions.map((s, i) => (
            <li
              key={s.key}
              role="option"
              aria-selected={i === sel}
              onMouseDown={(e) => (e.preventDefault(), choose(s))}
              onMouseEnter={() => setSelected(i)}
              className={cn("cursor-pointer px-3 py-1.5 text-sm", i === sel && "bg-hover")}
            >
              {s.label}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mb-1 text-sm text-danger">{error}</p>}
      <div className="rounded-lg bg-elevated">
        {replyTo && (
          <div className="flex items-center justify-between rounded-t-lg bg-sidebar/70 px-3 py-1.5 text-sm text-muted">
            <span>
              Replying to <strong className="text-fg">{replyName}</strong>
            </span>
            <button onClick={onCancelReply} aria-label="Cancel reply" className="hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-line p-3">
            {files.map((f, i) => (
              <div key={i} className="relative w-28 rounded-md bg-sidebar p-1.5 text-xs">
                {previews[i] ? (
                  <img src={previews[i]!} alt="" className="h-20 w-full rounded object-cover" />
                ) : (
                  <div className="flex h-20 items-center justify-center">
                    <FileText className="h-8 w-8 text-muted" />
                  </div>
                )}
                <div className="mt-1 truncate">{f.name}</div>
                <button
                  onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  aria-label={`Remove ${f.name}`}
                  className="absolute -right-2 -top-2 rounded-full bg-rail p-1 text-muted shadow hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 px-3 py-2">
          <Tooltip label="Attach files" side="top">
            <button onClick={() => fileInput.current?.click()} className="mb-1 text-muted hover:text-fg" aria-label="Attach files">
              <Paperclip className="h-5 w-5" />
            </button>
          </Tooltip>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              setFiles([...files, ...Array.from(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <textarea
            ref={area}
            rows={1}
            value={text}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionStart);
              setSelected(0);
              if (e.target.value) sendTyping(channelId);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.files);
              if (pasted.length) {
                e.preventDefault();
                setFiles([...files, ...pasted]);
              }
            }}
            onKeyDown={onKey}
            className="max-h-60 flex-1 resize-none bg-transparent py-1.5 text-[15px] placeholder:text-faint focus:outline-none"
          />
          <EmojiPicker
            side="top"
            onPick={(e) => {
              const next = text.slice(0, caret) + e + text.slice(caret);
              setText(next);
              setCaret(caret + e.length);
              area.current?.focus();
            }}
            trigger={
              <button className="mb-1 text-muted hover:text-fg" aria-label="Insert emoji">
                <Smile className="h-5 w-5" />
              </button>
            }
          />
          <button onClick={submit} className="mb-1 text-muted hover:text-accent disabled:opacity-30" disabled={!text.trim() && files.length === 0} aria-label="Send">
            <SendHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function DateDivider({ date }: { date: Date }) {
  return (
    <div role="separator" className="mx-4 mb-1 mt-5 flex items-center gap-2 text-xs font-semibold text-muted">
      <span className="h-px flex-1 bg-line" />
      {date.toLocaleDateString([], { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function NewDivider() {
  return (
    <div role="separator" aria-label="New messages" className="relative mx-4 mt-3 h-px bg-danger">
      <span className="absolute -top-2 right-0 rounded-sm bg-danger px-1 text-[10px] font-bold uppercase leading-4 text-white">New</span>
    </div>
  );
}

export function MessagePane({
  channelId,
  showMembers,
  onToggleMembers,
  onOpenNav,
}: {
  channelId: string;
  showMembers: boolean;
  onToggleMembers?: () => void;
  onOpenNav?: () => void;
}) {
  const channel = useStore((s) => s.channels[channelId]);
  const messages = useStore((s) => s.messages[channelId]);
  const hasMore = useStore((s) => s.hasMore[channelId]);
  const loadMessages = useStore((s) => s.loadMessages);
  const setActiveChannel = useStore((s) => s.setActiveChannel);
  const ackChannel = useStore((s) => s.ackChannel);
  const status = useStore((s) => s.status);
  const me = useStore((s) => s.me);
  const guildOwner = useStore((s) => (channel?.guild_id ? s.guilds[channel.guild_id]?.owner_id : undefined));
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prevHeight = useRef<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  // Where "New" goes: the read position when the channel was opened.
  const [readMark] = useState(() => useStore.getState().readStates[channelId]?.last ?? null);
  const lastCount = useRef(0);

  useEffect(() => {
    setActiveChannel(channelId);
    const onVisible = () => document.visibilityState === "visible" && atBottom.current && ackChannel(channelId);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      setActiveChannel(null);
    };
  }, [channelId, setActiveChannel, ackChannel]);

  useEffect(() => {
    atBottom.current = true;
    if (status === "ready") loadMessages(channelId).catch((e) => setError((e as Error).message));
  }, [channelId, status, loadMessages, messages === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the view pinned to the bottom, or preserve position after loading older messages.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const count = messages?.length ?? 0;
    if (prevHeight.current != null) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    } else if (atBottom.current) {
      el.scrollTop = el.scrollHeight;
    } else if (count > lastCount.current) {
      const latest = messages![count - 1]!;
      if (latest.author.id !== me?.id) setUnseen((n) => n + (count - lastCount.current));
      else el.scrollTop = el.scrollHeight;
    }
    lastCount.current = count;
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onScroll() {
    const el = scroller.current!;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    atBottom.current = bottom;
    setScrolledUp(!bottom);
    if (bottom) {
      setUnseen(0);
      ackChannel(channelId);
    }
    if (el.scrollTop < 200 && hasMore && !loadingOlder) {
      setLoadingOlder(true);
      prevHeight.current = el.scrollHeight;
      try {
        await loadMessages(channelId, true);
      } finally {
        setLoadingOlder(false);
      }
    }
  }

  function jumpToPresent() {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }

  function jumpTo(id: string) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(id);
    window.setTimeout(() => setHighlight((h) => (h === id ? null : h)), 1500);
  }

  function editLast() {
    const mine = [...(messages ?? [])].reverse().find((m) => m.author.id === me?.id && !m.pending);
    if (mine) setEditingId(mine.id);
  }

  const isDm = channel?.type === ChannelType.DM || channel?.type === ChannelType.GroupDM;
  const title = isDm ? channel?.name || channel?.recipients?.map((r) => r.global_name || r.username).join(", ") || "Conversation" : (channel?.name ?? "");
  const firstNew = messages?.find((m) => readMark && newer(m.id, readMark) && m.author.id !== me?.id && !m.pending)?.id;

  return (
    <section
      className="relative flex min-w-0 flex-1 flex-col bg-pane"
      aria-label={isDm ? `Conversation with ${title}` : `#${title}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const dropped = Array.from(e.dataTransfer.files);
        if (dropped.length) setFiles([...files, ...dropped]);
      }}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4 shadow-sm">
        {onOpenNav && (
          <button onClick={onOpenNav} className="-ml-1 mr-1 text-muted hover:text-fg md:hidden" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
        )}
        {isDm ? channel?.recipients?.[0] && <UserAvatar user={channel.recipients[0]} size={24} /> : <Hash className="h-5 w-5 shrink-0 text-faint" />}
        <h1 className="truncate font-semibold">{title}</h1>
        {channel?.topic && <span className="ml-2 hidden truncate border-l border-line pl-3 text-sm text-muted sm:inline">{channel.topic}</span>}
        <div className="ml-auto flex items-center gap-3">
          {onToggleMembers && (
            <Tooltip label={showMembers ? "Hide member list" : "Show member list"} side="bottom">
              <button onClick={onToggleMembers} className={cn("hidden hover:text-fg lg:block", showMembers ? "text-fg" : "text-muted")} aria-label="Toggle member list">
                <Users className="h-5 w-5" />
              </button>
            </Tooltip>
          )}
        </div>
      </header>

      <div ref={scroller} onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions" className="flex-1 overflow-y-auto overflow-x-hidden pb-2">
        {messages && !hasMore && (
          <div className="px-4 pb-2 pt-10">
            {isDm && channel?.recipients?.[0] ? (
              <UserAvatar user={channel.recipients[0]} size={64} className="mb-3" />
            ) : (
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-accent-gradient text-accent-fg shadow-lg shadow-accent/25">
                <Hash className="h-9 w-9" />
              </div>
            )}
            <h2 className="text-3xl font-bold">{isDm ? title : `Welcome to #${title}!`}</h2>
            <p className="mt-1 text-muted">{isDm ? `This is the beginning of your direct message history with ${title}.` : `This is the start of the #${title} channel.`}</p>
          </div>
        )}
        {loadingOlder && <p className="py-2 text-center text-xs text-faint">Loading…</p>}
        {error && <p className="p-4 text-sm text-danger">{error}</p>}
        {messages?.map((m, i) => {
          const prev = messages[i - 1];
          const d = new Date(m.timestamp);
          const newDay = !prev || new Date(prev.timestamp).toDateString() !== d.toDateString();
          const isNew = m.id === firstNew;
          const grouped =
            !!prev &&
            !newDay &&
            !isNew &&
            !m.message_reference?.message_id &&
            authorKey(prev) === authorKey(m) &&
            d.getTime() - new Date(prev.timestamp).getTime() < GROUP_MS;
          const canDelete = m.author.id === me?.id || (!!guildOwner && guildOwner === me?.id);
          return (
            <div key={m.nonce ?? m.id}>
              {newDay && <DateDivider date={d} />}
              {isNew && <NewDivider />}
              <MessageRow
                m={m}
                grouped={grouped}
                guildId={channel?.guild_id}
                canDelete={canDelete}
                editing={editingId === m.id}
                highlight={highlight === m.id}
                onReply={() => setReplyTo(m)}
                onEdit={() => setEditingId(m.id)}
                onStopEdit={() => setEditingId(null)}
                onJump={jumpTo}
              />
            </div>
          );
        })}
      </div>

      {scrolledUp && (
        <button
          onClick={jumpToPresent}
          className="absolute bottom-28 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-accent-gradient px-4 py-1.5 text-sm font-medium text-accent-fg shadow-lg"
        >
          {unseen > 0 ? `${unseen} new message${unseen === 1 ? "" : "s"}` : "Jump to present"}
          <ArrowDown className="h-4 w-4" />
        </button>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-accent/20 text-lg font-semibold">
          Drop files to upload to {isDm ? title : `#${title}`}
        </div>
      )}

      {channel && (
        <Composer
          channel={channel}
          placeholder={`Message ${isDm ? "@" : "#"}${title}`}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onEditLast={editLast}
          files={files}
          setFiles={setFiles}
        />
      )}
      <TypingIndicator channelId={channelId} guildId={channel?.guild_id} />
    </section>
  );
}
