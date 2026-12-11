import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { Loader2 } from "lucide-react";
import { GuildRail } from "@/components/GuildRail";
import { ChannelSidebar } from "@/components/ChannelSidebar";
import { MessagePane } from "@/components/MessagePane";
import { MemberList } from "@/components/MemberList";
import { ChannelType } from "@/lib/types";
import { useStore } from "@/store";

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-pane text-center text-muted">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-16 w-16 opacity-40" />
      <p>{text}</p>
    </div>
  );
}

export function AppShell() {
  const { guildId = "@me", channelId } = useParams();
  const status = useStore((s) => s.status);
  const me = useStore((s) => s.me);
  const guild = useStore((s) => (guildId !== "@me" ? s.guilds[guildId] : undefined));
  const [showMembers, setShowMembers] = useState(true);

  if (status === "idle") return <Navigate to="/login" replace />;
  if (!me) {
    return (
      <div className="flex h-full items-center justify-center gap-3 bg-rail text-muted">
        <Loader2 className="h-5 w-5 animate-spin" /> Connecting…
      </div>
    );
  }

  if (guildId !== "@me" && guild && !channelId) {
    const first = guild.channels.find((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    if (first) return <Navigate to={`/channels/${guildId}/${first.id}`} replace />;
  }

  return (
    <div className="flex h-full overflow-hidden">
      <GuildRail />
      <ChannelSidebar />
      {channelId ? (
        <MessagePane
          key={channelId}
          channelId={channelId}
          showMembers={showMembers}
          onToggleMembers={guild ? () => setShowMembers((v) => !v) : undefined}
        />
      ) : (
        <EmptyState text={guildId === "@me" ? "Pick a conversation, or add a server with the + button." : "This server has no text channels yet."} />
      )}
      {guild && channelId && showMembers && <MemberList guildId={guild.id} />}
      {status === "reconnecting" && (
        <div className="fixed left-1/2 top-2 z-50 -translate-x-1/2 rounded-full bg-amber-500 px-4 py-1 text-sm font-medium text-black shadow">Reconnecting…</div>
      )}
    </div>
  );
}
