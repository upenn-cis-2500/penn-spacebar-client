import { create } from "zustand";
import { persist } from "zustand/middleware";
import { BACKDROPS, DEFAULT_THEME, FONTS, getTheme, type FontChoice, type Palette } from "./themes";

/**
 * Per-browser appearance settings: theme, accent, background, font and custom CSS.
 * Kept in localStorage, never sent to the server.
 */
export type Background =
  | { kind: "none" }
  | { kind: "preset"; id: string }
  /** An http(s) URL or a data: URL from an uploaded file. */
  | { kind: "image"; src: string };

export type Appearance = {
  theme: string;
  /** Overrides the theme's accent colour; null keeps the theme's own. */
  accent: string | null;
  background: Background;
  /** 0-20 px blur on the background. */
  blur: number;
  /** 0-80 % darkening (or lightening, on light themes) of the background. */
  dim: number;
  /** 40-100 % opacity of the panels over a background. */
  opacity: number;
  font: FontChoice | "theme";
  /** Free-form CSS, like BetterDiscord/Vencord "Quick CSS". */
  customCss: string;
};

export const DEFAULT_APPEARANCE: Appearance = {
  theme: DEFAULT_THEME,
  accent: null,
  background: { kind: "none" },
  blur: 0,
  dim: 25,
  opacity: 82,
  font: "theme",
  customCss: "",
};

type Store = Appearance & { set: (p: Partial<Appearance>) => void; reset: () => void };

export const useAppearance = create<Store>()(
  persist(
    (set) => ({
      ...DEFAULT_APPEARANCE,
      set: (p) => set(p),
      reset: () => set(DEFAULT_APPEARANCE),
    }),
    {
      name: "spacebar.appearance",
      version: 1,
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
    },
  ),
);

const VARS: [keyof Palette, string][] = [
  ["rail", "rail"],
  ["sidebar", "sidebar"],
  ["pane", "pane"],
  ["elevated", "elevated"],
  ["hover", "hover"],
  ["line", "line"],
  ["fg", "fg"],
  ["muted", "muted"],
  ["faint", "faint"],
  ["accent", "accent"],
  ["accentFg", "accent-fg"],
  ["accent2", "accent-2"],
  ["active", "active"],
  ["activeFg", "active-fg"],
  ["online", "online"],
  ["danger", "danger"],
];

/** Surfaces that turn see-through when a background image is showing. */
const GLASS: (keyof Palette)[] = ["rail", "sidebar", "pane", "hover", "elevated"];

function fill(p: Partial<Palette>, base: Palette): Palette {
  const out = { ...base, ...p };
  out.accent2 = p.accent2 ?? (p.accent ? p.accent : base.accent2) ?? out.accent;
  out.active = p.active ?? (p.hover ? p.hover : base.active) ?? out.hover;
  out.activeFg = p.activeFg ?? (p.fg ? p.fg : base.activeFg) ?? out.fg;
  return out;
}

/**
 * One rule of colour variables. With `base`, only variables that differ from it
 * (or that turn see-through) are written, so custom CSS on :root still reaches them.
 */
function block(selector: string, p: Palette, alpha: number | null, scheme: "dark" | "light", base?: Palette): string {
  const keep = VARS.filter(([k]) => !base || p[k] !== base[k] || (alpha !== null && GLASS.includes(k)));
  if (!keep.length) return "";
  const lines = keep.map(([k, name]) => {
    const v = p[k]!;
    if (alpha !== null && GLASS.includes(k)) {
      // Hover and raised surfaces stay a little more solid so text on them stays readable.
      const a = k === "hover" || k === "elevated" ? Math.min(100, alpha + 10) : k === "rail" ? Math.min(100, alpha + 6) : alpha;
      return `--color-${name}: color-mix(in srgb, ${v} ${a}%, transparent);`;
    }
    return `--color-${name}: ${v};`;
  });
  // Mention chips: a readable tint of the accent for this surface.
  if (!base || p.accent !== base.accent) lines.push(`--color-mention: color-mix(in srgb, ${p.accent} ${scheme === "dark" ? 45 : 75}%, ${scheme === "dark" ? "white" : "black"});`);
  // Text that inherits its colour (no text-* class) must follow this surface's palette too.
  if (keep.some(([k]) => k === "fg")) lines.push("color: var(--color-fg);");
  return `${selector} {\n  ${lines.join("\n  ")}\n}`;
}

/** Only allow plain image URLs into the generated stylesheet. */
export function safeImageUrl(src: string): string | null {
  const s = src.trim();
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  if (!/^https?:\/\/[^\s]+$/i.test(s)) return null;
  // Percent-encode anything that could end the url("...") token.
  return s.replace(/["'()\\<>]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

/** Black or white, whichever reads better on the given #rrggbb colour. */
export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? "#111111" : "#ffffff";
}

export function backgroundCss(bg: Background): string | null {
  if (bg.kind === "preset") return BACKDROPS.find((b) => b.id === bg.id)?.css ?? null;
  if (bg.kind === "image") {
    const url = safeImageUrl(bg.src);
    return url ? `url("${url}") center / cover no-repeat` : null;
  }
  return null;
}

/** Builds the stylesheet for a set of appearance settings. */
export function buildCss(a: Appearance): string {
  const theme = getTheme(a.theme);
  const accent = a.accent ? { accent: a.accent, accent2: a.accent, accentFg: readableOn(a.accent) } : {};
  const main = fill({ ...theme.colors, ...accent }, theme.colors);
  const nav = fill({ ...theme.nav, ...(theme.nav?.accent ? {} : accent) }, main);
  const bg = backgroundCss(a.background);
  const alpha = bg ? Math.max(40, Math.min(100, a.opacity)) : null;
  const font = FONTS[a.font === "theme" ? (theme.font ?? "inter") : a.font].stack;

  const parts = [
    block(":root", main, null, theme.scheme),
    `:root { color-scheme: ${theme.scheme}; --font-sans: ${font}; }`,
    block("[data-surface='main']", main, alpha, theme.scheme, main),
    block("[data-surface='nav']", nav, alpha, theme.nav ? "dark" : theme.scheme, main),
  ];
  if (bg) {
    const dim = Math.max(0, Math.min(80, a.dim)) / 100;
    const shade = theme.scheme === "dark" ? `rgba(0,0,0,${dim})` : `rgba(255,255,255,${dim})`;
    parts.push(
      `body { background: ${main.rail}; }`,
      `.auth-backdrop { background: transparent; }`,
      `body::before { content: ""; position: fixed; inset: ${a.blur ? -a.blur * 3 : 0}px; z-index: -1; pointer-events: none; background: linear-gradient(${shade}, ${shade}), ${bg}; filter: ${a.blur ? `blur(${a.blur}px)` : "none"}; }`,
    );
  }
  return parts.join("\n");
}

let styleEl: HTMLStyleElement | null = null;
let customEl: HTMLStyleElement | null = null;

function apply(a: Appearance) {
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "spacebar-theme";
    customEl = document.createElement("style");
    customEl.id = "spacebar-custom-css";
    document.head.append(styleEl, customEl);
  }
  styleEl.textContent = buildCss(a);
  // Custom CSS goes last so it can override anything.
  customEl!.textContent = a.customCss;
  document.documentElement.classList.toggle("dark", getTheme(a.theme).scheme === "dark");
  document.documentElement.dataset.theme = getTheme(a.theme).id;
}

/** Applies the saved appearance now and whenever it changes. Call once at start-up. */
export function initAppearance() {
  apply(useAppearance.getState());
  useAppearance.subscribe(apply);
}

/**
 * Shrinks an uploaded image so it fits comfortably in localStorage
 * (about 5 MB per site), and returns it as a data: URL.
 */
export async function imageFileToDataUrl(file: File, maxSide = 1920): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.85, 0.7, 0.55]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < 1_500_000) return url;
  }
  return canvas.toDataURL("image/jpeg", 0.4);
}
