// Bots play the whole level. Usage: npm run balance -- [runs] [only battles whose name matches this pattern]
import { Sim } from '../src/sim/sim.js';
import { TOWERS, WAVES, TICK, canUpgrade, towerCost, upgradeCost } from '../src/sim/data.js';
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

function makeBot(sim, pi, planName, rng, { risk, noOath } = {}) {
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
        if (p.gold < towerCost(k, sim.s.towers.filter((t) => t.owner === pi && t.k === k).length, sim.s.difficulty)) return;
        place(k); step++; next = null;
      } else {
        const t = sim.s.towers.filter((o) => o.owner === pi && o.k === k && canUpgrade(o, +path)).sort((a, b) => b.up[path] - a.up[path])[0];
        if (!t) { step++; next = null; continue; }
        if (p.gold < upgradeCost(k, +path, t.up[path], sim.s.difficulty)) return;
        sim.cmd(pi, { c: 'up', id: t.id, p: +path }); step++; next = null;
      }
    }
  };
  let think = 0;
  return (dt, skill) => {
    think -= dt; if (think > 0) return; think = 0.5; buy();
    const me = sim.s.players[pi];
    if (me.offer) sim.cmd(pi, { c: 'perk', k: me.offer[Math.floor(rng() * me.offer.length)] });
    if (sim.s.omen) sim.cmd(pi, { c: 'omen', i: pi && sim.s.omen.votes[0] >= 0 ? sim.s.omen.votes[0] : risk === undefined ? (rng() < 0.5 ? 0 : 1) : risk });
    const es = sim.s.enemies; if (!es.length || !skill) return;
    const p = sim.s.players[pi];
    if (sim.s.oath >= 100 && !noOath) { const c = es.map((e) => [e, es.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) < 4.5).reduce((n, o) => n + Math.min(3, o.max / 150), 0)]).sort((a, b) => b[1] - a[1])[0]; if (c[1] > 4) sim.cmd(pi, { c: 'oath', x: c[0].x, z: c[0].z }); }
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

export function play({ plans, heroes = ['witch', 'storm'], difficulty = 'classic', seed = 1, skill = 0.6, trace, risk, noOath }) {
  let a = seed * 7919; const rng = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 5; i++) rng();
  const sim = new Sim({ players: plans.map((_, i) => ({ name: 'Bot' + i, hero: heroes[i] })), difficulty, seed });
  const bots = plans.map((n, i) => makeBot(sim, i, n, rng, { risk, noOath }));
  let wait = 2, guard = 0;
  while (sim.s.phase !== 'won' && sim.s.phase !== 'lost' && guard++ < 200000) {
    bots.forEach((b) => b(TICK, skill));
    if (sim.s.phase === 'build' && (wait -= TICK) <= 0) { wait = 2; if (trace) trace(sim); plans.forEach((_, i) => sim.cmd(i, { c: 'ready' })); }
    sim.step(); sim.drain();
  }
  return { won: sim.s.phase === 'won', wave: sim.s.wave, lives: sim.s.lives, time: sim.s.time, sim };
}

// ------------------------------------------------------------------ report
if (process.argv[1]?.endsWith('balance.mjs')) {
  const runs = +process.argv[2] || 12, rows = [], good = ['mixed', 'tidestorm', 'firetar', 'shatter'];
  const battles = (o) => Array.from({ length: runs }, (_, i) => play({ ...o, heroes: o.heroes === 'all' ? PAIRS[i % 6] : o.heroes, seed: i + 1 }));
  const PAIRS = [['witch', 'storm'], ['storm', 'frost'], ['frost', 'knight'], ['witch', 'knight'], ['storm', 'knight'], ['witch', 'frost']]; // build lines take turns, so a weak pair does not look like a weak build
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const only = process.argv[3] && new RegExp(process.argv[3]), line = (battle, make) => { if (only && !only.test(battle)) return; const rs = make(); rows.push({ battle, 'win %': Math.round(mean(rs.map((r) => r.won * 100))), 'lives left %': Math.round(mean(rs.map((r) => (100 * r.lives) / r.sim.s.maxLives))), 'oaths': +mean(rs.map((r) => r.sim.s.oaths)).toFixed(1), 'lives lost by wave': Array.from({ length: 20 }, (_, w) => Math.round(mean(rs.map((r) => (r.sim.s.leakBy || {})[w + 1] || 0)))).join(' ') }); };
  for (const d of ['story', 'classic', 'heroic']) {
    for (const n of [...good, 'newbie']) line(`${d} solo ${n}`, () => battles({ plans: [n], difficulty: d }));
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) line(`${d} duo ${good[i]} + ${good[j]}`, () => battles({ plans: [good[i], good[j]], heroes: 'all', difficulty: d }));
  }
  for (const k of Object.keys(TOWERS)) line(`classic solo only ${k}`, () => battles({ plans: ['only-' + k] }));
  for (const h of ['witch', 'storm', 'frost', 'knight']) line(`classic solo all builds, ${h}`, () => good.flatMap((n) => battles({ plans: [n], heroes: [h] })));
  for (const [n, o] of [['easy twists', { risk: 0 }], ['hard twists', { risk: 1 }], ['no joint spell', { noOath: 1 }]]) line(`classic duo, ${n}`, () => [['mixed', 'tidestorm'], ['firetar', 'shatter']].flatMap((plans) => battles({ plans, ...o })));
  const hs = ['witch', 'storm', 'frost', 'knight']; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) line(`heroic duo ${hs[i]} + ${hs[j]}`, () => [['mixed', 'tidestorm'], ['firetar', 'shatter']].flatMap((plans) => battles({ plans, heroes: [hs[i], hs[j]], difficulty: 'heroic' })));
  line('classic solo mixed, hero idle', () => battles({ plans: ['mixed'], skill: 0 }));
  console.table(rows);
  if (only) process.exit();
  // What a tower gives back for its price, over many random builds.
  const val = {}; for (let i = 1; i <= runs * 4; i++) for (const t of play({ plans: ['newbie'], seed: 500 + i }).sim.s.towers) { const v = (val[t.k] ||= [0, 0]); v[0] += t.dmg; v[1] += t.spent; }
  console.table(Object.fromEntries(Object.entries(val).map(([k, v]) => [k, { 'damage per gold (random builds)': +(v[0] / v[1]).toFixed(1) }])));
}
