import { cn } from "@/lib/utils";

/** Red pill with a mention count, like Discord's. */
export function MentionBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn("flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold leading-none text-white", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

