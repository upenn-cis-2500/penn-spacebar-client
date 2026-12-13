import { useEffect, useState } from "react";
import { NavLink, useNavigate, useParams } from "react-router";
import { ChevronDown, Hash, LogOut, Megaphone, Palette, Plus, UserPlus, Volume2 } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AppearanceDialog } from "@/components/AppearanceDialog";
import { api } from "@/lib/api";
import { ChannelType, type Channel, type Member } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { MentionBadge } from "@/components/ui/badge";
import { isUnread, useStore } from "@/store";

function useChannelUnread(channelId: string) {
  const unread = useStore((s) => isUnread(s, channelId));
  const mentions = useStore((s) => s.readStates[channelId]?.mentions ?? 0);
  return { unread, mentions };
}

function ChannelIcon({ type }: { type: number }) {
  if (type === ChannelType.GuildVoice) return <Volume2 className="h-5 w-5 shrink-0 opacity-60" />;
  if (type === ChannelType.GuildAnnouncement) return <Megaphone className="h-5 w-5 shrink-0 opacity-60" />;
  return <Hash className="h-5 w-5 shrink-0 opacity-60" />;
}

function ChannelLink({ to, channelId, children }: { to: string; channelId: string; children: React.ReactNode }) {
  const { unread, mentions } = useChannelUnread(channelId);
  return (
    <NavLink
      to={to}
      aria-label={undefined}
      className={({ isActive }) =>
        cn(
          "relative flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[15px]",
          isActive ? "bg-active text-active-fg" : unread ? "font-semibold text-fg hover:bg-hover/60" : "text-muted hover:bg-hover/60 hover:text-fg",
        )
      }
    >
      {({ isActive }) => (
        <>
          {unread && !isActive && <span className="absolute -left-2 top-1/2 h-2 w-1 -translate-y-1/2 rounded-r-full bg-fg" aria-hidden />}
          {children}
          {unread && !isActive && <span className="sr-only">(unread)</span>}
          <MentionBadge count={mentions} className="ml-auto" />
        </>
      )}
    </NavLink>
  );
}

function GuildChannels({ guildId }: { guildId: string }) {
  const guild = useStore((s) => s.guilds[guildId]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [invite, setInvite] = useState<string | null>(null);
  if (!guild) return null;

  const categories = guild.channels.filter((c) => c.type === ChannelType.GuildCategory);
  const loose = guild.channels.filter((c) => c.type !== ChannelType.GuildCategory && !c.parent_id);
  const byParent = (id: string) => guild.channels.filter((c) => c.parent_id === id);
  const firstText = guild.channels.find((c) => c.type === ChannelType.GuildText);

  const renderChannel = (c: Channel) =>
    c.type === ChannelType.GuildVoice ? (
      <div key={c.id} className="flex cursor-not-allowed items-center gap-1.5 rounded-md px-2 py-1.5 text-[15px] text-faint" title="Voice isn't supported yet">
        <ChannelIcon type={c.type} />
        <span className="truncate">{c.name}</span>
      </div>
    ) : (
      <ChannelLink key={c.id} channelId={c.id} to={`/channels/${guildId}/${c.id}`}>
        <ChannelIcon type={c.type} />
        <span className="truncate">{c.name}</span>
      </ChannelLink>
    );

  async function createInvite() {
    if (!firstText) return;
    const inv = await api<{ code: string }>(`/channels/${firstText.id}/invites`, { method: "POST", json: { max_age: 86400 } });
    setInvite(`${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/invite/${inv.code}`);
  }

  return (
    <>
      <header className="flex h-12 items-center justify-between border-b border-line px-4 shadow-sm">
        <h2 className="truncate font-semibold">{guild.name}</h2>
        <Tooltip label="Invite people" side="bottom">
          <button onClick={createInvite} className="text-muted hover:text-fg" aria-label="Invite people">
            <UserPlus className="h-4 w-4" />
          </button>
        </Tooltip>
      </header>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {loose.map(renderChannel)}
        {categories.map((cat) => (
          <div key={cat.id} className="pt-4">
            <button
              onClick={() => setCollapsed({ ...collapsed, [cat.id]: !collapsed[cat.id] })}
              className="flex w-full items-center gap-0.5 px-0.5 text-xs font-semibold uppercase tracking-wide text-faint hover:text-fg"
            >
              <ChevronDown className={cn("h-3 w-3 transition-transform", collapsed[cat.id] && "-rotate-90")} />
              {cat.name}
            </button>
            {!collapsed[cat.id] && <div className="mt-1 space-y-0.5">{byParent(cat.id).map(renderChannel)}</div>}
          </div>
        ))}
      </div>
      <Dialog open={!!invite} onOpenChange={() => setInvite(null)} title={`Invite friends to ${guild.name}`} description="Send this link to a friend. It expires in 24 hours.">
        <div className="flex gap-2">
          <input readOnly value={invite ?? ""} onFocus={(e) => e.target.select()} aria-label="Invite link" className="h-10 min-w-0 flex-1 rounded-md bg-rail px-3 font-mono text-sm" />
          <Button onClick={() => navigator.clipboard?.writeText(invite ?? "")}>Copy</Button>
        </div>
      </Dialog>
    </>
  );
}

function NewDmDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const members = useStore((s) => s.members);
  const guildOrder = useStore((s) => s.guildOrder);
  const loadMembers = useStore((s) => s.loadMembers);
  const openDm = useStore((s) => s.openDm);
  const meId = useStore((s) => s.me?.id);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) for (const id of guildOrder) loadMembers(id);
  }, [open, guildOrder, loadMembers]);
  // Everyone you share a server with.
  const people = new Map<string, Member>();
  for (const list of Object.values(members)) for (const m of list) if (m.user.id !== meId && !m.user.bot) people.set(m.user.id, m);
  const ql = q.toLowerCase();
  const list = [...people.values()]
    .filter((m) => [m.nick, m.user.global_name, m.user.username].some((n) => n?.toLowerCase().includes(ql)))
    .sort((a, b) => a.user.username.localeCompare(b.user.username))
    .slice(0, 50);
  async function pick(userId: string) {
    try {
      const id = await openDm(userId);
      onOpenChange(false);
      setQ("");
      navigate(`/channels/@me/${id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New message" description="Start a conversation with someone you share a server with.">
      <Input autoFocus placeholder="Type a name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
      <div className="mt-3 max-h-72 space-y-0.5 overflow-y-auto">
        {list.map((m) => (
          <button key={m.user.id} onClick={() => pick(m.user.id)} className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-hover">
            <UserAvatar user={m.user} size={32} />
            <span className="font-medium">{m.nick || m.user.global_name || m.user.username}</span>
            <span className="text-sm text-muted">{m.user.username}</span>
          </button>
        ))}
        {list.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted">No one found.</p>}
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}

function DmLink({ id }: { id: string }) {
  const c = useStore((s) => s.channels[id]);
  const presence = useStore((s) => (c?.recipients?.length === 1 ? s.presences[c.recipients[0]!.id] : undefined));
  if (!c) return null;
  const other = c.recipients?.[0];
  const name = c.name || c.recipients?.map((r) => r.global_name || r.username).join(", ") || "Conversation";
  return (
    <ChannelLink channelId={id} to={`/channels/@me/${id}`}>
      {other && <UserAvatar user={other} size={32} status={presence} />}
      <span className="ml-1.5 truncate">{name}</span>
    </ChannelLink>
  );
}

function DirectMessages() {
  const dmIds = useStore((s) => s.dmIds);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <header className="flex h-12 items-center justify-between border-b border-line px-4 font-semibold shadow-sm">
        Direct messages
        <Tooltip label="New message" side="bottom">
          <button onClick={() => setCreating(true)} className="text-muted hover:text-fg" aria-label="New message">
            <Plus className="h-4 w-4" />
          </button>
        </Tooltip>
      </header>
      <NewDmDialog open={creating} onOpenChange={setCreating} />
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {dmIds.length === 0 && <p className="px-2 text-sm text-muted">No conversations yet. Click + or someone's name to message them.</p>}
        {dmIds.map((id) => (
          <DmLink key={id} id={id} />
        ))}
      </div>
    </>
  );
}

function UserPanel() {
  const me = useStore((s) => s.me);
  const status = useStore((s) => s.status);
  const logout = useStore((s) => s.logout);
  const [appearance, setAppearance] = useState(false);
  if (!me) return null;
  return (
    <div className="flex h-[52px] items-center gap-2 bg-rail/60 px-2">
      <UserAvatar user={me} size={32} status={status === "ready" ? "online" : "offline"} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-sm font-semibold">{me.global_name || me.username}</div>
        <div className="truncate text-xs text-muted">{status === "ready" ? me.username : status}</div>
      </div>
      <Tooltip label="Themes and appearance" side="top">
        <button onClick={() => setAppearance(true)} className="rounded p-1.5 text-muted hover:bg-hover hover:text-fg" aria-label="Themes and appearance">
          <Palette className="h-4 w-4" />
        </button>
      </Tooltip>
      <AppearanceDialog open={appearance} onOpenChange={setAppearance} />
      <Tooltip label="Log out" side="top">
        <button onClick={logout} className="rounded p-1.5 text-muted hover:bg-hover hover:text-fg" aria-label="Log out">
          <LogOut className="h-4 w-4" />
        </button>
      </Tooltip>
    </div>
  );
}

export function ChannelSidebar() {
  const { guildId } = useParams();
  return (
    <aside className="flex w-60 shrink-0 flex-col bg-sidebar" aria-label={guildId && guildId !== "@me" ? "Channels" : "Direct messages"}>
      {guildId && guildId !== "@me" ? <GuildChannels guildId={guildId} /> : <DirectMessages />}
      <UserPanel />
    </aside>
  );
}
