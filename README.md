# Spacebar web client

A modern web client for [Spacebar](https://github.com/spacebarchat/server), with a layout that will feel familiar to Discord users: server rail, channel list, message pane and member list. It's built with React, Vite, TypeScript, Tailwind CSS and Radix UI primitives (shadcn-style components).

The client is a static single-page app. The Spacebar server serves it at **`/app`** from the same Node.js process, so there's nothing extra to deploy.

## Using it with the course server

This repo is a git submodule of the course's Spacebar server at `client/`. From the server repo:

```bash
git clone --recursive <server repo URL>
cd spacebar
npm install        # installs the server, then installs and builds this client
npm run build      # builds the server
npm start          # serves API, gateway, CDN and the client on :3001
```

Then open <http://localhost:3001> (it redirects to `/app`). See the server README for the database and config it needs.

If you cloned without `--recursive`, `npm install` fetches the submodule for you. To rebuild only the client after changing it, run `npm run build:client` in the server repo.

## Developing the client

Run the server as above, then in this folder:

```bash
npm install
npm run dev        # http://localhost:5173/app/ with hot reload
```

In development the client talks to the server at `VITE_INSTANCE_URL` (default `http://localhost:3001`; override it in a `.env.local` file, see `.env.example`). Spacebar's CORS policy allows this.

## How it works

| Area | Where | Notes |
|---|---|---|
| Instance discovery | `src/lib/api.ts` | Reads `/.well-known/spacebar/client` for the API, CDN and gateway URLs. |
| REST | `src/lib/api.ts` | `fetch` wrapper that adds the token and flattens Spacebar's error format. |
| Gateway | `src/lib/gateway.ts` | JSON WebSocket: hello, identify, heartbeat, resume, reconnect with backoff. |
| State | `src/store/index.ts` | One Zustand store fed by gateway events (READY, MESSAGE_*, GUILD_*, CHANNEL_*, TYPING_START, GUILD_MEMBERS_CHUNK, ...). |
| UI | `src/components`, `src/pages` | Guild rail, channel sidebar, message pane and composer, member list, auth pages. |
| User Settings | `src/components/settings` | Full-screen settings: My Account, Profiles and Appearance. |
| Themes | `src/lib/themes.ts`, `src/lib/appearance.ts` | Palettes, backgrounds and fonts; writes the `--color-*` CSS variables at runtime. |
| Markdown | `src/lib/markdown.tsx` | Safe subset rendered to React elements, never `innerHTML`. |

Spacebar quirks handled here: `GUILD_CREATE` uses the "client state v2" guild shape (fields under `properties`), and `GET /guilds/:id/members` omits user objects, so the member list is loaded over the gateway (op 8).

## Working today

Sign in (including TOTP), register, create and join servers, invite links with a landing page, text channels with categories, DMs (start one from a profile or the + button), message history with infinite scroll, date dividers and a "new messages" line, sending with optimistic updates, file attachments (picker, paste or drag and drop, with image previews), replies, reactions, editing (Up arrow edits your last message) and deleting, `@`/`#`/`:emoji:` autocomplete, unread and mention badges with a tab-title count and desktop notifications, profile popovers, typing indicators, member list with roles and presence, a phone layout, and reconnect.

## User Settings

The gear next to your name opens **User Settings** (clicking your name shows your own profile card with an *Edit profile* button).

- **My Account**: change username or email (both ask for your current password, as on Discord), change password (the client switches to the fresh token the server returns), see whether two-factor is on, and disable or delete the account. Log out is here too.
- **Profiles**: avatar and banner (cropped and scaled in the browser before upload), banner color, pronouns, About me (markdown) and display name, with a live preview card and an unsaved-changes bar. Profile cards elsewhere fetch `GET /users/:id/profile`, so other people see these fields.
- **Appearance**: the theme picker described below.

Endpoints used: `PATCH /users/@me` (avatar, username, email, password, display name), `PATCH /users/@me/profile` (bio, pronouns, accent color, banner), `POST /users/@me/disable` and `POST /users/@me/delete`, plus `USER_UPDATE` from the gateway. Spacebar doesn't store display names (`global_name`) yet, so that field is greyed out with a note until the server sends `global_name`. `scripts/settings-e2e.cjs` drives all of this against a real server; screenshots are in [docs/settings](docs/settings).

## Themes and backgrounds

**User Settings → Appearance** holds the theme picker. Settings are saved in the browser, not on the server.

- **14 themes**: Spacebar, Midnight, Daylight, Ocean, Sunset and Terminal; Slack-style Plum, Penn and Evergreen (a coloured sidebar next to a light message pane); and the Catppuccin (Mocha and Latte), Dracula, Nord and Rosé Pine palettes.
- **Accent color** picker, and a font choice (Inter, system, rounded, serif or mono).
- **Backgrounds**: six built-in ones drawn with CSS (no image files), an uploaded image, or an image link, with panel opacity, darken and blur sliders.
- **Custom CSS**, like BetterDiscord's or Vencord's "Quick CSS". Every colour is a CSS variable, so a theme can be as short as `:root { --color-accent: hotpink; }`. The variables are `--color-rail`, `-sidebar`, `-pane`, `-elevated`, `-hover`, `-line`, `-fg`, `-muted`, `-faint`, `-accent`, `-accent-fg`, `-accent-2`, `-active`, `-active-fg`, `-mention`, `-online` and `-danger`. The server rail and channel list are under `[data-surface="nav"]`, the rest of the app under `[data-surface="main"]`.

Discord themes for BetterDiscord or Vencord can't be loaded as-is, because they target the class names of Discord's own app. Their colours carry over by setting the variables above. Screenshots of every theme are in [docs/themes](docs/themes), and `scripts/theme-screenshots.cjs` regenerates them against a mock server.

To add a theme, add an entry to `THEMES` in `src/lib/themes.ts`.

## Not yet

Server, channel and role settings, two-factor setup, threads, search and a quick switcher, pins, custom emoji, link embeds, and voice and video.

## License

Apache License 2.0. See [LICENSE](LICENSE). Some theme palettes come from MIT-licensed projects; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
