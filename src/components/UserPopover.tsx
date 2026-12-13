import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { MessageCircle } from "lucide-react";
import { Popover } from "@/components/ui/popover";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/types";
import { useStore } from "@/store";

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** Click a name or avatar to see who someone is and message them, like Discord's profile popout. */
export function UserPopover({ user, guildId, children, side = "right" }: { user: User; guildId?: string | null; children: ReactNode; side?: "right" | "left" | "top" | "bottom" }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const meId = useStore((s) => s.me?.id);
  const openDm = useStore((s) => s.openDm);
  const member = useStore((s) => (guildId ? s.members[guildId]?.find((m) => m.user.id === user.id) : undefined));
  const roles = useStore((s) => (guildId ? s.guilds[guildId]?.roles : undefined));
  const status = useStore((s) => s.presences[user.id]);
  const memberRoles = (member?.roles ?? [])
    .map((id) => roles?.find((r) => r.id === id))
    .filter((r) => !!r && r.name !== "@everyone")
    .sort((a, b) => b!.position - a!.position);
  const name = member?.nick || user.global_name || user.username;

  async function message() {
    setError(null);
    try {
      const id = await openDm(user.id);
      setOpen(false);
      navigate(`/channels/@me/${id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Popover trigger={children} side={side} open={open} onOpenChange={setOpen} className="w-72 overflow-hidden">
      <div className="h-14 bg-accent/60" />
      <div className="px-4 pb-4">
        <UserAvatar user={user} size={72} status={status ?? (user.id === meId ? "online" : undefined)} className="-mt-9 rounded-full ring-[6px] ring-rail" />
        <div className="mt-2 text-lg font-bold leading-tight">{name}</div>
        <div className="text-sm text-muted">
          {user.username}
          {user.discriminator && user.discriminator !== "0" ? `#${user.discriminator}` : ""}
          {user.bot && <span className="ml-1.5 rounded bg-accent px-1 text-[10px] font-semibold uppercase text-accent-fg">bot</span>}
        </div>
        {member?.joined_at && <div className="mt-3 text-xs text-muted">Member since {new Date(member.joined_at).toLocaleDateString()}</div>}
        {memberRoles.length > 0 && (
          <div className="mt-3">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Roles</div>
            <div className="flex flex-wrap gap-1">
              {memberRoles.map((r) => (
                <span key={r!.id} className="flex items-center gap-1 rounded bg-sidebar px-1.5 py-0.5 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: r!.color ? hex(r!.color) : "var(--color-muted)" }} />
                  {r!.name}
                </span>
              ))}
            </div>
          </div>
        )}
        {user.id !== meId && !user.bot && (
          <Button className="mt-4 w-full" size="sm" onClick={message}>
            <MessageCircle className="h-4 w-4" /> Message
          </Button>
        )}
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      </div>
    </Popover>
  );
}
