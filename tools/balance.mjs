// Bots play the whole level. Usage: node tools/balance.mjs [runs]
import { Sim } from '../src/sim/sim.js';
import { TOWERS, WAVES, TICK, canUpgrade, towerCost } from '../src/sim/data.js';
import { PATH, canBuild, BOUNDS, pathPos } from '../src/sim/map.js';

// Good building spots, scored by how much road is within reach.
const spots = {};
for (const [k, T] of Object.entries(TOWERS)) {
  const r = T.base.range, out = [];
  for (let x = -BOUNDS.x + 1; x < BOUNDS.x; x += 0.9) for (let z = -BOUNDS.z + 1; z < BOUNDS.z; z += 0.9) {
    if (!canBuild(x, z, [])) continue;
    let n = 0; for (const p of PATH) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r * r) n++;
    out.push([x, z, n]);
  }
  spots[k] = out.sort((a, b) => b[2] - a[2]);
}

// A plan lists what to buy. 'arrow' builds one; 'arrow:0' upgrades the first one that can take path 0.
export const PLANS = {
  mixed: ['arrow', 'arrow', 'pyre', 'arrow:1', 'cauldron', 'pyre:0', 'golem', 'arrow:1', 'storm', 'pyre:0', 'cauldron:1', 'golem:1', 'storm:0', 'golem:1', 'arrow:1', 'storm:0', 'cauldron:1', 'golem:1', 'storm:0', 'pyre:0', 'tide', 'tide:1', 'tide:1'],
  tidestorm: ['arrow', 'tide', 'arrow', 'storm', 'storm:0', 'golem', 'tide:1', 'arrow:1', 'storm:0', 'storm', 'arrow:1', 'tide:1', 'golem:1', 'storm:1', 'golem:1', 'storm:0', 'tide:1', 'storm:1', 'golem:1', 'storm:1', 'arrow:1'],
  firetar: ['arrow', 'pyre', 'cauldron', 'cauldron:0', 'arrow', 'pyre:0', 'arrow:0', 'golem', 'pyre:0', 'cauldron:0', 'arrow:0', 'golem:0', 'pyre', 'golem:1', 'pyre:1', 'pyre:1', 'pyre:0', 'cauldron:0', 'golem:1', 'arrow:0', 'golem:1'],
  shatter: ['arrow', 'arrow', 'golem', 'tide', 'tide:0', 'golem:0', 'tide:0', 'golem:0', 'storm', 'golem', 'arrow:1', 'storm:0', 'golem:0', 'arrow:1', 'storm:0', 'golem:0', 'tide:0', 'golem:0', 'golem:0', 'storm:0'],
  newbie: 'random',
};
for (const k of Object.keys(TOWERS)) PLANS['only-' + k] = [k, k, `${k}:0`, `${k}:0`, k, `${k}:1`, `${k}:1`, `${k}:0`, `${k}:1`, k, `${k}:0`, `${k}:0`, `${k}:0`];

function makeBot(sim, pi, planName, rng) {
  let step = 0, next = null;
  const plan = PLANS[planName], kinds = Object.keys(TOWERS);
  const place = (k) => {
    const list = spots[k].filter((q) => canBuild(q[0], q[1], sim.s.towers));
    if (!list.length) return false;
    const q = plan === 'random' ? list[Math.floor(rng() * list.length * 0.6)] : list[Math.floor(rng() * Math.min(14, list.length))];
    return sim.cmd(pi, { c: 'build', k, x: q[0], z: q[1] });
  };
  const buy = () => {
    const p = sim.s.players[pi];
    for (let guard = 0; guard < 30; guard++) {
      if (!next) next = plan === 'random' ? (rng() < 0.5 || step < 2 ? kinds[Math.floor(rng() * 6)] : kinds[Math.floor(rng() * 6)] + ':' + Math.floor(rng() * 2)) : plan[step % plan.length];
      const [k, path] = next.split(':');
      if (path === undefined) {
        if (sim.s.towers.length > 45) { step++; next = null; continue; }
        if (p.gold < towerCost(k, sim.s.towers.filter((t) => t.owner === pi && t.k === k).length)) return;
        place(k); step++; next = null;
      } else {
        const t = sim.s.towers.filter((o) => o.owner === pi && o.k === k && canUpgrade(o, +path)).sort((a, b) => b.up[path] - a.up[path])[0];
        if (!t) { step++; next = null; continue; }
        if (p.gold < TOWERS[k].paths[path].tiers[t.up[path]].cost) return;
        sim.cmd(pi, { c: 'up', id: t.id, p: +path }); step++; next = null;
      }
    }
  };
  let think = 0;
  return (dt, skill) => {
    think -= dt; if (think > 0) return; think = 0.5; buy();
    const es = sim.s.enemies; if (!es.length || !skill) return;
    const p = sim.s.players[pi];
    const lead = es.reduce((a, b) => (b.d > a.d ? b : a));
    const q = pathPos(lead.d + 2); sim.cmd(pi, { c: 'move', x: q.x, z: q.z + 2 });
    if (Math.hypot(lead.x - p.x, lead.z - p.z) < 9 && rng() < skill) {
      const crowd = es.filter((o) => Math.hypot(o.x - lead.x, o.z - lead.z) < 3).length;
      if (p.cd[1] <= 0) sim.cmd(pi, { c: 'cast', s: 1, x: lead.x, z: lead.z });
      else if (p.cd[0] <= 0) sim.cmd(pi, { c: 'cast', s: 0, x: lead.x, z: lead.z });
      if (crowd > 4 || lead.max > 500) sim.cmd(pi, { c: 'cast', s: 2, x: lead.x, z: lead.z });
    }
  };
}

export function play({ plans, heroes = ['witch', 'storm'], difficulty = 'classic', seed = 1, skill = 0.6, trace }) {
  let a = seed * 7919; const rng = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 5; i++) rng();
  const sim = new Sim({ players: plans.map((_, i) => ({ name: 'Bot' + i, hero: heroes[i] })), difficulty, seed });
  const bots = plans.map((n, i) => makeBot(sim, i, n, rng));
  let wait = 2, guard = 0;
  while (sim.s.phase !== 'won' && sim.s.phase !== 'lost' && guard++ < 200000) {
    bots.forEach((b) => b(TICK, skill));
    if (sim.s.phase === 'build' && (wait -= TICK) <= 0) { wait = 2; if (trace) trace(sim); plans.forEach((_, i) => sim.cmd(i, { c: 'ready' })); }
    sim.step(); sim.drain();
  }
  return { won: sim.s.phase === 'won', wave: sim.s.wave, lives: sim.s.lives, time: sim.s.time, sim };
}

if (process.argv[1]?.endsWith('balance.mjs')) {
  const runs = +process.argv[2] || 6, rows = [];
  const line = (label, o) => {
    const rs = Array.from({ length: runs }, (_, i) => play({ ...o, seed: i + 1 }));
    const avg = (f) => rs.reduce((x, r) => x + f(r), 0) / runs;
    rows.push({ battle: label, 'win %': Math.round(avg((r) => (r.won ? 100 : 0))), 'avg wave': +avg((r) => r.wave).toFixed(1), 'lives left': Math.round(avg((r) => r.lives)), min: +(avg((r) => r.time) / 60).toFixed(1),
      'leaks by wave (avg)': Array.from({ length: 20 }, (_, w) => Math.round(avg((r) => (r.sim.s.leakBy || {})[w + 1] || 0))).join(' ') });
  };
  const good = ['mixed', 'tidestorm', 'firetar', 'shatter'];
  for (const d of ['story', 'classic', 'heroic']) {
    for (const n of [...good, 'newbie']) line(`${d} solo ${n}`, { plans: [n], difficulty: d });
    line(`${d} coop mixed+tidestorm`, { plans: ['mixed', 'tidestorm'], difficulty: d });
    line(`${d} coop firetar+shatter`, { plans: ['firetar', 'shatter'], heroes: ['witch', 'frost'], difficulty: d });
    line(`${d} coop newbie+newbie`, { plans: ['newbie', 'newbie'], difficulty: d });
  }
  for (const k of Object.keys(TOWERS)) line(`classic solo only-${k}`, { plans: ['only-' + k] });
  for (const h of ['witch', 'storm', 'frost', 'knight']) line(`classic solo mixed, ${h}`, { plans: ['mixed'], heroes: [h] });
  line('classic solo mixed, hero idle', { plans: ['mixed'], skill: 0 });
  console.table(rows);
}
