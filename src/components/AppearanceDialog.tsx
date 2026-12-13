import { useRef, useState, type ReactNode } from "react";
import { Check, ImagePlus, RotateCcw, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { backgroundCss, imageFileToDataUrl, safeImageUrl, useAppearance, type Background } from "@/lib/appearance";
import { BACKDROPS, FONTS, THEMES, getTheme, type FontChoice, type Theme } from "@/lib/themes";
import { cn } from "@/lib/utils";

function Section({ title, children, hint }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <Label>{title}</Label>
        {hint && <p className="text-xs text-faint">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** A tiny mock of the app in the theme's colours. */
function ThemeSwatch({ theme, selected, onPick }: { theme: Theme; selected: boolean; onPick: () => void }) {
  const c = theme.colors;
  const n = { ...c, ...theme.nav };
  return (
    <button
      onClick={onPick}
      aria-pressed={selected}
      title={theme.credit}
      className={cn(
        "group relative overflow-hidden rounded-lg text-left ring-2 transition-transform hover:-translate-y-0.5",
        selected ? "ring-accent" : "ring-line hover:ring-faint",
      )}
    >
      <div className="flex h-14" aria-hidden>
        <div className="w-3" style={{ background: n.rail }} />
        <div className="flex w-9 flex-col gap-1 p-1.5" style={{ background: n.sidebar }}>
          <span className="h-1 rounded-full" style={{ background: n.muted, opacity: 0.6 }} />
          <span className="h-1.5 rounded-sm" style={{ background: n.active ?? n.hover }} />
          <span className="h-1 rounded-full" style={{ background: n.muted, opacity: 0.6 }} />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-1 p-2" style={{ background: c.pane }}>
          <span className="h-1 w-3/4 rounded-full" style={{ background: c.fg, opacity: 0.7 }} />
          <span className="h-1 w-1/2 rounded-full" style={{ background: c.muted, opacity: 0.7 }} />
          <span className="mt-1 h-2 w-6 rounded-full" style={{ background: `linear-gradient(135deg, ${c.accent}, ${c.accent2 ?? c.accent})` }} />
        </div>
      </div>
      <div className="flex items-center justify-between bg-elevated px-2 py-1 text-xs font-medium">
        <span className="truncate">{theme.name}</span>
        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
      </div>
    </button>
  );
}

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[var(--color-accent)]" />
      <span className="w-12 text-right tabular-nums text-faint">
        {value}
        {unit}
      </span>
    </label>
  );
}

export function AppearanceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const a = useAppearance();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(a.background.kind === "image" && !a.background.src.startsWith("data:") ? a.background.src : "");
  const [error, setError] = useState<string | null>(null);
  const theme = getTheme(a.theme);

  const setBg = (background: Background) => {
    setError(null);
    a.set({ background });
  };
  const bgSelected = (b: Background) => JSON.stringify(b) === JSON.stringify(a.background);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("That file isn't an image.");
    try {
      setBg({ kind: "image", src: await imageFileToDataUrl(file) });
    } catch {
      setError("Couldn't read that image.");
    }
  };

  const applyUrl = () => {
    if (!safeImageUrl(url)) return setError("Use an https:// link to an image.");
    setBg({ kind: "image", src: url.trim() });
  };

  const tile = "relative h-14 overflow-hidden rounded-lg ring-2 transition-transform hover:-translate-y-0.5";

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Appearance"
      description="Saved in this browser only. Changes show behind this window as you pick them."
      className="md:left-auto md:right-6 md:w-[min(560px,92vw)] md:translate-x-0"
      overlayClassName="bg-black/20"
    >
      <div className="space-y-6">
        <Section title="Theme">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {THEMES.map((t) => (
              <ThemeSwatch key={t.id} theme={t} selected={t.id === a.theme} onPick={() => a.set({ theme: t.id })} />
            ))}
          </div>
          {theme.credit && <p className="text-xs text-faint">{theme.credit}</p>}
        </Section>

        <Section title="Accent color" hint="Buttons, highlights and the selected server.">
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Accent color"
              value={a.accent ?? theme.colors.accent}
              onChange={(e) => a.set({ accent: e.target.value })}
              className="h-9 w-14 cursor-pointer rounded border border-line bg-transparent"
            />
            <span className="font-mono text-sm text-muted">{a.accent ?? theme.colors.accent}</span>
            {a.accent && (
              <Button variant="ghost" size="sm" onClick={() => a.set({ accent: null })}>
                <RotateCcw className="h-3.5 w-3.5" /> Use theme's
              </Button>
            )}
          </div>
        </Section>

        <Section title="Background" hint="Panels turn see-through to show it.">
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={() => setBg({ kind: "none" })}
              aria-pressed={bgSelected({ kind: "none" })}
              className={cn(tile, "flex items-center justify-center bg-pane text-xs text-muted", bgSelected({ kind: "none" }) ? "ring-accent" : "ring-line")}
            >
              None
            </button>
            {BACKDROPS.map((b) => {
              const sel = bgSelected({ kind: "preset", id: b.id });
              return (
                <button
                  key={b.id}
                  onClick={() => setBg({ kind: "preset", id: b.id })}
                  aria-pressed={sel}
                  className={cn(tile, sel ? "ring-accent" : "ring-line")}
                  style={{ background: backgroundCss({ kind: "preset", id: b.id })! }}
                >
                  <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1.5 py-0.5 text-[11px] font-medium text-white">{b.name}</span>
                </button>
              );
            })}
            <button
              onClick={() => fileRef.current?.click()}
              className={cn(tile, "flex flex-col items-center justify-center gap-0.5 bg-elevated text-xs text-muted", a.background.kind === "image" ? "ring-accent" : "ring-line")}
              style={a.background.kind === "image" ? { background: backgroundCss(a.background) ?? undefined } : undefined}
            >
              {a.background.kind === "image" ? (
                <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1.5 py-0.5 text-[11px] font-medium text-white">Your image</span>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" /> Upload
                </>
              )}
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              applyUrl();
            }}
          >
            <Input placeholder="…or paste an image link (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} className="h-9" />
            <Button type="submit" variant="secondary" size="sm" className="h-9" disabled={!url.trim()}>
              Use
            </Button>
          </form>
          {error && <p className="text-xs text-danger">{error}</p>}
          {a.background.kind !== "none" && (
            <div className="space-y-1.5 pt-1">
              <Slider label="Panel opacity" value={a.opacity} min={40} max={100} unit="%" onChange={(opacity) => a.set({ opacity })} />
              <Slider label={theme.scheme === "dark" ? "Darken" : "Lighten"} value={a.dim} min={0} max={80} unit="%" onChange={(dim) => a.set({ dim })} />
              <Slider label="Blur" value={a.blur} min={0} max={20} unit="px" onChange={(blur) => a.set({ blur })} />
            </div>
          )}
        </Section>

        <Section title="Font">
          <div className="flex flex-wrap gap-1.5">
            {(["theme", ...Object.keys(FONTS)] as (FontChoice | "theme")[]).map((f) => (
              <button
                key={f}
                onClick={() => a.set({ font: f })}
                aria-pressed={a.font === f}
                style={f === "theme" ? undefined : { fontFamily: FONTS[f].stack }}
                className={cn(
                  "rounded-full px-3 py-1 text-sm ring-1",
                  a.font === f ? "bg-accent text-accent-fg ring-accent" : "text-muted ring-line hover:bg-hover hover:text-fg",
                )}
              >
                {f === "theme" ? "Theme default" : FONTS[f].label}
              </button>
            ))}
          </div>
        </Section>

        <Section
          title="Custom CSS"
          hint="Advanced: CSS added after everything else. Override the --color-* variables (e.g. --color-accent) or style any element."
        >
          <textarea
            value={a.customCss}
            onChange={(e) => a.set({ customCss: e.target.value })}
            spellCheck={false}
            aria-label="Custom CSS"
            rows={4}
            placeholder={":root {\n  --color-accent: hotpink;\n}"}
            className="w-full resize-y rounded-md border border-line bg-rail p-2 font-mono text-xs text-fg placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
          />
        </Section>

        <div className="flex justify-between border-t border-line pt-4">
          <Button variant="ghost" size="sm" onClick={() => a.reset()}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset all
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            <X className="h-3.5 w-3.5" /> Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
