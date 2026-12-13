import { Fragment, useState, type ReactNode } from "react";
import { replaceShortcodes } from "@/lib/emoji";
import { useStore } from "@/store";

/**
 * A small, safe subset of chat markdown rendered straight to React elements
 * (never via innerHTML): code blocks, inline code, bold, italics, underline,
 * strikethrough, spoilers, links, and user/channel mentions.
 */
export function Markdown({ text }: { text: string }) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("```") && part.endsWith("```") && part.length >= 6) {
          const body = part.slice(3, -3).replace(/^[\w+-]*\n/, "");
          return (
            <pre key={i} className="my-1 overflow-x-auto rounded-md border border-line bg-rail p-3 font-mono text-[13px] leading-relaxed">
              {body}
            </pre>
          );
        }
        return <Fragment key={i}>{inline(part)}</Fragment>;
      })}
    </>
  );
}

const rules: { re: RegExp; render: (m: RegExpExecArray, key: number) => ReactNode }[] = [
  { re: /`([^`\n]+)`/, render: (m, k) => <code key={k} className="rounded bg-rail px-1 py-0.5 font-mono text-[0.85em]">{m[1]}</code> },
  { re: /\*\*([\s\S]+?)\*\*/, render: (m, k) => <strong key={k}>{inline(m[1]!)}</strong> },
  { re: /__([\s\S]+?)__/, render: (m, k) => <u key={k}>{inline(m[1]!)}</u> },
  { re: /~~([\s\S]+?)~~/, render: (m, k) => <s key={k}>{inline(m[1]!)}</s> },
  { re: /\|\|([\s\S]+?)\|\|/, render: (m, k) => <Spoiler key={k}>{inline(m[1]!)}</Spoiler> },
  { re: /(?:\*([^*\n]+)\*|\b_([^_\n]+)_\b)/, render: (m, k) => <em key={k}>{inline(m[1] ?? m[2]!)}</em> },
  { re: /<@!?(\d+)>/, render: (m, k) => <UserMention key={k} id={m[1]!} /> },
  { re: /<@&(\d+)>/, render: (m, k) => <RoleMention key={k} id={m[1]!} /> },
  { re: /@(everyone|here)\b/, render: (m, k) => <span key={k} className="rounded bg-accent/25 px-0.5 font-medium text-indigo-200">@{m[1]}</span> },
  { re: /<#(\d+)>/, render: (m, k) => <ChannelMention key={k} id={m[1]!} /> },
  {
    re: /https?:\/\/[^\s<]+[^\s<.,:;"')\]]/,
    render: (m, k) => (
      <a key={k} href={m[0]} target="_blank" rel="noreferrer noopener" className="text-sky-400 hover:underline">
        {m[0]}
      </a>
    ),
  },
];

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest) {
    let best: { m: RegExpExecArray; rule: (typeof rules)[number] } | null = null;
    for (const rule of rules) {
      const m = rule.re.exec(rest);
      if (m && (!best || m.index < best.m.index)) best = { m, rule };
    }
    if (!best) {
      out.push(replaceShortcodes(rest));
      break;
    }
    if (best.m.index > 0) out.push(replaceShortcodes(rest.slice(0, best.m.index)));
    out.push(best.rule.render(best.m, key++));
    rest = rest.slice(best.m.index + best.m[0].length);
  }
  return out;
}

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <span
      role={shown ? undefined : "button"}
      tabIndex={shown ? undefined : 0}
      aria-label={shown ? undefined : "Spoiler, press to reveal"}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setShown(true)}
      onClick={() => setShown(true)}
      className={shown ? "rounded bg-white/10 px-0.5" : "cursor-pointer rounded bg-faint px-0.5 text-transparent select-none"}
    >
      {children}
    </span>
  );
}

function UserMention({ id }: { id: string }) {
  const name = useStore((s) => {
    for (const list of Object.values(s.members)) {
      const m = list.find((x) => x.user.id === id);
      if (m) return m.nick || m.user.global_name || m.user.username;
    }
    return s.me?.id === id ? s.me.global_name || s.me.username : null;
  });
  return <span className="rounded bg-accent/25 px-0.5 font-medium text-indigo-200">@{name ?? "unknown-user"}</span>;
}

function ChannelMention({ id }: { id: string }) {
  const name = useStore((s) => s.channels[id]?.name);
  return <span className="rounded bg-accent/25 px-0.5 font-medium text-indigo-200">#{name ?? "unknown"}</span>;
}

function RoleMention({ id }: { id: string }) {
  const role = useStore((s) => {
    for (const g of Object.values(s.guilds)) {
      const r = g.roles.find((x) => x.id === id);
      if (r) return r;
    }
    return null;
  });
  const color = role?.color ? `#${role.color.toString(16).padStart(6, "0")}` : undefined;
  return (
    <span className="rounded bg-accent/25 px-0.5 font-medium text-indigo-200" style={color ? { color, background: `${color}33` } : undefined}>
      @{role?.name ?? "deleted-role"}
    </span>
  );
}
