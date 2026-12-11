import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { FileText, Hash, Paperclip, SendHorizontal, Users, X } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { Markdown } from "@/lib/markdown";
import { ChannelType, type Attachment, type Message } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { useStore } from "@/store";

const GROUP_MS = 7 * 60 * 1000;

function displayName(m: Message, guildId?: string | null) {
  const member = guildId ? useStore.getState().members[guildId]?.find((x) => x.user.id === m.author.id) : undefined;
  return member?.nick || m.author.global_name || m.author.username;
}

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

function MessageRow({ m, grouped, guildId }: { m: Message; grouped: boolean; guildId?: string | null }) {
  const time = new Date(m.timestamp);
  return (
    <div className={cn("group relative flex gap-4 px-4 hover:bg-black/10", grouped ? "py-0.5" : "mt-4 py-0.5")}>
      <div className="w-10 shrink-0">
        {grouped ? (
          <span className="invisible block pt-1 text-right text-[11px] text-faint group-hover:visible">
            {time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
        ) : (
          <UserAvatar user={m.author} size={40} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-fg">{displayName(m, guildId)}</span>
            {m.author.bot && <span className="rounded bg-accent px-1 text-[10px] font-semibold uppercase text-white">bot</span>}
            <span className="text-xs text-faint">{formatTime(time)}</span>
          </div>
        )}
        <div className={cn("whitespace-pre-wrap break-words leading-relaxed text-[15px]", m.pending && "opacity-50")}>
          <Markdown text={m.content} />
          {m.edited_timestamp && <span className="ml-1 text-[10px] text-faint">(edited)</span>}
        </div>
        {m.attachments?.map((a) => <AttachmentView key={a.id} a={a} />)}
      </div>
    </div>
  );
}

function TypingIndicator({ channelId, guildId }: { channelId: string; guildId?: string | null }) {
  const typing = useStore((s) => s.typing[channelId]);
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
    const member = guildId ? useStore.getState().members[guildId]?.find((m) => m.user.id === id) : undefined;
    return member?.nick || member?.user.global_name || member?.user.username || "Someone";
  });
  return (
    <div className="h-6 px-4 text-xs text-muted">
      {names.length > 0 && (
        <span>
          <span className="mr-1 inline-flex gap-0.5 align-middle">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
          <strong className="text-fg">{names.slice(0, 3).join(", ")}</strong> {names.length > 1 ? "are" : "is"} typing…
        </span>
      )}
    </div>
  );
}

function Composer({ channelId, placeholder }: { channelId: string; placeholder: string }) {
  const send = useStore((s) => s.sendMessage);
  const sendTyping = useStore((s) => s.sendTyping);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);

  useEffect(() => area.current?.focus(), [channelId]);

  async function submit() {
    const content = text;
    const toSend = files;
    if (!content.trim() && toSend.length === 0) return;
    setText("");
    setFiles([]);
    setError(null);
    try {
      await send(channelId, content, toSend);
    } catch (e) {
      setText(content);
      setFiles(toSend);
      setError((e as Error).message);
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="px-4">
      {error && <p className="mb-1 text-sm text-danger">{error}</p>}
      <div className="rounded-lg bg-elevated">
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-line p-3">
            {files.map((f, i) => (
              <div key={i} className="flex items-center gap-2 rounded-md bg-sidebar px-2 py-1 text-sm">
                <FileText className="h-4 w-4 text-muted" />
                <span className="max-w-40 truncate">{f.name}</span>
                <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove file" className="text-muted hover:text-danger">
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
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value) sendTyping(channelId);
            }}
            onKeyDown={onKey}
            className="max-h-60 flex-1 resize-none bg-transparent py-1.5 text-[15px] placeholder:text-faint focus:outline-none"
          />
          <button onClick={submit} className="mb-1 text-muted hover:text-accent disabled:opacity-30" disabled={!text.trim() && files.length === 0} aria-label="Send">
            <SendHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MessagePane({ channelId, showMembers, onToggleMembers }: { channelId: string; showMembers: boolean; onToggleMembers?: () => void }) {
  const channel = useStore((s) => s.channels[channelId]);
  const messages = useStore((s) => s.messages[channelId]);
  const hasMore = useStore((s) => s.hasMore[channelId]);
  const loadMessages = useStore((s) => s.loadMessages);
  const status = useStore((s) => s.status);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prevHeight = useRef<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    atBottom.current = true;
    if (status === "ready") loadMessages(channelId).catch((e) => setError((e as Error).message));
  }, [channelId, status, loadMessages]);

  // Keep the view pinned to the bottom, or preserve position after loading older messages.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevHeight.current != null) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    } else if (atBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  async function onScroll() {
    const el = scroller.current!;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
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

  const isDm = channel?.type === ChannelType.DM || channel?.type === ChannelType.GroupDM;
  const title = isDm ? channel?.recipients?.map((r) => r.global_name || r.username).join(", ") || "Conversation" : channel?.name ?? "";

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-pane">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-black/30 px-4 shadow-sm">
        {!isDm && <Hash className="h-5 w-5 text-faint" />}
        <h1 className="font-semibold">{title}</h1>
        {channel?.topic && <span className="ml-2 truncate border-l border-line pl-3 text-sm text-muted">{channel.topic}</span>}
        <div className="ml-auto flex items-center gap-3">
          {onToggleMembers && (
            <Tooltip label={showMembers ? "Hide member list" : "Show member list"} side="bottom">
              <button onClick={onToggleMembers} className={cn("hover:text-fg", showMembers ? "text-fg" : "text-muted")} aria-label="Toggle member list">
                <Users className="h-5 w-5" />
              </button>
            </Tooltip>
          )}
        </div>
      </header>

      <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto pb-2">
        {messages && !hasMore && (
          <div className="px-4 pb-2 pt-10">
            <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-elevated">
              <Hash className="h-9 w-9" />
            </div>
            <h2 className="text-3xl font-bold">{isDm ? title : `Welcome to #${title}!`}</h2>
            <p className="mt-1 text-muted">This is the start of {isDm ? "your conversation" : `the #${title} channel`}.</p>
          </div>
        )}
        {loadingOlder && <p className="py-2 text-center text-xs text-faint">Loading…</p>}
        {error && <p className="p-4 text-sm text-danger">{error}</p>}
        {messages?.map((m, i) => {
          const prev = messages[i - 1];
          const grouped =
            !!prev && prev.author.id === m.author.id && new Date(m.timestamp).getTime() - new Date(prev.timestamp).getTime() < GROUP_MS;
          return <MessageRow key={m.nonce ?? m.id} m={m} grouped={grouped} guildId={channel?.guild_id} />;
        })}
      </div>

      <Composer channelId={channelId} placeholder={`Message ${isDm ? "@" : "#"}${title}`} />
      <TypingIndicator channelId={channelId} guildId={channel?.guild_id} />
    </section>
  );
}
