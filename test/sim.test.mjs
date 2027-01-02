import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { TICK, TOWERS, WAVES, ENEMIES, canUpgrade, towerStats, towerCost, upgradeCost, DIFFICULTY, MAP_HP, PERKS, PERK_WAVES, TWISTS, TWIST_WAVES, PACTS, HEROES, pactOf } from '../src/sim/data.js';
import { PATH_LEN, PATH, CELLS, canBuild, cellsNear, pathPos } from '../src/sim/map.js';
import { HostSession } from '../src/session.js';
import { play } from '../tools/balance.mjs';

const mk = (n = 2, o = {}) => new Sim({ players: [{ name: 'A', hero: 'witch' }, { name: 'B', hero: 'storm' }].slice(0, n), ...o });
const run = (s, t) => { for (let i = 0; i < t / TICK; i++) s.step(); };
const foe = (s, k = 'ogre', d = 20) => { s.s.wave = Math.max(1, s.s.wave); const e = s.spawn(k, d); return e; };
const at = (d) => pathPos(d, {});

test('a fast enemy keeps its travel time through corners', () => {
  const s = mk(1); const e = foe(s, 'husk', 0); const keep = ENEMIES.husk.speed; ENEMIES.husk.speed = keep * 10;
  let t = 0; while (s.s.enemies.length && t < 60) { s.enemies(TICK); t += TICK; } ENEMIES.husk.speed = keep;
  assert.ok(Math.abs(t - (PATH_LEN - 0.6) / (keep * 10)) <= TICK * 1.01, String(t)); assert.equal(e.hp, 0);
});
test('path samples are evenly spaced', () => { for (let i = 1; i < PATH.length; i++) assert.ok(Math.abs(Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]) - 0.25) < 0.02); });
test('a wounded enemy costs fewer lives when it leaks', () => {
  const leak = (hurt) => { const s = mk(1), e = foe(s, 'ogre', PATH_LEN - 1); e.hp *= hurt; e.pa *= hurt; e.ma *= hurt; while (s.s.enemies.length) s.enemies(TICK); return 150 - s.s.lives; };
  assert.equal(leak(1), ENEMIES.ogre.leak); assert.equal(leak(0.2), Math.ceil(ENEMIES.ogre.leak * 0.2)); assert.equal(leak(0.0001), 1);
});
test('difficulty changes lives, prices and speed, not health', () => {
  const far = {}; for (const d in DIFFICULTY) { const s = mk(1, { difficulty: d }), e = foe(s, 'husk', 5); assert.ok(Math.abs(e.max - ENEMIES.husk.hp * MAP_HP) < 1e-9); s.enemies(1); far[d] = e.d; }
  assert.ok(far.story < far.classic && far.classic < far.heroic); assert.ok(towerCost('arrow', 0, 'story') < towerCost('arrow', 0) && upgradeCost('arrow', 0, 2, 'heroic') > upgradeCost('arrow', 0, 2));
});
test('"first" targets progress, not distance', () => {
  const s = mk(1); s.cmd(0, { c: 'build', k: 'arrow', x: -8, z: -1.4 }); const t = s.s.towers[0];
  const near = foe(s, 'husk', 14), far = foe(s, 'husk', 17); assert.equal(s.target(t), far); t.mode = 1; assert.equal(s.target(t), near);
});
test('oil and fire make an inferno across the whole slick', () => { const s = mk(1), p = at(30); s.lay(p.x, p.z, 2.5, 'o', 0, 9, { p: 0 }); const n = s.s.cells.filter((c) => c?.k === 'o').length; s.element(p.x, p.z, 0.6, 'fire', 10, { p: 0 }); assert.ok(n > 2); assert.equal(s.s.cells.filter((c) => c?.k === 'i').length, n); });
test('water and fire cancel out', () => { const s = mk(1), p = at(30); s.lay(p.x, p.z, 2, 'w', 0, 9, { p: 0 }); s.lay(p.x, p.z, 2, 'f', 10, 3, { p: 0 }); assert.equal(s.s.cells.filter(Boolean).length, 0); });
test('poison detonates and hurts each enemy once', () => { const s = mk(1), p = at(30), e = foe(s, 'brood', 30); s.lay(p.x, p.z, 2, 'p', 9, 9, { p: 0 }); const hp = e.hp; s.element(p.x, p.z, 1, 'fire', 10, { p: 0 }); assert.ok(Math.abs(hp - e.hp - 9 * 3.4) < 0.01); });
test('a combo from two players is an Oathbond and pays both', () => { const s = mk(2), p = at(30), g = s.s.players.map((q) => q.gold); s.lay(p.x, p.z, 2, 'w', 0, 9, { p: 0 }); s.element(p.x, p.z, 1, 'shock', 10, { p: 1 }); assert.ok(s.s.players.every((q, i) => q.bonds === 1 && q.gold > g[i])); });
test('magic armour blocks status effects until it breaks', () => { const s = mk(1), e = foe(s, 'hex'); s.slow(e, 0.5, 2); s.stun(e, 1); assert.equal(e.slowT + e.stun, 0); s.hit(e, 9999, 'fire', { p: 0 }); const f = foe(s, 'hex'); f.ma = 0; s.stun(f, 1); assert.equal(f.stun, 1); });
test('stuns cannot be chained forever', () => { const s = mk(1), e = foe(s); s.stun(e, 1); e.stun = 0; s.stun(e, 1); assert.equal(e.stun, 0); });
test('only one path can go past tier 1', () => { assert.ok(!canUpgrade({ up: [2, 1] }, 1)); assert.ok(canUpgrade({ up: [2, 1] }, 0)); assert.ok(canUpgrade({ up: [1, 1] }, 0)); assert.ok(!canUpgrade({ up: [3, 0] }, 0)); });
test('every upgrade changes the tower', () => { for (const k in TOWERS) for (const p of [0, 1]) for (let n = 0; n < 3; n++) assert.notDeepEqual(towerStats(k, p ? 0 : n, p ? n : 0), towerStats(k, p ? 0 : n + 1, p ? n + 1 : 0)); });
test('copies of a tower cost more', () => assert.ok(towerCost('arrow', 3) > towerCost('arrow', 0)));
test('bad or hostile commands are refused', () => {
  const s = mk(2); s.cmd(0, { c: 'build', k: 'arrow', x: -8, z: -1.4 }); const id = s.s.towers[0].id, g = s.s.players.map((p) => p.gold);
  for (const c of [null, 5, {}, { c: 'build', k: 'constructor', x: 0, z: 0 }, { c: 'build', k: 'arrow', x: NaN, z: 0 }, { c: 'build', k: 'arrow', x: '1', z: 2 }, { c: 'build', k: 'arrow', x: -8, z: -1.4 }, { c: 'sell', id }, { c: 'up', id, p: 0 }, { c: 'up', id, p: '__proto__' }, { c: 'gift', n: -50 }, { c: 'gift', n: 1e9 }, { c: 'gift', n: 0.5 }, { c: 'cast', s: 7, x: 0, z: 0 }, { c: 'cast', s: 2, x: 0, z: 0 }, { c: 'move', x: Infinity, z: 0 }, { c: 'emote', i: 99 }]) assert.equal(s.cmd(1, c), false, JSON.stringify(c));
  assert.deepEqual(s.s.players.map((p) => p.gold), g);
});
test('gold is never created by gifts or resale', () => { const s = mk(2), sum = () => s.s.players[0].gold + s.s.players[1].gold, a = sum(); s.cmd(0, { c: 'gift', n: 50 }); assert.equal(sum(), a); s.cmd(0, { c: 'build', k: 'arrow', x: -8, z: -1.4 }); s.cmd(0, { c: 'sell', id: s.s.towers[0].id }); assert.ok(sum() < a); });
test('a wave starts only when both players are ready', () => { const s = mk(2); s.cmd(0, { c: 'ready' }); assert.equal(s.s.phase, 'build'); s.cmd(1, { c: 'ready' }); assert.equal(s.s.phase, 'wave'); });
const clear = (s, wave) => { s.s.wave = wave; s.s.phase = 'wave'; s.s.spawns = []; s.s.enemies = []; s.step(); };
test('perks are offered, must be valid, and block the next wave until chosen', () => {
  const s = mk(2); clear(s, PERK_WAVES[0]); const [a, b] = s.s.players; assert.equal(a.offer.length, 3); assert.equal(new Set(a.offer).size, 3); assert.ok(a.offer.some((k) => PERKS[k].hero === 'witch')); assert.ok([...a.offer, ...b.offer].every((k, i) => !PERKS[k].hero || PERKS[k].hero === (i < 3 ? 'witch' : 'storm')));
  assert.equal(s.cmd(0, { c: 'ready' }), false); assert.equal(s.cmd(0, { c: 'perk', k: 'quake' }), false); assert.equal(s.cmd(0, { c: 'perk', k: '__proto__' }), false); assert.ok(s.cmd(0, { c: 'perk', k: a.offer[1] })); assert.equal(a.perks.length, 1); assert.equal(s.cmd(0, { c: 'perk', k: a.perks[0] }), false); assert.ok(s.cmd(0, { c: 'ready' }));
});
test('every perk runs without a fault and the hero ones change something', () => {
  for (const h in HEROES) {
    const fight = (perks) => { const s = new Sim({ players: [{ name: 'A', hero: h }], seed: 4 }); s.s.players[0].perks = perks; s.s.wave = 6; s.s.phase = 'wave'; s.s.spawns = [{ t: 1e9, k: 'husk' }]; const p = s.s.players[0]; for (let i = 0; i < 8; i++) { const e = s.spawn('ogre', 34 - i * 1.2); e.ma = 40; e.max = 40000; e.hp = i % 2 ? 40000 : 19000; } const q = at(33); Object.assign(p, { x: q.x, z: q.z + 1.5, tx: q.x, tz: q.z + 1.5 }); s.s.towers = []; s.s.players[0].gold = 1e5; let best = null; for (let x = -19; x < 19; x += 0.5) for (let z = -10; z < 10; z += 0.5) { const d = Math.hypot(x - q.x, z - q.z); if (canBuild(x, z, []) && (!best || d < best.d)) best = { x, z, d }; } assert.ok(s.cmd(0, { c: 'build', k: 'arrow', x: best.x, z: best.z })); for (let i = 0; i < 1320; i++) { if (i % 30 === 0 && s.s.enemies[0]) s.cmd(0, { c: 'move', x: s.s.enemies[0].x, z: s.s.enemies[0].z }); if (i % 30 === 0) for (const n of [1, 0, 2]) { const e = s.s.enemies[0]; if (e) s.cmd(0, { c: 'cast', s: n, x: e.x, z: e.z }); } s.step(); } return JSON.stringify([s.s.enemies.map((e) => [e.hp, e.d]), p.dmg, p.gold]); };
    const plain = fight([]); for (const k in PERKS) if (PERKS[k].hero === h) assert.notEqual(fight([k]), plain, k); fight(Object.keys(PERKS).filter((k) => !PERKS[k].hero || PERKS[k].hero === h));
  }
});
test('a boss that reaches the shrine ends the battle, however weak it is', () => {
  for (const k of ['bell', 'king']) { const s = mk(1, { difficulty: 'story' }), e = foe(s, k, PATH_LEN - 1); s.s.phase = 'wave'; e.hp = 1; e.pa = e.ma = 0; run(s, 5); assert.equal(s.s.phase, 'lost', k); }
});
test('a new wave readies the first two skills, not the ultimate', () => { const s = mk(1), p = s.s.players[0]; p.cd = [5, 9, 40]; s.startWave(); assert.deepEqual(p.cd, [0, 0, 40]); });
test('a hero attacks while walking', () => {
  for (const h in HEROES) { const s = new Sim({ players: [{ name: 'A', hero: h }] }), p = s.s.players[0], q = at(30); s.s.phase = 'wave'; s.s.spawns = [{ t: 1e9, k: 'husk' }]; foe(s, 'ogre', 30); Object.assign(p, { x: q.x - 3, z: q.z }); s.cmd(0, { c: 'move', x: q.x + 9, z: q.z }); let hits = 0; for (let i = 0; i < 12; i++) { const was = p.x; s.step(); if (p.x !== was) hits += s.drain().filter((e) => e[0] === 'zap').length; } assert.ok(hits > 0, h); }
});
test('players must agree on a twist, and it changes the wave', () => {
  const s = mk(2); clear(s, TWIST_WAVES[0] - 1); s.s.players.forEach((p) => (p.offer = null)); const o = s.s.omen; assert.ok(!TWISTS[o.opts[0]].hard && TWISTS[o.opts[1]].hard);
  s.cmd(0, { c: 'omen', i: 0 }); s.cmd(1, { c: 'omen', i: 1 }); assert.ok(s.s.omen); assert.equal(s.cmd(0, { c: 'ready' }), false); s.cmd(0, { c: 'omen', i: 1 }); assert.equal(s.s.omen, null); assert.equal(s.s.twist, o.opts[1]);
  for (const t in TWISTS) { const q = mk(1); q.s.wave = 5; q.s.twist = t; q.startWave(); q.s.wave = 6; run(q, 15); assert.ok(q.s.enemies.length, t); const plain = mk(1); plain.s.wave = 5; plain.startWave(); plain.s.wave = 6; run(plain, 15); if (t !== 'fog') assert.notEqual(JSON.stringify(q.s.enemies), JSON.stringify(plain.s.enemies), t); }
});
test('the joint spell needs a full oath and both players in time', () => {
  const s = mk(2); s.s.phase = 'wave'; s.s.spawns = [{ t: 1e9, k: 'husk' }]; const p = at(30); assert.equal(s.cmd(0, { c: 'oath', x: p.x, z: p.z }), false); s.s.oath = 100;
  s.cmd(0, { c: 'oath', x: p.x, z: p.z }); run(s, 2.2); s.cmd(1, { c: 'oath', x: p.x, z: p.z }); assert.equal(s.s.oaths, 0, 'too late'); run(s, 1); s.cmd(0, { c: 'oath', x: p.x, z: p.z }); assert.equal(s.s.oaths, 1); assert.equal(s.s.oath, 0);
});
test('every hero pair has its own joint spell, and each one hurts or holds', () => {
  const hs = Object.keys(HEROES), seen = new Set(); for (const a of hs) for (const b of hs) if (a < b) {
    const k = pactOf([a, b]); assert.ok(PACTS[k] && k !== 'solo'); seen.add(k); const go = (cast) => { const s = new Sim({ players: [{ name: 'A', hero: a }, { name: 'B', hero: b }] }); s.s.phase = 'wave'; s.s.spawns = [{ t: 1e9, k: 'husk' }]; for (let i = 0; i < 5; i++) s.spawn('ogre', 24 + i); s.s.oath = 100; const p = at(29); if (cast) { s.cmd(0, { c: 'oath', x: p.x, z: p.z }); s.cmd(1, { c: 'oath', x: p.x, z: p.z }); } run(s, 5); return s.s.enemies.reduce((n, e) => n + e.hp + e.pa + e.d * 5, 0); }; assert.ok(go(true) < go(false) * 0.97, k);
  } assert.equal(seen.size, 6);
});
test('retries run out by difficulty, and a continue costs one', () => {
  const lose = (s) => { s.s.phase = 'wave'; s.s.lives = 0; s.step(); }; const c = mk(1); for (let i = 3; i > 0; i--) { lose(c); assert.ok(c.retryWave()); assert.equal(c.s.retries, i - 1); } lose(c); assert.equal(c.retryWave(), false);
  const h = mk(1, { difficulty: 'heroic' }); lose(h); assert.equal(h.retryWave(), false); const g = mk(1, { difficulty: 'heroic' }); assert.ok(g.useContinue()); assert.equal(Sim.restore(g.checkpoint).useContinue(), false); const t = mk(1, { difficulty: 'story' }); for (let i = 0; i < 9; i++) { lose(t); assert.ok(t.retryWave()); }
});
test('retry brings back the state from before the wave', () => { const s = mk(1); s.cmd(0, { c: 'build', k: 'arrow', x: -8, z: -1.4 }); s.cmd(0, { c: 'ready' }); s.s.lives = 1; run(s, 60); if (s.s.phase !== 'lost') { s.s.lives = 0; s.step(); } s.retryWave(); assert.equal(s.s.phase, 'build'); assert.equal(s.s.wave, 0); assert.equal(s.s.lives, 150); assert.equal(s.s.towers.length, 1); });
test('a saved battle continues, and a damaged save is refused', () => {
  const s = mk(2); s.cmd(0, { c: 'build', k: 'arrow', x: -8, z: -1.4 }); s.s.wave = 6; s.s.players[1].gone = true; s.saveCheckpoint(); const back = Sim.restore(s.checkpoint);
  assert.equal(back.s.wave, 6); assert.equal(back.s.towers.length, 1); assert.ok(!back.s.players[1].gone); back.cmd(0, { c: 'ready' }); back.cmd(1, { c: 'ready' }); run(back, 5); assert.ok(back.s.enemies.length);
  for (const bad of ['', '{}', 'null', '{"players":[]}', s.checkpoint.slice(0, 200)]) assert.equal(Sim.restore(bad), null);
});
test('a fault in the rules restarts the wave instead of ending the game', () => {
  const told = [], log = console.error; console.error = () => {}; const h = new HostSession({ players: [{ name: 'A', hero: 'witch' }], difficulty: 'classic', onFrame() {}, onTrouble: (ok) => told.push(ok) });
  const breakIt = () => { h.sim.step = () => { throw new Error('test'); }; h.last -= 100; h.tick(); };
  h.send({ c: 'build', k: 'arrow', x: -8, z: -1.4 }); h.send({ c: 'ready' }); assert.equal(h.sim.s.phase, 'wave'); breakIt(); assert.equal(h.sim.s.phase, 'build'); assert.equal(h.sim.s.towers.length, 1); assert.deepEqual(told, [true]);
  h.last -= 100; h.tick(); assert.ok(h.sim.s.time > 0); breakIt(); breakIt(); breakIt(); assert.ok(h.paused); assert.equal(told.at(-1), false); h.end(); console.error = log;
});
test('the same seed gives the same battle', () => { const a = play({ plans: ['mixed'], seed: 3 }), b = play({ plans: ['mixed'], seed: 3 }); assert.deepEqual([a.won, a.lives, a.time], [b.won, b.lives, b.time]); });
test('wave data is valid and there is room to build', () => { assert.equal(WAVES.length, 20); for (const w of WAVES) for (const [k] of w) assert.ok(ENEMIES[k]); assert.ok(CELLS > 60); assert.ok(cellsNear(at(30).x, at(30).z, 1).length); let n = 0; for (let x = -19; x < 19; x += 1.7) for (let z = -10; z < 10; z += 1.7) n += canBuild(x, z, []); assert.ok(n > 60); });
test('balance: story is safe, duos win classic, and variety beats every single-tower build', () => {
  const lives = (o) => { let l = 0; for (let i = 1; i <= 10; i++) { const r = play({ ...o, seed: i }); l += r.lives / r.sim.s.maxLives; } return l / 10; };
  const mixed = lives({ plans: ['mixed'] });
  assert.ok(lives({ plans: ['newbie'], difficulty: 'story' }) > 0.8);
  assert.ok(lives({ plans: ['mixed', 'tidestorm'] }) > 0.3); assert.ok(lives({ plans: ['mixed', 'tidestorm'] }) < 0.97, 'classic must hurt');
  for (const k in TOWERS) assert.ok(mixed > lives({ plans: ['only-' + k] }), k);
  assert.equal(lives({ plans: ['mixed'], skill: 0 }), 0, 'an idle hero should lose');
});
