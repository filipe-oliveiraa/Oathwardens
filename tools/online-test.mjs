// Two real browsers, one room code, a local matchmaking server. Usage: CHROME=/path/to/chrome npm run test:online
import { PeerServer } from 'peer';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

await mkdir('shots', { recursive: true });
const server = PeerServer({ port: 9017, path: '/', host: '127.0.0.1' });
const url = `file://${process.cwd()}/dist/index.html?peer=127.0.0.1:9017&q=${process.env.Q || 'low'}`, errors = [];
const A = await launch(), B = await launch();
const size = { viewport: { width: 1280, height: 720 } }, hostProfile = await A.newContext(size);
const open = async (br, who) => { const p = await br.newPage(br === hostProfile ? undefined : size); p.setDefaultTimeout(60000); for (const k of ['pageerror', 'console']) p.on(k, (e) => { if (k === 'pageerror') errors.push(who + ' ' + e.stack); else if (e.type() === 'error') errors.push(who + ' ' + e.text()); }); await p.goto(url); return p; };
const a = await open(hostProfile, 'host'), b = await open(B, 'guest');
const snap = (p) => p.evaluate(() => window.__oath.snap), until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 90000, polling: 200 });
const at = (p, x, z) => p.evaluate(([x, z]) => window.__oath.world.project(x, 0, z), [x, z]);
const click = async (p, x, z, o) => { const [sx, sy] = await at(p, x, z); await p.mouse.move(sx, sy); await p.mouse.click(sx, sy, o); };
const step = (t) => console.log('ok  ' + t);
try {
  await a.fill('#name', 'Filipe'); await a.click('#host'); await until(a, () => /^[A-Z0-9]{5}$/.test(document.getElementById('code').textContent));
  const code = await a.textContent('#code');
  await b.fill('#name', '<b>Ally</b>'); await b.click('#joinBtn'); await b.fill('#joinCode', 'ZZZZZ'); await b.click('#joinGo'); await until(b, () => /No room/.test(document.getElementById('joinNote').textContent)); step('wrong code explains itself');
  await b.fill('#joinCode', code.toLowerCase()); await b.click('#joinGo'); await b.waitForSelector('#lobby:not([hidden])'); step('joined with the code');
  assert.equal(await b.locator('#seats b b').count(), 0); step('a name with HTML stays text');
  await b.click('#hero-frost'); await until(a, () => !!document.querySelector('#hero-frost:disabled')); await a.screenshot({ path: 'shots/room.png' });
  await b.click('#go'); await until(a, () => !document.getElementById('go').disabled); await a.click('#go'); await until(b, () => !!window.__oath.snap); step('battle started on both screens');

  await a.keyboard.press('1'); await click(a, -7.5, 1); await b.keyboard.press('1'); await click(b, -13, 1.5);
  await until(a, () => window.__oath.snap.t.length === 2); await until(b, () => window.__oath.snap.t.length === 2);
  let s = await snap(b); assert.deepEqual(s.t.map((t) => t[2]).sort(), [0, 1]); assert.equal(s.p[1].g, 220); step('each player built a tower with their own gold');
  await b.keyboard.press('g'); await until(a, () => window.__oath.snap.p[0].g === 270); step('gold gift arrived');
  const id = s.t.find((t) => t[2] === 0)[0]; await b.evaluate((id) => window.__oath.session.send({ c: 'sell', id }), id); await b.waitForTimeout(600); assert.equal((await snap(a)).t.length, 2); step("the guest cannot sell the host's tower");
  await a.keyboard.press('Space'); await a.waitForTimeout(700); assert.equal((await snap(a)).ph, 'build'); await b.keyboard.press('Space'); await until(b, () => window.__oath.snap.ph === 'wave'); step('the wave waits for both players');
  await click(b, 4, 0, { button: 'right' }); const x0 = (await snap(a)).p[1].x; await until(a, (x0) => Math.abs(window.__oath.snap.p[1].x - x0) > 2, x0); step('guest hero moves on the host screen');
  await b.keyboard.press('h'); await a.waitForSelector('.bubble.love', { state: 'attached' }); step('heart emote arrived');
  await until(a, () => window.__oath.snap.e.length > 2); const ids = [(await snap(a)).e.length, (await snap(b)).e.length]; assert.ok(Math.abs(ids[0] - ids[1]) <= 2); step('both see the same horde');
  await b.keyboard.press('Escape'); await until(a, () => !document.getElementById('pause').hidden); const d0 = (await snap(a)).e[0][2]; await a.waitForTimeout(800); assert.equal((await snap(a)).e[0][2], d0); await a.click('#resume'); await until(b, () => document.getElementById('pause').hidden); step('pause and resume are shared');

  const calm = (w) => a.evaluate((w) => { const s = window.__oath.session.sim.s; s.wave = w; s.spawns = []; s.enemies = []; s.players.forEach((p) => { p.offer = null; }); }, w);
  await calm(2); await b.waitForSelector('#choice .pick'); await a.waitForSelector('#choice .pick'); await a.screenshot({ path: 'shots/perk.png' }); await b.click('#choice .pick >> nth=1'); await until(a, () => window.__oath.snap.p[1].k.length === 1); await a.keyboard.press('Space'); await a.waitForTimeout(500); assert.equal((await snap(a)).p[0].r, 0); await a.click('#choice .pick >> nth=0'); await until(b, () => window.__oath.snap.p[0].k.length === 1 && document.getElementById('choice').hidden); step('both pick a perk before the next wave');
  await a.keyboard.press('Space'); await b.keyboard.press('Space'); await until(b, () => window.__oath.snap.ph === 'wave'); await calm(4); await a.waitForSelector('#omen0'); await a.click('#omen0'); await b.click('#omen1'); await until(a, () => document.querySelectorAll('#choice .votes i').length === 2); await a.screenshot({ path: 'shots/twist.png' }); await a.click('#omen1'); await until(b, () => !!window.__oath.snap.tw && document.getElementById('choice').hidden); step('a twist needs both votes');
  await a.keyboard.press('Space'); await b.keyboard.press('Space'); await until(b, () => window.__oath.snap.ph === 'wave' && window.__oath.snap.e.length > 1); await a.evaluate(() => { window.__oath.session.sim.s.oath = 100; }); await until(b, () => window.__oath.snap.oa === 100); const e0 = (await snap(b)).e[0]; await b.keyboard.press('r'); await until(a, () => window.__oath.snap.p[1].v === 1); await a.keyboard.press('r'); await until(b, () => window.__oath.snap.oa < 50 && window.__oath.snap.p[0].s[5] === 1); await a.waitForTimeout(500); await a.screenshot({ path: 'shots/pact.png' }); step('the joint spell needs both players');
  await b.close(); await until(a, () => !document.getElementById('status').hidden); step('host is told the ally dropped, battle holds');
  const c = await open(B, 'guest2'); await c.fill('#name', 'Ally'); await c.click('#joinBtn'); await c.fill('#joinCode', code); await c.click('#joinGo'); await until(c, () => !!window.__oath.snap); await until(a, () => document.getElementById('status').hidden); s = await snap(c); assert.equal(s.t.length, 2); assert.equal(s.p[1].h, 'frost'); assert.equal(s.p[1].k.length, 1); step('ally rejoined with everything intact');
  await a.screenshot({ path: 'shots/host.png' }); await c.screenshot({ path: 'shots/guest.png' });
  await a.evaluate(() => { window.__oath.session.sim.s.lives = 0; }); await until(c, () => !document.getElementById('end').hidden); await c.screenshot({ path: 'shots/lost.png' }); step('defeat shows on both screens');
  await c.click('#retry'); await until(a, () => window.__oath.snap.ph === 'build' && document.getElementById('end').hidden); assert.equal((await snap(a)).t.length, 2); step('the guest can ask to retry the wave, towers kept');
  await a.keyboard.press('Space'); await c.keyboard.press('Space'); await until(a, () => window.__oath.snap.ph === 'wave'); await a.evaluate(() => { window.__oath.session.sim.s.lives = 0; }); await until(c, () => !document.getElementById('end').hidden);
  await c.click('#again'); await until(a, () => !document.getElementById('lobby').hidden); await c.waitForSelector('#lobby:not([hidden])'); await c.click('#go'); await until(a, () => !document.getElementById('go').disabled); await a.click('#go'); await until(c, () => window.__oath.snap && window.__oath.snap.w === 0 && window.__oath.snap.t.length === 0); step('a new battle starts from the same room');
  await a.evaluate(() => { const S = window.__oath.session.sim; S.s.wave = 4; S.cmd(0, { c: 'build', k: 'arrow', x: -7.5, z: 1 }); }); await a.keyboard.press('Space'); await c.keyboard.press('Space'); await until(c, () => window.__oath.snap.ph === 'wave' && window.__oath.snap.w === 5); await a.waitForTimeout(400);
  await a.close(); await until(c, () => !document.getElementById('status').hidden); step('guest is told when the host leaves');
  const d = await open(hostProfile, 'host2'); await d.waitForSelector('#resumeBtn:not([hidden])'); assert.match(await d.textContent('#resumeBtn'), /wave 5 with Ally/); await d.click('#resumeBtn'); await until(d, () => /code [A-Z0-9]{5}/.test(document.getElementById('statusText').textContent));
  const code2 = (await d.textContent('#statusText')).match(/code ([A-Z0-9]{5})/)[1]; await c.click('#statusBtns button:last-child'); await c.click('#joinBtn'); await c.fill('#joinCode', code2); await c.click('#joinGo'); await until(c, () => window.__oath.snap?.w === 4 && window.__oath.snap.t.length === 1); await until(d, () => document.getElementById('status').hidden); step('after a crash, both continue the saved battle');
  const real = errors.filter((e) => !/peer-unavailable|Could not connect to peer|ERROR PeerJS/i.test(e)); assert.deepEqual(real, []); step('no browser errors');
} catch (e) { console.error(e); console.error(errors.join('\n')); await a.screenshot({ path: 'shots/fail-a.png' }).catch(() => {}); await b.screenshot({ path: 'shots/fail-b.png' }).catch(() => {}); process.exitCode = 1; }
await A.close(); await B.close(); process.exit();
