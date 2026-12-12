import type { Channel, Guild, Message } from "./types";

/** Ask for desktop notification permission. Browsers only allow this from a user gesture. */
export function requestNotificationPermission() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
}

/** Shows a desktop notification for a DM or mention, when the tab isn't being looked at. */
export function notifyMessage(m: Message, channel: Channel | undefined, guild: Guild | undefined) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  const who = m.author.global_name || m.author.username;
  const where = guild && channel?.name ? ` (#${channel.name}, ${guild.name})` : "";
  const body = m.content || (m.attachments?.length ? "Sent an attachment" : "");
  const n = new Notification(`${who}${where}`, { body: body.slice(0, 200), tag: m.channel_id });
  n.onclick = () => {
    window.focus();
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    const path = `${base}/channels/${channel?.guild_id ?? "@me"}/${m.channel_id}`;
    history.pushState({}, "", path);
    dispatchEvent(new PopStateEvent("popstate"));
    n.close();
  };
}
