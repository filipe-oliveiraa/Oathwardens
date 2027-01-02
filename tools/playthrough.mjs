// Plays a battle in the real page with real clicks and keys, and takes pictures along the way.
import { mkdir } from 'node:fs/promises';
import { launch } from './browser.mjs';
import { canBuild, pathPos } from '../src/sim/map.js';
import { TOWERS, TOWER_KEYS, canUpgrade, towerCost } from '../src/sim/data.js';
await mkdir('shots', { recursive: true });
const q = process.env.Q || 'low', stop = +process.env.WAVES || 20, hero = process.env.HERO || 'witch';
const br = await launch(), p = await br.newPage({ viewport: { width: 1440, height: 810 } }), errors = [];
p.on('pageerror', (e) => errors.push(e.stack)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto(`file://${process.cwd()}/dist/index.html?q=${q}`); await p.click('#solo'); await p.click('#hero-' + hero); await p.click('#diff-' + (process.env.DIFF || 'story')); await p.click('#go'); await p.waitForFunction(() => window.__oath.snap);
const snap = () => p.evaluate(() => window.__oath.snap), to = (x, z) => p.evaluate(([x, z]) => window.__oath.world.project(x, 0, z), [x, z]);
const click = async (x, z, o) => { const c = await to(x, z); await p.mouse.move(...c); await p.mouse.click(...c, o); };
const plan = [['arrow', -7.5, 1], ['arrow', -13, 1.5], ['pyre', -8, -1.4], ['cauldron', -2.3, -4.2], ['arrow', 1], ['golem', 2.5, 4.6], ['pyre', 0], ['storm', 7.6, 1.5], ['cauldron', 1], ['golem', 1], ['pyre', 0], ['storm', 0], ['arrow', 1], ['golem', 1], ['tide', 7.5, 5], ['storm', 0], ['cauldron', 1], ['golem', 1], ['storm', 0], ['pyre', 0], ['tide', 1], ['cauldron', 1], ['tide', 1], ['arrow', 1]];
let i = 0, shot = new Set(), fast = 0; const t0 = Date.now();
while (Date.now() - t0 < (+process.env.LIMIT || 540) * 1000) {
  const s = await snap(); if (s.ph === 'won' || s.ph === 'lost' || (s.w >= stop && s.ph === 'build')) break;
  if (i < plan.length) { const [k, a, b] = plan[i], g = s.p[0].g;
    if (b !== undefined) { if (g >= towerCost(k, s.t.filter((t) => TOWER_KEYS[t[1]] === k).length)) { if (!canBuild(a, b, s.t.map((t) => ({ x: t[3], z: t[4] })))) throw new Error('bad spot ' + plan[i]); await p.keyboard.press(String(TOWER_KEYS.indexOf(k) + 1)); await click(a, b); i++; } }
    else { const t = s.t.find((t) => TOWER_KEYS[t[1]] === k && canUpgrade({ up: [t[5], t[6]] }, a)); if (!t) i++; else if (g >= TOWERS[k].paths[a].tiers[t[5 + a]].cost) { await click(t[3], t[4]); await p.waitForTimeout(120); await p.keyboard.press(a ? 'x' : 'z'); await p.waitForTimeout(120); const u = (await snap()).t.find((o) => o[0] === t[0]); if (u[5 + a] > t[5 + a]) i++; if (s.w === 9 && !shot.has('panel')) { shot.add('panel'); await p.screenshot({ path: 'shots/panel.png' }); } await p.keyboard.press('Escape'); } } }
  if (s.ph === 'build' && (s.p[0].of || s.om)) { await p.click('#choice button'); await p.waitForTimeout(200); continue; }
  if (s.ph === 'wave' && s.oa >= 100 && s.e.length > 4) { const e = pathPos(s.e[0][2], {}); await p.mouse.move(...(await to(e.x, e.z))); await p.keyboard.press('r'); }
  if (s.ph === 'build') { await p.keyboard.press('Space'); await p.waitForTimeout(200); continue; }
  while (fast < (+process.env.SPEED || 2)) { await p.click('#speed'); fast++; }
  const lead = s.e.reduce((m, e) => (!m || e[2] > m[2] ? e : m), null);
  if (lead) { const c = pathPos(lead[2] + 1.5); const n = [1, 0, 2].find((n) => s.p[0].c[n] <= 0 && (n < 2 || (s.lv >= 3 && s.e.length > 7)) && lead[2] > 3); await click(c.x, Math.min(10, c.z + 2.5), { button: 'right' }); if (n !== undefined) { await p.keyboard.press('qwe'[n]); await click(c.x, c.z); } }
  if ([3, 8, 10, 12, 17, 20].includes(s.w) && s.e.length > 5 && lead[2] > 30 && !shot.has(s.w)) { shot.add(s.w); await p.waitForTimeout(700); await p.screenshot({ path: `shots/wave${s.w}.png` }); }
  await p.waitForTimeout(150);
}
const s = await snap(); console.log(JSON.stringify({ result: s.ph, wave: s.w, lives: s.l, towers: s.t.length, stats: s.p[0].s, seconds: Math.round((Date.now() - t0) / 1000) })); await p.waitForTimeout(3500); await p.screenshot({ path: 'shots/end.png' });
console.log(errors.slice(0, 5).join('\n') || 'no browser errors'); await br.close();
