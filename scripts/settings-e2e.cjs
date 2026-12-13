/*
 * End-to-end check of User Settings against a real Spacebar server.
 *
 *   # server on :3001 with registration rate limits off, client on :5173
 *   npx vite --port 5173 &
 *   node scripts/settings-e2e.cjs
 *
 * Env: API (default http://localhost:3001/api/v9), APP (default http://localhost:5173/app),
 * SHOTS (screenshot folder, default /tmp/settings-shots). Registers throwaway users each run.
 * Needs Playwright (`npm i -D playwright` or a global install on NODE_PATH).
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const zlib = require('zlib');
const A = process.env.API || 'http://localhost:3001/api/v9';
const APP = process.env.APP || 'http://localhost:5173/app';
const SHOTS = process.env.SHOTS || '/tmp/settings-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);

/** A gradient PNG, so the test needs no fixture files. */
function png(w, h, f) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(f(x / w, y / h), y * (w * 3 + 1) + 1 + x * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const AVATAR = { name: 'avatar.png', mimeType: 'image/png', buffer: png(256, 256, (x, y) => { const d = Math.hypot(x - 0.5, y - 0.4); return d < 0.2 ? [255, 214, 170] : [30 + 200 * x, 80, 220 - 150 * y]; }) };
const BANNER = { name: 'banner.png', mimeType: 'image/png', buffer: png(600, 240, (x, y) => [20 + 40 * y, 30 + 100 * x, 90 + 120 * (1 - y)]) };
const out = (n) => `${SHOTS}/${n}.png`;
const api = async (path, token, init = {}) => {
  const r = await fetch(A + path, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) }, body: init.json ? JSON.stringify(init.json) : undefined });
  const t = await r.text();
  return { status: r.status, body: t ? JSON.parse(t) : null };
};
const register = async (u) => (await api('/auth/register', null, { method: 'POST', json: { username: u, email: `${u}@example.com`, password: 'pw123456', consent: true, date_of_birth: '2000-01-01' } })).body.token;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  // Ada owns a server with Grace in it, and each has said something.
  const ada = `ada_${run}`;
  let token = await register(ada);
  const grace = await register(`grace_${run}`);
  const G = (await api('/guilds', token, { method: 'POST', json: { name: 'CIS 2500' } })).body.id;
  const C = (await api(`/guilds/${G}/channels`, token)).body.find((c) => c.type === 0).id;
  const code = (await api(`/channels/${C}/invites`, token, { method: 'POST', json: {} })).body.code;
  await api(`/invites/${code}`, grace, { method: 'POST', json: {} });
  await api('/users/@me/profile', grace, { method: 'PATCH', json: { bio: 'COBOL enthusiast. Ask me about compilers.', pronouns: 'she/her', accent_color: 0x40c6e8 } });
  await api(`/channels/${C}/messages`, token, { method: 'POST', json: { content: 'Morning all! Has anyone started on **HW3** yet?' } });
  await api(`/channels/${C}/messages`, grace, { method: 'POST', json: { content: 'Started last night. The trick is handling op 10 Hello before you identify.' } });

  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.addInitScript((t) => { if (!localStorage.getItem('sb.token')) localStorage.setItem('sb.token', t); }, token);
  await page.goto(`${APP}/channels/${G}/${C}`);
  await page.getByText('Has anyone started').waitFor();

  // My Account
  await page.getByRole('button', { name: 'User Settings' }).click();
  await page.getByRole('heading', { name: 'My Account' }).waitFor();
  await page.getByText(`${ada}@example.com`).count().then((n) => ok(n === 0, 'email masked by default'));
  await page.getByRole('button', { name: 'Reveal' }).click();
  ok(await page.getByText(`${ada}@example.com`).isVisible(), 'email reveals');
  await page.getByRole('button', { name: 'Hide' }).click();

  // Profiles
  await page.getByRole('button', { name: 'Profiles' }).click();
  ok(await page.getByPlaceholder(ada).isDisabled(), 'display name disabled (server has no global_name)');
  await page.getByPlaceholder('Add your pronouns').fill('she/her');
  await page.getByLabel('Upload avatar').setInputFiles(AVATAR);
  await page.getByLabel('Upload banner').setInputFiles(BANNER);
  await page.getByLabel('About me').fill('Writing the first program since 1843. Ask me about **analytical engines**.');
  await page.getByLabel('Banner color').fill('#e0729b');
  await page.getByText('Careful — you have unsaved changes!').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('profile-unsaved') });
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByText('Profile saved.').waitFor();
  const me1 = (await api('/users/@me', token)).body;
  ok(me1.avatar && me1.banner && me1.pronouns === 'she/her' && me1.bio.includes('analytical') && me1.accent_color === 0xe0729b, 'profile saved on server: ' + JSON.stringify({ a: me1.avatar, b: me1.banner, p: me1.pronouns, c: me1.accent_color }));
  ok(await page.getByText('Careful').count() === 0, 'unsaved bar gone after save');
  await page.waitForTimeout(500);
  await page.screenshot({ path: out('profile-saved') });

  // Remove banner, revert
  await page.getByRole('button', { name: 'Remove Banner' }).click();
  await page.getByRole('button', { name: 'Reset' }).click();
  ok(await page.getByText('Careful').count() === 0, 'reset clears unsaved changes');

  // Username change: wrong password first
  await page.getByRole('button', { name: 'My Account' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: out('account') });
  await page.getByRole('button', { name: 'Edit', exact: true }).nth(1).click();
  await page.getByRole('dialog', { name: 'Change your username' }).waitFor();
  await page.getByRole('textbox', { name: 'Username' }).fill(`${ada}_l`);
  await page.getByLabel(/Current password/).fill('wrong');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText('Invalid Password').waitFor();
  await page.screenshot({ path: out('username-error') });
  await page.getByLabel(/Current password/).fill('pw123456');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText('Username updated.').waitFor();
  ok((await api('/users/@me', token)).body.username === `${ada}_l`, 'username changed on server');

  // Email
  await page.getByRole('button', { name: 'Edit', exact: true }).nth(2).click();
  await page.getByRole('textbox', { name: 'Email' }).fill(`${ada}@penn.example`);
  await page.getByLabel(/Current password/).fill('pw123456');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText('Email updated.').waitFor();
  ok((await api('/users/@me', token)).body.email === `${ada}@penn.example`, 'email changed on server');

  // Password
  await page.getByRole('button', { name: 'Change Password' }).click();
  await page.getByLabel(/Current password/).fill('pw123456');
  await page.getByLabel(/^New password/).fill('newpass789');
  await page.getByLabel(/Confirm new password/).fill('nomatch789');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText("Passwords don't match.").waitFor();
  await page.getByLabel(/Confirm new password/).fill('newpass789');
  await page.screenshot({ path: out('password-dialog') });
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText('Password changed.').waitFor();
  const newTok = await page.evaluate(() => localStorage.getItem('sb.token'));
  ok(newTok !== token, 'client stored the fresh token');
  ok((await api('/auth/login', null, { method: 'POST', json: { login: `${ada}@penn.example`, password: 'newpass789' } })).body.token, 'login with new password works');
  token = newTok;

  // Delete blocked for a server owner
  await page.getByRole('button', { name: 'Delete Account' }).click();
  await page.getByLabel(/Current password/).fill('newpass789');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete Account' }).click();
  await page.getByText('User owns guilds and cannot be deleted').waitFor();
  ok(true, 'owner deletion refused with server message');
  await page.screenshot({ path: out('delete-owner') });
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Appearance
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.getByText('Saved in this browser only').waitFor();
  await page.screenshot({ path: out('appearance') });

  // Close and check chat picked up the new avatar and name
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const imgs = await page.locator(`img[src*="/avatars/"]`).count();
  ok(imgs > 0, `new avatar shown in app (${imgs} imgs)`);
  ok(await page.getByText(`${ada}_l`).count() > 0, 'new username shown in app');
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByRole('button', { name: 'Edit profile' }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: out('own-popover') });
  await page.keyboard.press('Escape');

  // Reload: still signed in with the new token
  await page.reload();
  await page.getByText('Has anyone started').waitFor();
  ok(true, 'reload stays signed in after password change');
  // Someone else's popover fetches their profile
  await page.locator('main, [data-surface]').getByText(`grace_${run}`, { exact: true }).first().click();
  await page.getByText('COBOL enthusiast').waitFor();
  ok(true, "other user's bio/pronouns fetched for popover");
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('other-popover') });
  await page.keyboard.press('Escape');

  // Mobile
  const m = await browser.newContext({ ...devices['iPhone 13'] });
  const mp = await m.newPage();
  await mp.addInitScript((t) => localStorage.setItem('sb.token', t), token);
  await mp.goto(`${APP}/channels/${G}/${C}`);
  await mp.getByText('Has anyone started').waitFor();
  await mp.getByRole('button', { name: /navigation|menu/i }).first().click().catch(() => {});
  await mp.getByRole('button', { name: 'User Settings' }).click();
  await mp.getByRole('heading', { name: 'My Account' }).waitFor();
  await mp.waitForTimeout(300);
  await mp.screenshot({ path: out('mobile-account') });
  await mp.getByRole('button', { name: 'Back to settings' }).click();
  await mp.waitForTimeout(300);
  await mp.screenshot({ path: out('mobile-list') });
  await mp.getByRole('button', { name: 'Profiles' }).click();
  await mp.waitForTimeout(300);
  await mp.screenshot({ path: out('mobile-profile') });
  await m.close();

  // Disable and delete on throwaway accounts
  for (const kind of ['disable', 'delete']) {
    const t = await register(`temp_${kind}_${run}`);
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await c.newPage();
    await p.addInitScript((t) => localStorage.setItem('sb.token', t), t);
    await p.goto(`${APP}/channels/@me`);
    await p.getByRole('button', { name: 'User Settings' }).click();
    const label = kind === 'disable' ? 'Disable Account' : 'Delete Account';
    await p.getByRole('button', { name: label }).click();
    await p.getByLabel(/Current password/).fill('nope');
    await p.getByRole('dialog').getByRole('button', { name: label }).click();
    await p.getByText('Password does not match.').waitFor();
    ok(true, `${kind}: wrong password shows error`);
    if (kind === 'disable') await p.screenshot({ path: out('disable-dialog') });
    await p.getByLabel(/Current password/).fill('pw123456');
    await p.getByRole('dialog').getByRole('button', { name: label }).click();
    await p.waitForURL(/\/login/);
    const login = await api('/auth/login', null, { method: 'POST', json: { login: `temp_${kind}_${run}@example.com`, password: 'pw123456' } });
    ok(!login.body.token, `${kind}: signed out, login now refused (${login.status} ${login.body.message})`);
    await c.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
