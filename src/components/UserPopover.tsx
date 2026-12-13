import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { MessageCircle, Pencil } from "lucide-react";
import { Popover } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ProfileCard } from "@/components/ProfileCard";
import { users } from "@/lib/api";
import type { User } from "@/lib/types";
import { useStore } from "@/store";

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** Profile fields fetched on first open, so popovers don't refetch every time. */
const profileCache = new Map<string, Partial<User>>();

/** Click a name or avatar to see who someone is and message them, like Discord's profile popout. */
export function UserPopover({ user, guildId, children, side = "right" }: { user: User; guildId?: string | null; children: ReactNode; side?: "right" | "left" | "top" | "bottom" }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const me = useStore((s) => s.me);
  const openDm = useStore((s) => s.openDm);
  const openSettings = useStore((s) => s.openSettings);
  const member = useStore((s) => (guildId ? s.members[guildId]?.find((m) => m.user.id === user.id) : undefined));
  const roles = useStore((s) => (guildId ? s.guilds[guildId]?.roles : undefined));
  const status = useStore((s) => s.presences[user.id]);
  const isMe = user.id === me?.id;
  const [profile, setProfile] = useState<Partial<User> | undefined>(() => profileCache.get(user.id));

  // Message authors don't carry bio/banner/pronouns, so fetch the profile when the card opens.
  useEffect(() => {
    if (!open || isMe || user.bot) return;
    let live = true;
    users
      .profile(user.id, guildId)
      .then((p) => {
        const up = p.user_profile ?? {};
        const merged: Partial<User> = { ...p.user, bio: up.bio ?? p.user.bio, pronouns: up.pronouns ?? p.user.pronouns, banner: up.banner ?? p.user.banner, accent_color: up.accent_color ?? p.user.accent_color };
        profileCache.set(user.id, merged);
        if (live) setProfile(merged);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, isMe, user.id, user.bot, guildId]);

  const shown: User = isMe && me ? me : { ...user, ...profile, id: user.id };
  const memberRoles = (member?.roles ?? [])
    .map((id) => roles?.find((r) => r.id === id))
    .filter((r) => !!r && r.name !== "@everyone")
    .sort((a, b) => b!.position - a!.position);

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
    <Popover trigger={children} side={side} open={open} onOpenChange={setOpen} className="w-[300px] overflow-hidden">
      <ProfileCard user={shown} nick={member?.nick} status={status ?? (isMe ? "online" : undefined)} className="rounded-none">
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
        {isMe ? (
          <Button
            className="mt-4 w-full"
            size="sm"
            variant="secondary"
            onClick={() => {
              setOpen(false);
              openSettings("profile");
            }}
          >
            <Pencil className="h-4 w-4" /> Edit profile
          </Button>
        ) : (
          !user.bot && (
            <Button className="mt-4 w-full" size="sm" onClick={message}>
              <MessageCircle className="h-4 w-4" /> Message
            </Button>
          )
        )}
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      </ProfileCard>
    </Popover>
  );
}
