import { useStore } from "@/store";
import { avatarUrl } from "@/lib/api";
import type { User } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

const palette = ["#6d5df6", "#e0729b", "#2fa58f", "#d98a2b", "#4c8ee8", "#9b6bd8"];

export function UserAvatar({ user, size = 40, status, className }: { user: User; size?: number; status?: string; className?: string }) {
  const cdn = useStore((s) => s.instance?.cdn);
  const url = cdn ? avatarUrl(cdn, user, size * 2) : null;
  const bg = palette[Number(BigInt(user.id) % BigInt(palette.length))];
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      {url ? (
        <img src={url} alt="" className="h-full w-full rounded-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-full text-white" style={{ background: bg, fontSize: size * 0.4 }}>
          {initials(user.global_name || user.username)}
        </div>
      )}
      {status && (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 rounded-full border-[3px] border-sidebar",
            status === "online" ? "bg-online" : status === "idle" ? "bg-amber-400" : status === "dnd" ? "bg-danger" : "bg-faint",
          )}
          style={{ width: size * 0.38, height: size * 0.38 }}
        />
      )}
    </div>
  );
}
