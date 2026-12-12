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
| Markdown | `src/lib/markdown.tsx` | Safe subset rendered to React elements, never `innerHTML`. |

Spacebar quirks handled here: `GUILD_CREATE` uses the "client state v2" guild shape (fields under `properties`), and `GET /guilds/:id/members` omits user objects, so the member list is loaded over the gateway (op 8).

## Working today

Sign in (including TOTP), register, create and join servers, invite links with a landing page, text channels with categories, DMs (start one from a profile or the + button), message history with infinite scroll, date dividers and a "new messages" line, sending with optimistic updates, file attachments (picker, paste or drag and drop, with image previews), replies, reactions, editing (Up arrow edits your last message) and deleting, `@`/`#`/`:emoji:` autocomplete, unread and mention badges with a tab-title count and desktop notifications, profile popovers, typing indicators, member list with roles and presence, a phone layout, and reconnect.

## Not yet

Settings screens (user, server, channels, roles), threads, search and a quick switcher, pins, custom emoji, link embeds, and voice and video.

## License

Apache License 2.0. See [LICENSE](LICENSE).
