import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { MessageCircle, Plus } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { CreateGuildDialog } from "@/components/CreateGuildDialog";
import { guildIconUrl } from "@/lib/api";
import { cn, initials } from "@/lib/utils";
import { ChannelType } from "@/lib/types";
import { MentionBadge } from "@/components/ui/badge";
import { isUnread, useStore } from "@/store";

/** Unread and mention totals for a server, or for all DMs when guildId is "@me". */
function useGuildUnread(guildId: string) {
  return useStore((s) => {
    const ids = guildId === "@me" ? s.dmIds : (s.guilds[guildId]?.channels.map((c) => c.id) ?? []);
    let unread = false;
    let mentions = 0;
    for (const id of ids) {
      if (!isUnread(s, id)) continue;
      unread = true;
      // Every unread DM message counts as a mention, as in Discord.
      mentions += guildId === "@me" ? Math.max(1, s.readStates[id]?.mentions ?? 0) : (s.readStates[id]?.mentions ?? 0);
    }
    return `${unread ? 1 : 0}:${mentions}`;
  });
}

function GuildItem({ id, active, onOpen }: { id: string; active: boolean; onOpen: () => void }) {
  const g = useStore((s) => s.guilds[id]);
  const cdn = useStore((s) => s.instance?.cdn);
  const [unread, mentions] = useGuildUnread(id).split(":").map(Number) as [number, number];
  if (!g) return null;
  const icon = cdn ? guildIconUrl(cdn, g) : null;
  return (
    <RailItem active={active} label={g.name} onClick={onOpen} unread={!!unread} mentions={mentions}>
      {icon ? <img src={icon} alt="" className="h-full w-full object-cover" /> : initials(g.name)}
    </RailItem>
  );
}

function RailItem({
  active,
  label,
  onClick,
  unread = false,
  mentions = 0,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  unread?: boolean;
  mentions?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative flex w-full justify-center">
      <span
        className={cn(
          "absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-fg transition-all",
          active ? "h-10" : unread ? "h-2 group-hover:h-5" : "h-0 group-hover:h-5",
        )}
      />
      {mentions > 0 && <MentionBadge count={mentions} className="pointer-events-none absolute bottom-0 right-3 z-10 h-5 min-w-5 ring-4 ring-rail" />}
      <Tooltip label={label}>
        <button
          onClick={onClick}
          aria-label={`${label}${mentions ? `, ${mentions} mention${mentions === 1 ? "" : "s"}` : unread ? ", unread" : ""}`}
          className={cn(
            "flex h-12 w-12 items-center justify-center overflow-hidden text-sm font-semibold transition-all duration-150",
            active ? "rounded-2xl bg-accent-gradient text-accent-fg shadow-md shadow-accent/30" : "rounded-3xl bg-elevated text-fg hover:rounded-2xl hover:bg-accent hover:text-accent-fg",
          )}
        >
          {children}
        </button>
      </Tooltip>
    </div>
  );
}

export function GuildRail() {
  const { guildId } = useParams();
  const navigate = useNavigate();
  const guilds = useStore((s) => s.guilds);
  const order = useStore((s) => s.guildOrder);
  const dmMentions = Number(useGuildUnread("@me").split(":")[1]);
  const [creating, setCreating] = useState(false);

  const openGuild = (id: string) => {
    const g = guilds[id];
    const first = g?.channels.find((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    navigate(`/channels/${id}/${first?.id ?? ""}`);
  };

  return (
    <nav aria-label="Servers" className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rail py-3">
      <RailItem active={!guildId || guildId === "@me"} label="Direct messages" onClick={() => navigate("/channels/@me")} mentions={dmMentions}>
        <MessageCircle className="h-6 w-6" />
      </RailItem>
      <div className="mx-auto h-0.5 w-8 rounded bg-line" />
      {order.map((id) => (
        <GuildItem key={id} id={id} active={guildId === id} onOpen={() => openGuild(id)} />
      ))}
      <Tooltip label="Add a server">
        <button
          onClick={() => setCreating(true)}
          aria-label="Add a server"
          className="flex h-12 w-12 items-center justify-center rounded-3xl bg-elevated text-online transition-all hover:rounded-2xl hover:bg-online hover:text-white"
        >
          <Plus className="h-6 w-6" />
        </button>
      </Tooltip>
      <CreateGuildDialog open={creating} onOpenChange={setCreating} />
    </nav>
  );
}
