/**
 * A small built-in set of shortcodes, enough for everyday chat and reactions.
 * TODO: swap for a full emoji dataset (e.g. emojibase) when the client grows a real picker.
 */
export const EMOJI: Record<string, string> = {
  thumbsup: "👍", "+1": "👍", thumbsdown: "👎", "-1": "👎", heart: "❤️", joy: "😂", smile: "😄", slight_smile: "🙂",
  grin: "😁", laughing: "😆", wink: "😉", blush: "😊", heart_eyes: "😍", thinking: "🤔", neutral_face: "😐",
  rolling_eyes: "🙄", sweat_smile: "😅", sob: "😭", cry: "😢", scream: "😱", angry: "😠", sunglasses: "😎",
  upside_down: "🙃", partying_face: "🥳", exploding_head: "🤯", eyes: "👀", wave: "👋", clap: "👏", pray: "🙏",
  raised_hands: "🙌", muscle: "💪", ok_hand: "👌", point_up: "☝️", fire: "🔥", tada: "🎉", rocket: "🚀",
  sparkles: "✨", star: "⭐", "100": "💯", white_check_mark: "✅", x: "❌", warning: "⚠️", question: "❓",
  exclamation: "❗", bug: "🐛", computer: "💻", books: "📚", memo: "📝", bulb: "💡", coffee: "☕", pizza: "🍕",
  skull: "💀", poop: "💩", ghost: "👻", robot: "🤖", brain: "🧠", hourglass: "⌛", calendar: "📅", lock: "🔒",
  wrench: "🔧", hammer: "🔨", link: "🔗", pushpin: "📌", heavy_plus_sign: "➕", arrow_up: "⬆️", arrow_down: "⬇️",
};

/** Emoji shown first in pickers. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "🙏", "🔥", "✅"];

export const PICKER = [...new Set(Object.values(EMOJI))];

/** Replaces :shortcode: with the emoji, leaving unknown codes alone. */
export function replaceShortcodes(text: string): string {
  return text.replace(/:([a-z0-9_+-]+):/g, (all, code: string) => EMOJI[code] ?? all);
}

export function searchEmoji(query: string, limit = 8): { code: string; char: string }[] {
  const q = query.toLowerCase();
  const seen = new Set<string>();
  const out: { code: string; char: string }[] = [];
  for (const [code, char] of Object.entries(EMOJI)) {
    if (!code.startsWith(q) || seen.has(char)) continue;
    seen.add(char);
    out.push({ code, char });
    if (out.length >= limit) break;
  }
  return out;
}
