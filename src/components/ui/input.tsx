import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-md border border-line bg-rail px-3 text-sm text-fg placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-xs font-semibold uppercase tracking-wide text-muted", className)} {...props} />;
}
