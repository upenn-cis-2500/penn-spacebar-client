import { useState } from "react";
import { NavLink, useParams } from "react-router";
import { ChevronDown, Hash, LogOut, Megaphone, UserPlus, Volume2 } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { ChannelType, type Channel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

function ChannelIcon({ type }: { type: number }) {
  if (type === ChannelType.GuildVoice) return <Volume2 className="h-5 w-5 shrink-0 text-faint" />;
  if (type === ChannelType.GuildAnnouncement) return <Megaphone className="h-5 w-5 shrink-0 text-faint" />;
  return <Hash className="h-5 w-5 shrink-0 text-faint" />;
}

function ChannelLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn("flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[15px]", isActive ? "bg-hover text-fg" : "text-muted hover:bg-hover/60 hover:text-fg")
      }
    >
      {children}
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
      <ChannelLink key={c.id} to={`/channels/${guildId}/${c.id}`}>
        <ChannelIcon type={c.type} />
        <span className="truncate">{c.name}</span>
      </ChannelLink>
    );

  async function createInvite() {
    if (!firstText) return;
    const inv = await api<{ code: string }>(`/channels/${firstText.id}/invites`, { method: "POST", json: { max_age: 86400 } });
    setInvite(inv.code);
  }

  return (
    <>
      <header className="flex h-12 items-center justify-between border-b border-black/30 px-4 shadow-sm">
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
      <Dialog open={!!invite} onOpenChange={() => setInvite(null)} title={`Invite friends to ${guild.name}`} description="Share this code. It expires in 24 hours.">
        <div className="flex gap-2">
          <code className="flex h-10 flex-1 items-center rounded-md bg-rail px-3 font-mono">{invite}</code>
          <Button onClick={() => navigator.clipboard.writeText(invite ?? "")}>Copy</Button>
        </div>
      </Dialog>
    </>
  );
}

function DirectMessages() {
  const dmIds = useStore((s) => s.dmIds);
  const channels = useStore((s) => s.channels);
  return (
    <>
      <header className="flex h-12 items-center border-b border-black/30 px-4 font-semibold shadow-sm">Direct messages</header>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {dmIds.length === 0 && <p className="px-2 text-sm text-faint">No conversations yet.</p>}
        {dmIds.map((id) => {
          const c = channels[id];
          if (!c) return null;
          const other = c.recipients?.[0];
          const name = c.name || c.recipients?.map((r) => r.global_name || r.username).join(", ") || "Conversation";
          return (
            <ChannelLink key={id} to={`/channels/@me/${id}`}>
              {other && <UserAvatar user={other} size={32} />}
              <span className="ml-1.5 truncate">{name}</span>
            </ChannelLink>
          );
        })}
      </div>
    </>
  );
}

function UserPanel() {
  const me = useStore((s) => s.me);
  const status = useStore((s) => s.status);
  const logout = useStore((s) => s.logout);
  if (!me) return null;
  return (
    <div className="flex h-[52px] items-center gap-2 bg-rail/60 px-2">
      <UserAvatar user={me} size={32} status={status === "ready" ? "online" : "offline"} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-sm font-semibold">{me.global_name || me.username}</div>
        <div className="truncate text-xs text-muted">{status === "ready" ? me.username : status}</div>
      </div>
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
    <aside className="flex w-60 shrink-0 flex-col bg-sidebar">
      {guildId && guildId !== "@me" ? <GuildChannels guildId={guildId} /> : <DirectMessages />}
      <UserPanel />
    </aside>
  );
}
