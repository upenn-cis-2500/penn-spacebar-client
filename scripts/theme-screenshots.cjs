/*
 * Screenshots every theme against a mock Spacebar server (REST and gateway are
 * faked with Playwright routes, so no server or database is needed).
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/theme-screenshots.cjs [name-filter]
 *
 * Needs Playwright (`npm i -D playwright` or a global install on NODE_PATH).
 * Writes PNGs to /tmp/shots/out.
 */
const { chromium } = require('playwright');
require('fs').mkdirSync('/tmp/shots/out', { recursive: true });
const ORIGIN = 'http://localhost:4173';
const EPOCH = 1420070400000n;
const T0 = Date.parse('2026-12-12T15:00:00Z');
const sf = (ms, n = 0) => (((BigInt(ms) - EPOCH) << 22n) + BigInt(n)).toString();
const U = (id, username, global_name, extra = {}) => ({ id, username, global_name, avatar: null, discriminator: '0001', ...extra });
const me = U('100', 'zack', 'Zack');
const ada = U('101', 'ada', 'Ada Lovelace');
const grace = U('102', 'grace', 'Grace Hopper');
const alan = U('103', 'alan', 'Alan Turing');
const edsger = U('104', 'edsger', 'Edsger');
const bot = U('105', 'autograder', 'Autograder', { bot: true });
const G = '900';
const ch = (id, name, type, position, parent_id, extra = {}) => ({ id, name, type, position, parent_id, guild_id: G, ...extra });
const channels = [
  ch('910', 'Course', 4, 0, null),
  ch('911', 'announcements', 5, 1, '910'),
  ch('912', 'general', 0, 2, '910', { topic: 'Anything CIS 2500', last_message_id: sf(T0 + 3600e3) }),
  ch('913', 'homework-help', 0, 3, '910', { last_message_id: sf(T0 + 9e9) }),
  ch('914', 'project-teams', 0, 4, '910'),
  ch('920', 'Hangouts', 4, 5, null),
  ch('921', 'random', 0, 6, '920', { last_message_id: sf(T0 + 9e9) }),
  ch('922', 'Office Hours', 2, 7, '920'),
];
const roles = [
  { id: G, name: '@everyone', color: 0, position: 0, hoist: false },
  { id: '951', name: 'Instructor', color: 0xe0729b, position: 3, hoist: true },
  { id: '952', name: 'TA', color: 0x4c8ee8, position: 2, hoist: true },
];
const guild = { id: G, name: 'CIS 2500', icon: null, owner_id: '100', channels, roles, joined_at: '2026-09-01T00:00:00Z' };
const others = ['Distributed Systems', 'Penn Hackers', 'Board Games'].map((name, i) => ({ id: String(960 + i), name, icon: null, channels: [ch(String(970 + i), 'general', 0, 0, null, { guild_id: String(960 + i) })], roles: [], joined_at: '2026-09-01T00:00:00Z' }));
const msg = (n, author, content, mins, extra = {}) => ({ id: sf(T0 + mins * 60e3, n), channel_id: '912', guild_id: G, author, content, timestamp: new Date(T0 + mins * 60e3).toISOString(), edited_timestamp: null, attachments: [], mentions: [], mention_roles: [], mention_everyone: false, type: 0, ...extra });
const m1 = msg(1, ada, 'Morning all! Has anyone started on **HW3** yet? The gateway part looks fun.', 0);
const messages = [
  m1,
  msg(2, grace, 'Started last night. The trick is handling `op 10` Hello before you identify.', 2, { reactions: [{ emoji: { name: '🙌' }, count: 3, me: true }, { emoji: { name: '👀' }, count: 1 }] }),
  msg(3, grace, 'Here is roughly what my heartbeat loop looks like:\n```ts\nsetInterval(() => ws.send(JSON.stringify({ op: 1, d: seq })), interval);\n```', 3),
  msg(4, alan, '<@100> are office hours still on for Thursday?', 9, { mentions: [me] }),
  msg(5, me, 'Yes! Thursday 3–5pm in Levine 307, and on the Office Hours voice channel.', 12, { message_reference: { message_id: sf(T0 + 9 * 60e3, 4) }, referenced_message: msg(4, alan, '<@100> are office hours still on for Thursday?', 9) }),
  msg(6, bot, '✅ HW3 autograder is live. Submit with `make submit`. Current pass rate: 72%', 30),
  msg(7, edsger, 'Reminder that ||goto is considered harmful|| 😄', 45, { reactions: [{ emoji: { name: '😂' }, count: 5 }] }),
  msg(8, ada, 'Ha. Anyone want to pair on the reactions part this afternoon?', 60),
];
const members = [me, ada, grace, alan, edsger, bot].map((user, i) => ({ user, roles: i === 0 ? ['951'] : i === 2 ? ['952'] : [], joined_at: '2026-09-01T00:00:00Z', nick: null }));
const presences = [me, ada, grace, alan, bot].map((u, i) => ({ user: { id: u.id }, status: i === 3 ? 'idle' : 'online' }));
const dm = { id: '980', type: 1, recipients: [ada], last_message_id: sf(T0) };

async function setup(page, appearance) {
  await page.route('**/.well-known/spacebar/client', (r) => r.fulfill({ json: { api: { baseUrl: ORIGIN, apiVersions: { default: '9' } }, cdn: { baseUrl: ORIGIN }, gateway: { baseUrl: 'ws://localhost:4173/gw' } } }));
  await page.route('**/api/v9/**', (r) => {
    const u = new URL(r.request().url());
    if (r.request().method() === 'GET' && /\/channels\/912\/messages/.test(u.pathname)) return r.fulfill({ json: u.searchParams.get('before') ? [] : [...messages].reverse() });
    if (r.request().method() === 'GET' && /\/messages/.test(u.pathname)) return r.fulfill({ json: [] });
    if (u.pathname.endsWith('/users/@me')) return r.fulfill({ json: me });
    return r.fulfill({ json: {} });
  });
  await page.routeWebSocket('ws://localhost:4173/gw/**', (ws) => {
    let s = 0;
    ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 40000 } }));
    ws.onMessage((raw) => {
      const p = JSON.parse(raw);
      if (p.op === 1) ws.send(JSON.stringify({ op: 11 }));
      if (p.op === 2) ws.send(JSON.stringify({ op: 0, t: 'READY', s: ++s, d: { session_id: 'x', user: me, guilds: [guild, ...others], private_channels: [dm], read_state: [{ channel_id: '912', last_message_id: sf(T0 + 3600e3), mention_count: 0 }, { channel_id: '913', last_message_id: '0', mention_count: 2 }] } }));
      if (p.op === 8) ws.send(JSON.stringify({ op: 0, t: 'GUILD_MEMBERS_CHUNK', s: ++s, d: { guild_id: G, members, presences, chunk_index: 0, chunk_count: 1 } }));
    });
  });
  await page.addInitScript((a) => {
    localStorage.setItem('sb.token', 'tok');
    localStorage.setItem('spacebar.appearance', JSON.stringify({ state: a, version: 1 }));
  }, appearance);
}

const base = { accent: null, background: { kind: 'none' }, blur: 0, dim: 25, opacity: 82, font: 'theme', customCss: '' };
const shots = [
  ...['spacebar', 'midnight', 'daylight', 'plum', 'penn', 'evergreen', 'ocean', 'sunset', 'terminal', 'catppuccin-mocha', 'catppuccin-latte', 'dracula', 'nord', 'rose-pine'].map((t) => ({ file: `theme-${t}`, a: { theme: t } })),
  { file: 'bg-nebula', a: { theme: 'spacebar', background: { kind: 'preset', id: 'nebula' }, opacity: 66, dim: 0 } },
  { file: 'bg-aurora', a: { theme: 'ocean', background: { kind: 'preset', id: 'aurora' }, opacity: 72, dim: 0, blur: 8 } },
  { file: 'bg-dusk', a: { theme: 'sunset', background: { kind: 'preset', id: 'dusk' }, opacity: 75, dim: 20, blur: 4 } },
  { file: 'bg-confetti', a: { theme: 'daylight', background: { kind: 'preset', id: 'confetti' }, opacity: 85, dim: 0 } },
  { file: 'bg-blueprint', a: { theme: 'penn', background: { kind: 'preset', id: 'blueprint' }, opacity: 78, dim: 0 } },
  { file: 'dialog', a: { theme: 'plum' }, dialog: true },
  { file: 'dialog-bg', a: { theme: 'dracula', background: { kind: 'preset', id: 'aurora' }, opacity: 70, dim: 10, blur: 6 }, dialog: 'bg' },
  { file: 'login', a: { theme: 'spacebar', background: { kind: 'preset', id: 'nebula' } }, login: true },
];
(async () => {
  const only = process.argv[2];
  const browser = await chromium.launch();
  for (const s of shots) {
    if (only && !s.file.includes(only)) continue;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('ERR', s.file, e.message));
    await setup(page, { ...base, ...s.a });
    if (s.login) {
      await page.addInitScript(() => localStorage.removeItem('sb.token'));
      await page.goto(`${ORIGIN}/app/login`);
      await page.waitForTimeout(600);
    } else {
      await page.goto(`${ORIGIN}/app/channels/${G}/912`);
      await page.getByText('Anyone want to pair').waitFor({ timeout: 8000 });
      await page.waitForTimeout(500);
      if (s.dialog) {
        await page.getByRole('button', { name: 'User Settings' }).click();
        await page.getByRole('button', { name: 'Appearance' }).click();
        await page.waitForTimeout(400);
        if (s.dialog === 'bg') { await page.getByText('Panel opacity').scrollIntoViewIfNeeded(); await page.waitForTimeout(200); }
      }
    }
    await page.screenshot({ path: `/tmp/shots/out/${s.file}.png` });
    await ctx.close();
  }
  await browser.close();
})();
