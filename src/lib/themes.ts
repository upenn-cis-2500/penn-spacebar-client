/**
 * Built-in colour themes.
 *
 * A theme fills in the CSS colour variables that every component already uses
 * (bg-pane, text-muted, ...). A theme may give the navigation area (server rail
 * and channel list) its own palette, which is how the Slack-style themes get a
 * coloured sidebar next to a light message pane.
 *
 * The Catppuccin, Dracula, Nord and Rosé Pine palettes are MIT licensed; see
 * THIRD_PARTY_NOTICES.md. Only their published colour values are used here.
 */

export type Palette = {
  rail: string;
  sidebar: string;
  pane: string;
  elevated: string;
  hover: string;
  line: string;
  fg: string;
  muted: string;
  faint: string;
  accent: string;
  accentFg: string;
  /** Second accent, used in gradients. Defaults to the accent. */
  accent2?: string;
  /** Background and text of the selected channel. Default: hover and fg. */
  active?: string;
  activeFg?: string;
  online: string;
  danger: string;
};

export type FontChoice = "inter" | "system" | "rounded" | "serif" | "mono";

export type Theme = {
  id: string;
  name: string;
  /** Light or dark: sets the browser's color-scheme (form controls, scrollbars). */
  scheme: "dark" | "light";
  colors: Palette;
  /** Overrides for the server rail and channel list. */
  nav?: Partial<Palette>;
  /** Font the theme looks best with, used when the font setting is "theme". */
  font?: FontChoice;
  /** Shown under the name in the picker. */
  credit?: string;
};

const dark = { online: "#34c38f", danger: "#ef5d6c", accentFg: "#ffffff" };
const light = {
  rail: "#e3e5ea",
  sidebar: "#f2f3f5",
  pane: "#ffffff",
  elevated: "#ebedf0",
  hover: "#e6e8ec",
  line: "#dfe1e6",
  fg: "#1d1f26",
  muted: "#5a6070",
  faint: "#8a8f9c",
  online: "#1f9d6b",
  danger: "#d93c4e",
  accentFg: "#ffffff",
};

export const THEMES: Theme[] = [
  {
    id: "spacebar",
    name: "Spacebar",
    scheme: "dark",
    colors: {
      ...dark,
      rail: "#12131a",
      sidebar: "#1a1c25",
      pane: "#20222d",
      elevated: "#2a2d3a",
      hover: "#2f3241",
      line: "#2e3140",
      fg: "#e6e8f0",
      muted: "#9399ad",
      faint: "#6b7085",
      accent: "#6d5df6",
      accent2: "#c05df6",
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    scheme: "dark",
    colors: {
      ...dark,
      rail: "#000000",
      sidebar: "#09090b",
      pane: "#0e0e11",
      elevated: "#1a1a1f",
      hover: "#1d1d23",
      line: "#232329",
      fg: "#ececf1",
      muted: "#9a9aa6",
      faint: "#666672",
      accent: "#3b82f6",
      accent2: "#06b6d4",
    },
  },
  {
    id: "daylight",
    name: "Daylight",
    scheme: "light",
    colors: { ...light, accent: "#5b4be0", accent2: "#d946ef" },
  },
  // Slack-style: a strongly coloured sidebar next to a plain light pane.
  {
    id: "plum",
    name: "Plum",
    scheme: "light",
    colors: { ...light, accent: "#7c3085", accent2: "#e0457b" },
    nav: {
      rail: "#2a0a2c",
      sidebar: "#3f0e40",
      elevated: "#5a2a5c",
      hover: "#532755",
      line: "#5a2a5c",
      fg: "#ffffff",
      muted: "#d6c6d6",
      faint: "#a58ba6",
      active: "#1164a3",
      activeFg: "#ffffff",
    },
  },
  {
    id: "penn",
    name: "Penn",
    scheme: "light",
    colors: { ...light, accent: "#990000", accent2: "#011f5b" },
    nav: {
      rail: "#00163f",
      sidebar: "#011f5b",
      elevated: "#173a7a",
      hover: "#0e2f6d",
      line: "#173a7a",
      fg: "#ffffff",
      muted: "#bcc8e4",
      faint: "#8698c2",
      accent: "#990000",
      active: "#990000",
      activeFg: "#ffffff",
    },
  },
  {
    id: "evergreen",
    name: "Evergreen",
    scheme: "light",
    colors: { ...light, accent: "#2f855a", accent2: "#0d9488" },
    nav: {
      rail: "#0c241a",
      sidebar: "#133325",
      elevated: "#1f4a36",
      hover: "#1b4130",
      line: "#1f4a36",
      fg: "#f2fbf6",
      muted: "#b5d4c3",
      faint: "#7ea692",
      accent: "#38a169",
      active: "#e8b33c",
      activeFg: "#1a1405",
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    scheme: "dark",
    colors: {
      ...dark,
      rail: "#0a1520",
      sidebar: "#0e1d2c",
      pane: "#122538",
      elevated: "#1a3049",
      hover: "#1d3650",
      line: "#1f3a57",
      fg: "#e2eef8",
      muted: "#8ea8c1",
      faint: "#5f7a94",
      accent: "#1fb5cc",
      accent2: "#4c6ef5",
      accentFg: "#04222a",
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    scheme: "dark",
    colors: {
      ...dark,
      rail: "#180f15",
      sidebar: "#22151d",
      pane: "#2a1a23",
      elevated: "#3a2430",
      hover: "#3e2734",
      line: "#432a39",
      fg: "#f6eaef",
      muted: "#c19cad",
      faint: "#8c6a7a",
      accent: "#ff7a59",
      accent2: "#e64980",
      accentFg: "#2a0e08",
    },
  },
  {
    id: "terminal",
    name: "Terminal",
    scheme: "dark",
    font: "mono",
    colors: {
      rail: "#000000",
      sidebar: "#040904",
      pane: "#08100a",
      elevated: "#0f2014",
      hover: "#112618",
      line: "#15301e",
      fg: "#b8f5c4",
      muted: "#6fbf84",
      faint: "#3f7a52",
      accent: "#39ff88",
      accent2: "#00d0ff",
      accentFg: "#001a0b",
      online: "#39ff88",
      danger: "#ff5f56",
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    scheme: "dark",
    credit: "Palette by Catppuccin (MIT)",
    colors: {
      rail: "#11111b",
      sidebar: "#181825",
      pane: "#1e1e2e",
      elevated: "#313244",
      hover: "#292a3c",
      line: "#313244",
      fg: "#cdd6f4",
      muted: "#a6adc8",
      faint: "#6c7086",
      accent: "#cba6f7",
      accent2: "#f5c2e7",
      accentFg: "#1e1e2e",
      online: "#a6e3a1",
      danger: "#f38ba8",
    },
  },
  {
    id: "catppuccin-latte",
    name: "Catppuccin Latte",
    scheme: "light",
    credit: "Palette by Catppuccin (MIT)",
    colors: {
      rail: "#dce0e8",
      sidebar: "#e6e9ef",
      pane: "#eff1f5",
      elevated: "#ccd0da",
      hover: "#dfe2ea",
      line: "#ccd0da",
      fg: "#4c4f69",
      muted: "#6c6f85",
      faint: "#9ca0b0",
      accent: "#8839ef",
      accent2: "#ea76cb",
      accentFg: "#ffffff",
      online: "#40a02b",
      danger: "#d20f39",
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    scheme: "dark",
    credit: "Palette by Dracula Theme (MIT)",
    colors: {
      rail: "#191a21",
      sidebar: "#21222c",
      pane: "#282a36",
      elevated: "#44475a",
      hover: "#343746",
      line: "#3a3c4e",
      fg: "#f8f8f2",
      muted: "#b4b9d6",
      faint: "#6272a4",
      accent: "#bd93f9",
      accent2: "#ff79c6",
      accentFg: "#282a36",
      online: "#50fa7b",
      danger: "#ff5555",
    },
  },
  {
    id: "nord",
    name: "Nord",
    scheme: "dark",
    credit: "Palette by Nord (MIT)",
    colors: {
      rail: "#242933",
      sidebar: "#2b303b",
      pane: "#2e3440",
      elevated: "#3b4252",
      hover: "#3b4252",
      line: "#434c5e",
      fg: "#eceff4",
      muted: "#b4bccb",
      faint: "#7b869a",
      accent: "#88c0d0",
      accent2: "#81a1c1",
      accentFg: "#2e3440",
      online: "#a3be8c",
      danger: "#bf616a",
    },
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    scheme: "dark",
    credit: "Palette by Rosé Pine (MIT)",
    colors: {
      rail: "#13111d",
      sidebar: "#191724",
      pane: "#1f1d2e",
      elevated: "#26233a",
      hover: "#2a273f",
      line: "#2a273f",
      fg: "#e0def4",
      muted: "#908caa",
      faint: "#6e6a86",
      accent: "#c4a7e7",
      accent2: "#ebbcba",
      accentFg: "#191724",
      online: "#9ccfd8",
      danger: "#eb6f92",
    },
  },
];

export const DEFAULT_THEME = "spacebar";

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export const FONTS: Record<FontChoice, { label: string; stack: string }> = {
  inter: { label: "Inter", stack: `"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif` },
  system: { label: "System", stack: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` },
  rounded: { label: "Rounded", stack: `ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", "Quicksand", system-ui, sans-serif` },
  serif: { label: "Serif", stack: `ui-serif, "Iowan Old Style", "Charter", Georgia, serif` },
  mono: { label: "Mono", stack: `ui-monospace, "JetBrains Mono", "SF Mono", "Cascadia Code", Menlo, Consolas, monospace` },
};

/**
 * Background presets. All are drawn with CSS gradients, so there are no image
 * files to license or download.
 */
export type Backdrop = { id: string; name: string; css: string };

const stars = (n: number, seed: number) => {
  // Deterministic pseudo-random star field made of tiny radial gradients.
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rnd() < 0.15 ? 1.6 : 0.9;
    const a = (0.4 + rnd() * 0.6).toFixed(2);
    out.push(`radial-gradient(${r}px ${r}px at ${(rnd() * 100).toFixed(1)}% ${(rnd() * 100).toFixed(1)}%, rgba(255,255,255,${a}) 50%, transparent 100%)`);
  }
  return out.join(",");
};

export const BACKDROPS: Backdrop[] = [
  {
    id: "nebula",
    name: "Nebula",
    css: `${stars(90, 7)}, radial-gradient(ellipse at 20% 30%, #5b2a86 0%, transparent 55%), radial-gradient(ellipse at 80% 70%, #1d4e89 0%, transparent 55%), radial-gradient(ellipse at 60% 10%, #b8336a 0%, transparent 40%), #07070f`,
  },
  {
    id: "aurora",
    name: "Aurora",
    css: `radial-gradient(ellipse 80% 50% at 30% 20%, rgba(52,211,153,.55), transparent 70%), radial-gradient(ellipse 60% 60% at 75% 35%, rgba(56,189,248,.45), transparent 70%), radial-gradient(ellipse 70% 40% at 50% 90%, rgba(168,85,247,.45), transparent 70%), linear-gradient(180deg, #04111c, #0b1b2e)`,
  },
  {
    id: "dusk",
    name: "Dusk",
    css: `linear-gradient(160deg, #ff9a8b 0%, #ff6a88 35%, #7b4397 70%, #2c1b4e 100%)`,
  },
  {
    id: "lagoon",
    name: "Lagoon",
    css: `radial-gradient(circle at 15% 85%, #a7f3d0 0%, transparent 40%), radial-gradient(circle at 85% 15%, #93c5fd 0%, transparent 45%), linear-gradient(135deg, #0ea5e9, #14b8a6)`,
  },
  {
    id: "blueprint",
    name: "Blueprint",
    css: `linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(rgba(255,255,255,.14) 1px, transparent 1px) 0 0 / 120px 120px, linear-gradient(90deg, rgba(255,255,255,.14) 1px, transparent 1px) 0 0 / 120px 120px, #1b3a6b`,
  },
  {
    id: "confetti",
    name: "Confetti",
    css: `radial-gradient(circle at 10% 20%, #f472b6 0 6px, transparent 7px) 0 0 / 140px 140px, radial-gradient(circle at 60% 70%, #60a5fa 0 5px, transparent 6px) 0 0 / 110px 110px, radial-gradient(circle at 30% 80%, #facc15 0 4px, transparent 5px) 0 0 / 90px 90px, radial-gradient(circle at 80% 30%, #34d399 0 5px, transparent 6px) 0 0 / 160px 160px, #fdf6ee`,
  },
];
