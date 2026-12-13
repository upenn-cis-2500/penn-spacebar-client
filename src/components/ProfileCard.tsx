import type { ReactNode } from "react";
import { UserAvatar } from "@/components/ui/avatar";
import { bannerUrl } from "@/lib/api";
import { hexColor } from "@/lib/image";
import { Markdown } from "@/lib/markdown";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

/**
 * Discord-style profile card: banner (image or colour), avatar, names,
 * pronouns and "About me". Used by the user popover and as the live preview
 * in Settings → Profiles, so what you edit is exactly what others see.
 */
export function ProfileCard({ user, status, nick, children, className }: { user: User; status?: string; nick?: string | null; children?: ReactNode; className?: string }) {
  const cdn = useStore((s) => s.instance?.cdn);
  const banner = cdn ? bannerUrl(cdn, user) : null;
  const color = hexColor(user.accent_color);
  const name = nick || user.global_name || user.username;
  return (
    <div className={cn("overflow-hidden rounded-lg bg-rail", className)}>
      <div
        className={cn("bg-cover bg-center", banner ? "h-24" : "h-16", !banner && !color && "bg-accent/60")}
        style={banner ? { backgroundImage: `url("${banner}")` } : color ? { background: color } : undefined}
        data-testid="profile-banner"
      />
      <div className="px-4 pb-4">
        <UserAvatar user={user} size={80} status={status} className="-mt-10 rounded-full ring-[6px] ring-rail" />
        <div className="mt-2 break-words text-xl font-bold leading-tight">{name}</div>
        <div className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
          <span>
            {user.username}
            {user.discriminator && user.discriminator !== "0" ? `#${user.discriminator}` : ""}
          </span>
          {user.pronouns && (
            <>
              <span aria-hidden>•</span>
              <span>{user.pronouns}</span>
            </>
          )}
          {user.bot && <span className="rounded bg-accent px-1 text-[10px] font-semibold uppercase text-accent-fg">bot</span>}
        </div>
        {user.bio && (
          <div className="mt-3 rounded-md bg-sidebar/70 p-2.5">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">About me</div>
            <div className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-snug">
              <Markdown text={user.bio} />
            </div>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
