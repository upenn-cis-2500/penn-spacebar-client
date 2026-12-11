import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { MessageCircle, Plus } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { CreateGuildDialog } from "@/components/CreateGuildDialog";
import { guildIconUrl } from "@/lib/api";
import { cn, initials } from "@/lib/utils";
import { ChannelType } from "@/lib/types";
import { useStore } from "@/store";

function RailItem({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="group relative flex w-full justify-center">
      <span
        className={cn(
          "absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-fg transition-all",
          active ? "h-10" : "h-0 group-hover:h-5",
        )}
      />
      <Tooltip label={label}>
        <button
          onClick={onClick}
          aria-label={label}
          className={cn(
            "flex h-12 w-12 items-center justify-center overflow-hidden text-sm font-semibold transition-all duration-150",
            active ? "rounded-2xl bg-accent text-accent-fg" : "rounded-3xl bg-elevated text-fg hover:rounded-2xl hover:bg-accent hover:text-accent-fg",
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
  const cdn = useStore((s) => s.instance?.cdn);
  const [creating, setCreating] = useState(false);

  const openGuild = (id: string) => {
    const g = guilds[id];
    const first = g?.channels.find((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    navigate(`/channels/${id}/${first?.id ?? ""}`);
  };

  return (
    <nav className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rail py-3">
      <RailItem active={!guildId || guildId === "@me"} label="Direct messages" onClick={() => navigate("/channels/@me")}>
        <MessageCircle className="h-6 w-6" />
      </RailItem>
      <div className="mx-auto h-0.5 w-8 rounded bg-line" />
      {order.map((id) => {
        const g = guilds[id];
        if (!g) return null;
        const icon = cdn ? guildIconUrl(cdn, g) : null;
        return (
          <RailItem key={id} active={guildId === id} label={g.name} onClick={() => openGuild(id)}>
            {icon ? <img src={icon} alt="" className="h-full w-full object-cover" /> : initials(g.name)}
          </RailItem>
        );
      })}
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
