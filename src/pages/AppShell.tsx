import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { Loader2, Menu } from "lucide-react";
import { GuildRail } from "@/components/GuildRail";
import { ChannelSidebar } from "@/components/ChannelSidebar";
import { MessagePane } from "@/components/MessagePane";
import { MemberList } from "@/components/MemberList";
import { UserSettings } from "@/components/settings/UserSettings";
import { tokenStore } from "@/lib/api";
import { requestNotificationPermission } from "@/lib/notify";
import { ChannelType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isUnread, useStore } from "@/store";

function EmptyState({ text, onOpenNav }: { text: string; onOpenNav: () => void }) {
  return (
    <div className="flex flex-1 flex-col bg-pane">
      <div className="flex h-12 items-center px-4 md:hidden">
        <button onClick={onOpenNav} className="text-muted hover:text-fg" aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-16 w-16 opacity-40" />
        <p>{text}</p>
      </div>
    </div>
  );
}

/** Shows "(3) Spacebar" in the tab when there are mentions or unread DMs. */
function useTabTitle() {
  const status = useStore((s) => s.status);
  const count = useStore((s) => {
    let n = 0;
    for (const r of Object.values(s.readStates)) n += r.mentions;
    for (const id of s.dmIds) if (isUnread(s, id) && !s.readStates[id]?.mentions) n += 1;
    return n;
  });
  useEffect(() => {
    const base = status === "reconnecting" ? "Spacebar (reconnecting)" : "Spacebar";
    document.title = count ? `(${count}) ${base}` : base;
  }, [status, count]);
}

export function AppShell() {
  const { guildId = "@me", channelId } = useParams();
  const status = useStore((s) => s.status);
  const me = useStore((s) => s.me);
  const guild = useStore((s) => (guildId !== "@me" ? s.guilds[guildId] : undefined));
  const [showMembers, setShowMembers] = useState(true);
  // On narrow screens the server rail and channel list live in a drawer over the messages.
  // Remembers which channel the drawer was opened over, so it closes when you pick a channel.
  const [navOpenFor, setNavOpenFor] = useState<string | null>(null);
  const navOpen = !channelId || navOpenFor === channelId;
  const setNavOpen = (open: boolean) => setNavOpenFor(open ? (channelId ?? null) : null);
  useTabTitle();

  // Browsers only let us ask for notification permission after a click.
  useEffect(() => {
    const ask = () => requestNotificationPermission();
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, []);

  if (status === "idle" && !tokenStore.get()) return <Navigate to="/login" replace />;
  if (!me) {
    return (
      <div className="auth-backdrop flex h-full items-center justify-center gap-3 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" /> Connecting…
      </div>
    );
  }

  if (guildId !== "@me" && guild && !channelId) {
    const first = guild.channels.find((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    if (first) return <Navigate to={`/channels/${guildId}/${first.id}`} replace />;
  }

  return (
    <div data-surface="main" className="relative flex h-full overflow-hidden">
      <div
        data-surface="nav"
        className={cn(
          "z-30 h-full shrink-0 md:static md:flex",
          navOpen ? "fixed inset-y-0 left-0 flex w-full max-w-[312px] shadow-2xl md:w-auto md:max-w-none md:shadow-none" : "hidden",
        )}
      >
        <GuildRail />
        <ChannelSidebar />
      </div>
      {navOpen && channelId && <button aria-label="Close navigation" onClick={() => setNavOpen(false)} className="fixed inset-0 z-20 bg-black/50 md:hidden" />}
      {channelId ? (
        <MessagePane
          key={channelId}
          channelId={channelId}
          showMembers={showMembers}
          onToggleMembers={guild ? () => setShowMembers((v) => !v) : undefined}
          onOpenNav={() => setNavOpen(true)}
        />
      ) : (
        <EmptyState
          text={guildId === "@me" ? "Pick a conversation, or add a server with the + button." : "This server has no text channels yet."}
          onOpenNav={() => setNavOpen(true)}
        />
      )}
      {guild && channelId && showMembers && <MemberList guildId={guild.id} />}
      <UserSettings />
      {status === "reconnecting" && (
        <div className="fixed left-1/2 top-2 z-50 -translate-x-1/2 rounded-full bg-amber-500 px-4 py-1 text-sm font-medium text-black shadow">Reconnecting…</div>
      )}
    </div>
  );
}
