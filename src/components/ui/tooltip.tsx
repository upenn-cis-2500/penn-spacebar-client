import * as T from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

export const TooltipProvider = T.Provider;

export function Tooltip({ label, side = "right", children }: { label: ReactNode; side?: "right" | "top" | "bottom" | "left"; children: ReactNode }) {
  return (
    <T.Root delayDuration={100}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={8} className="z-50 rounded-md bg-rail px-3 py-1.5 text-sm font-semibold text-fg shadow-lg shadow-black/40">
          {label}
          <T.Arrow className="fill-rail" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
