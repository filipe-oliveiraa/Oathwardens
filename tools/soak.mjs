// Endurance test: plays battles back to back in the real page and fails if anything keeps growing.
// Usage: CHROME=/path/to/chrome npm run test:soak -- 6
import { launch } from './browser.mjs';
import { canBuild } from '../src/sim/map.js';
const battles = +process.argv[2] || 6, br = await launch(), p = await br.newPage({ viewport: { width: 900, height: 560 } }), errors = [];
p.setDefaultTimeout(180000); p.on('pageerror', (e) => errors.push(e.stack)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto(`file://${process.cwd()}/dist/index.html?q=low`);
// Draw one frame in ten: enough to load everything, and fast without a graphics card.
await p.evaluate(() => { const w = window.__oath.world, draw = w.render.bind(w); let n = 0; w.render = () => { if (n++ % 10 === 0) draw(); }; });
const cdp = await p.context().newCDPSession(p), spots = [];
for (let x = -17; x < 18; x += 2.3) for (let z = -9.5; z < 10; z += 2.3) if (canBuild(x, z, [])) spots.push([x, z]);
const measure = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await p.evaluate(() => { const i = window.__oath.world.r.info.memory; return { geometries: i.geometries, textures: i.textures, nodes: document.querySelectorAll('*').length, scene: window.__oath.world.scene.children.length }; }); m.heapMB = +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1); return m; };
const rows = []; // without a graphics card, a battle takes about three minutes
for (let n = 0; n < battles; n++) {
  await p.click('#solo'); await p.click('#hero-' + ['witch', 'storm', 'frost', 'knight'][n % 4]); await p.click('#diff-story'); await p.click('#go'); await p.waitForFunction(() => window.__oath.snap?.w === 0);
  await p.evaluate((spots) => {
    const ses = window.__oath.session, sim = ses.sim, s = sim.s; ses.speed = 14; s.auto = true; const kinds = ['arrow', 'pyre', 'cauldron', 'golem', 'storm', 'tide'];
    window.__bot = setInterval(() => {
      const me = s.players[0], foe = s.enemies[0]; if (me.offer) ses.send({ c: 'perk', k: me.offer[0] }); if (s.omen) ses.send({ c: 'omen', i: s.wave % 2 }); if (s.phase === 'build') ses.send({ c: 'ready' }); if (s.oath >= 100 && foe) ses.send({ c: 'oath', x: foe.x, z: foe.z });
      if (Math.random() < 0.5) ses.send({ c: 'build', k: kinds[Math.floor(Math.random() * 6)], x: spots[Math.floor(Math.random() * spots.length)][0], z: spots[Math.floor(Math.random() * spots.length)][1] });
      for (const t of s.towers) if (Math.random() < 0.3) ses.send({ c: 'up', id: t.id, p: Math.random() < 0.6 ? 0 : 1 });
      if (s.towers.length > 12 && Math.random() < 0.05) ses.send({ c: 'sell', id: s.towers[0].id });
      const e = s.enemies[0]; if (e) { ses.send({ c: 'move', x: e.x, z: e.z + 2 }); for (const i of [0, 1, 2]) if (me.cd[i] <= 0) ses.send({ c: 'cast', s: i, x: e.x, z: e.z }); }
    }, 60);
  }, spots);
  await p.waitForFunction(() => ['won', 'lost'].includes(window.__oath.snap.ph), null, { timeout: 900000, polling: 1000 }); const end = await p.evaluate(() => { clearInterval(window.__bot); const s = window.__oath.snap; return `${s.ph} at wave ${s.w}`; });
  await p.waitForSelector('#end:not([hidden])'); await p.click('#endLeave'); await p.waitForTimeout(1500); rows.push({ result: end, ...(await measure()) });
}
// Lose the graphics card and get it back.
await p.evaluate(() => { const x = window.__oath.world.r.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 1500); });
await p.waitForSelector('#status:not([hidden])'); await p.waitForSelector('#status', { state: 'hidden' }); await p.click('#solo'); await p.click('#go'); await p.waitForFunction(() => window.__oath.snap?.w === 0 && !window.__oath.world.lost); await p.waitForTimeout(2500);
const alive = await p.evaluate(() => { const w = window.__oath.world; w.r.render(w.scene, w.cam); const g = w.r.getContext(), px = new Uint8Array(4); g.readPixels(450, 300, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return px[0] + px[1] + px[2]; });
if (!alive) errors.push('nothing is drawn after the graphics card came back'); else console.log('the picture returns after a graphics reset');
console.table(rows);
// The first battles fill caches. After that, nothing may grow.
const a = rows[Math.min(3, rows.length - 2)], z = rows.at(-1), bad = [];
if (z.geometries > a.geometries + 15) bad.push('geometries'); if (z.textures > a.textures + 3) bad.push('textures'); if (z.nodes > a.nodes + 40) bad.push('page elements'); if (z.heapMB > a.heapMB * 1.25 + 5) bad.push('memory');
console.log(errors.length ? errors.slice(0, 5).join('\n') : 'no browser errors'); console.log(bad.length ? 'GROWING: ' + bad.join(', ') : 'nothing grows');
await br.close(); process.exit(bad.length || errors.length ? 1 : 0);
