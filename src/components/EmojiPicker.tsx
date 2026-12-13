import { useState, type ReactNode } from "react";
import { EMOJI, PICKER } from "@/lib/emoji";
import { Popover } from "@/components/ui/popover";

const names = Object.fromEntries(Object.entries(EMOJI).map(([code, char]) => [char, code]));

/** A compact emoji grid in a popover, used for reactions and the composer. */
export function EmojiPicker({ trigger, onPick, side = "top" }: { trigger: ReactNode; onPick: (emoji: string) => void; side?: "top" | "left" | "bottom" | "right" }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = q ? PICKER.filter((e) => Object.entries(EMOJI).some(([code, c]) => c === e && code.includes(q.toLowerCase()))) : PICKER;
  return (
    <Popover trigger={trigger} side={side} align="end" open={open} onOpenChange={(o) => (setOpen(o), setQ(""))} className="w-72 p-2">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find an emoji"
        aria-label="Find an emoji"
        className="mb-2 h-8 w-full rounded-md bg-sidebar px-2 text-sm placeholder:text-faint focus:outline-none"
      />
      <div className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto">
        {list.map((e) => (
          <button
            key={e}
            title={`:${names[e]}:`}
            aria-label={names[e]}
            onClick={() => {
              onPick(e);
              setOpen(false);
            }}
            className="flex h-8 w-8 items-center justify-center rounded text-xl hover:bg-hover"
          >
            {e}
          </button>
        ))}
        {list.length === 0 && <p className="col-span-8 p-2 text-center text-sm text-faint">No matches</p>}
      </div>
    </Popover>
  );
}
