// The battle. No graphics, no timers, no network: call step() and read snapshot().
// All state is in `this.s` and is plain JSON, so a wave can be saved and restored.
import {
  TICK, SELL, MAX_LEVEL, MODES, DIFFICULTY, ECONOMY, ENEMIES, ENEMY_KEYS, hpScale, MAP_HP, WAVES, TOWERS,
  TOWER_KEYS, HEROES, ULT_LEVEL, CAST_RANGE, heroPower, towerStats, towerCost, upgradeCost, canUpgrade, PLATE, PERKS, PERK_WAVES, TWISTS, TWIST_WAVES, OATH, PACTS, pactOf, FOG } from './data.js';
import { PATH_LEN, CELLS, CELL_POS, BOUNDS, pathPos, cellsNear, canBuild } from './map.js';

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const num = (n) => typeof n === 'number' && Number.isFinite(n);
const AURA_RANGE = 5;
const tmp = {};

export class Sim {
  constructor({ players, difficulty = 'classic', seed = 1 }) {
    const coop = players.length > 1;
    this.events = [];
    this.s = {
      time: 0, seed, rng: seed >>> 0 || 1, difficulty, coop, nextId: 1,
      phase: 'build', wave: 0, lives: DIFFICULTY[difficulty].lives, maxLives: DIFFICULTY[difficulty].lives,
      players: players.map((p, i) => ({
        name: p.name, hero: p.hero, gold: coop ? ECONOMY.startCoop : ECONOMY.startSolo, ready: false,
        dmg: 0, kills: 0, combos: 0, bonds: 0, sent: 0, earned: 0, perks: [], offer: null, vow: 0, vx: 0, vz: 0, casts: 0,
        x: 12.4 + i * 1.6, z: 8.9, tx: 12.4 + i * 1.6, tz: 8.9, cd: [0, 0, 0], atk: 0, face: 0,
      })),
      enemies: [], towers: [], pending: [], spawns: [], zones: [],
      cells: Array.from({ length: CELLS }, () => null),
      surfT: 0, auto: false, leaked: 0, bondGold: 0,
      retries: DIFFICULTY[difficulty].retries, continues: 1, omen: null, twist: null, oath: 0, oaths: 0,
    };
    this.checkpoint = null;
    this.saveCheckpoint();
  }

  saveCheckpoint() { this.checkpoint = JSON.stringify(this.s); }
  // Try a lost wave again. Costs a retry, except on Story.
  retryWave() {
    const { phase, retries, continues } = this.s;
    if (phase !== 'lost' || retries === 0) return false;
    this.s = JSON.parse(this.checkpoint);
    Object.assign(this.s, { retries: retries > 0 ? retries - 1 : -1, continues, auto: false });
    this.s.players.forEach((p) => (p.ready = false));
    this.saveCheckpoint();
    this.ev('retry');
    return true;
  }
  // Opening a saved battle costs a retry too, so closing the game is no way around losing.
  // With no retries left there is one continue per battle, for a real crash.
  useContinue() {
    const s = this.s;
    if (s.retries > 0) s.retries--;
    else if (s.retries === 0) { if (!s.continues) return false; s.continues--; }
    this.saveCheckpoint();
    return true;
  }

  // Carry on from a saved battle. Returns null when the save cannot be used.
  static restore(text) {
    try {
      const s = JSON.parse(text), sim = new Sim({ players: s.players, difficulty: s.difficulty }); sim.s = s;
      for (const p of s.players) { p.ready = false; p.gone = false; } s.auto = false; sim.snapshot(); sim.saveCheckpoint(); return sim;
    } catch { return null; }
  }

  rand() {
    let t = (this.s.rng = (this.s.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  ev(...a) { this.events.push(a); }
  has(pi, id) { const p = this.s.players[pi]; return !!p && p.perks.includes(id); }
  active() { return this.s.players.filter((p) => !p.gone); }
  power(pi) { return heroPower(this.level()) * (this.has(pi, 'might') ? 1.2 : 1); }
  level() { return Math.min(MAX_LEVEL, 1 + Math.floor((this.s.wave - (this.s.phase === 'wave' ? 1 : 0)) / 2)); }

  // ---------------------------------------------------------------- commands
  // Everything here can come from the network, so check every field. Returns false when refused.
  cmd(pi, c) {
    const s = this.s, p = s.players[pi];
    if (!p || !c || typeof c !== 'object') return false;
    const over = s.phase === 'won' || s.phase === 'lost';
    if (over && c.c !== 'emote') return false;
    const own = () => s.towers.find((t) => t.id === c.id && t.owner === pi);
    switch (c.c) {
      case 'build': {
        if (!TOWER_KEYS.includes(c.k) || !num(c.x) || !num(c.z)) return false;
        const cost = towerCost(c.k, s.towers.filter((t) => t.owner === pi && t.k === c.k).length, s.difficulty);
        if (p.gold < cost || !canBuild(c.x, c.z, s.towers)) return false;
        p.gold -= cost;
        const t = { id: s.nextId++, k: c.k, owner: pi, x: r2(c.x), z: r2(c.z), up: [0, 0], spent: cost,
          mode: 0, cd: 0.3, dmg: 0, n: 0, mute: 0, rally: 0, aura: 0, st: towerStats(c.k, 0, 0) };
        s.towers.push(t);
        this.auras();
        this.ev('build', t.id, t.x, t.z, pi);
        return true;
      }
      case 'up': {
        const t = own();
        if (!t || (c.p !== 0 && c.p !== 1) || !canUpgrade(t, c.p)) return false;
        const cost = upgradeCost(t.k, c.p, t.up[c.p], s.difficulty);
        if (p.gold < cost) return false;
        p.gold -= cost; t.spent += cost; t.up[c.p]++;
        t.st = towerStats(t.k, t.up[0], t.up[1]);
        this.auras();
        this.ev('up', t.id, t.x, t.z, Math.max(...t.up));
        return true;
      }
      case 'sell': {
        const t = own();
        if (!t) return false;
        p.gold += Math.floor(t.spent * SELL);
        s.towers = s.towers.filter((o) => o !== t);
        this.auras();
        this.ev('sell', t.x, t.z, pi, Math.floor(t.spent * SELL));
        return true;
      }
      case 'mode': {
        const t = own();
        if (!t) return false;
        t.mode = (t.mode + 1) % MODES.length;
        return true;
      }
      case 'move':
        if (!num(c.x) || !num(c.z)) return false;
        p.tx = Math.max(-BOUNDS.x, Math.min(BOUNDS.x, c.x));
        p.tz = Math.max(-BOUNDS.z, Math.min(BOUNDS.z, c.z));
        return true;
      case 'cast': return this.cast(pi, c.s, c.x, c.z);
      case 'ready':
        if (s.phase !== 'build' || p.offer || s.omen) return false; // choices come first
        p.ready = !p.ready;
        if (s.players.every((q) => q.ready || q.gone)) this.startWave();
        return true;
      case 'perk': {
        if (!p.offer || !p.offer.includes(c.k)) return false;
        p.perks.push(c.k); p.offer = null;
        this.ev('perk', pi, c.k);
        this.autoStart();
        return true;
      }
      case 'omen': {
        if (!s.omen || (c.i !== 0 && c.i !== 1)) return false;
        s.omen.votes[pi] = c.i;
        this.ev('vote', pi, c.i);
        if (s.players.every((q, i) => q.gone || s.omen.votes[i] === c.i)) { s.twist = s.omen.opts[c.i]; s.omen = null; this.ev('twist', s.twist); this.autoStart(); }
        return true;
      }
      case 'oath': {
        if (s.phase !== 'wave' || s.oath < 100 || !num(c.x) || !num(c.z)) return false;
        const win = num(c.win) ? Math.max(1, Math.min(8, c.win)) : OATH.window;
        Object.assign(p, { vow: win, vx: Math.max(-BOUNDS.x, Math.min(BOUNDS.x, c.x)), vz: Math.max(-BOUNDS.z, Math.min(BOUNDS.z, c.z)) });
        if (this.active().every((q) => q.vow > 0)) this.pact(p.vx, p.vz, pi);
        else this.ev('vow', pi);
        return true;
      }
      case 'auto': s.auto = !s.auto; this.autoStart(); return true;
      case 'gift': {
        if (!s.coop || !Number.isInteger(c.n) || c.n <= 0 || p.gold < c.n) return false;
        p.gold -= c.n; s.players[1 - pi].gold += c.n; p.sent += c.n;
        this.ev('gift', pi, c.n);
        return true;
      }
      case 'ping':
        if (!num(c.x) || !num(c.z)) return false;
        this.ev('ping', pi, r1(c.x), r1(c.z));
        return true;
      case 'emote':
        if (!Number.isInteger(c.i) || c.i < 0 || c.i > 3) return false;
        this.ev('emote', pi, c.i);
        return true;
    }
    return false;
  }

  auras() {
    const ts = this.s.towers;
    for (const t of ts) {
      t.aura = 0;
      for (const o of ts) {
        if (o !== t && o.st.aura && Math.hypot(o.x - t.x, o.z - t.z) <= AURA_RANGE) t.aura = Math.max(t.aura, o.st.aura);
      }
    }
  }

  // ---------------------------------------------------------------- waves
  autoStart() { const s = this.s; if (s.auto && s.phase === 'build' && s.wave > 0 && !s.omen && !s.players.some((p) => p.offer && !p.gone)) this.startWave(); }
  // Between waves: perks for each player, or a twist to agree on.
  offers() {
    const s = this.s, draw = (list, n) => { const a = [...list], out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(this.rand() * a.length), 1)[0]); return out; };
    if (PERK_WAVES.includes(s.wave)) for (const p of s.players) {
      const open = Object.keys(PERKS).filter((k) => !p.perks.includes(k)), own = open.filter((k) => PERKS[k].hero === p.hero), any = open.filter((k) => !PERKS[k].hero);
      // At least one perk for this hero, so every offer has something that changes how he plays.
      const first = draw(own, 1); p.offer = draw([...first, ...draw([...own.filter((k) => k !== first[0]), ...any], 3 - first.length)], 3);
    }
    if (TWIST_WAVES.includes(s.wave + 1)) { const all = Object.keys(TWISTS); s.omen = { opts: [...draw(all.filter((k) => !TWISTS[k].hard), 1), ...draw(all.filter((k) => TWISTS[k].hard), 1)], votes: s.players.map(() => -1) }; }
  }
  startWave() {
    const s = this.s;
    this.saveCheckpoint();
    s.phase = 'wave';
    s.wave++;
    // The first two skills are always ready, so nobody gains by waiting between waves. The ultimate is not.
    for (const p of s.players) p.cd[0] = p.cd[1] = 0;
    s.players.forEach((p) => (p.ready = false));
    s.spawns = [];
    for (const [k, n, gap, delay] of WAVES[s.wave - 1]) {
      const count = Math.round(n * (ENEMIES[k].boss ? 1 : (s.coop ? 1.1 : 1) * (s.twist === 'swarm' ? 1.5 : 1)));
      for (let i = 0; i < count; i++) s.spawns.push({ t: s.time + 0.5 + delay + (i * gap) / (s.twist === 'swarm' ? 1.5 : 1), k });
    }
    if (s.twist === 'gilded') s.spawns.push({ t: s.time + 6, k: 'gilded' });
    if (s.twist === 'champion') s.spawns.push({ t: s.time + 3, k: 'ogre', c: 1 });
    s.spawns.sort((a, b) => a.t - b.t);
    this.ev('wave', s.wave);
  }

  spawn(k, d = 0, champion = 0) {
    const s = this.s, E = ENEMIES[k];
    const m = MAP_HP * (s.coop ? ECONOMY.coopHp : 1) * (E.boss ? 1 : hpScale(s.wave));
    const H = E.hp * m * (champion ? 2.6 : 1) * (s.twist === 'blood' ? 1.3 : s.twist === 'swarm' ? 0.75 : 1), extra = E.boss ? 0 : H * 0.45, PA = E.pa * m + (s.twist === 'plate' ? extra : 0), MA = E.ma * m + (s.twist === 'ward' ? extra : 0);
    const e = { id: s.nextId++, k, d, c: champion, hp: H, max: H, pa: PA, pm: PA, ma: MA, mm: MA,
      slow: 1, slowT: 0, stun: 0, imm: 0, wet: 0, burn: 0, burnT: 0, bp: 0, bt: 0, pois: 0, poisT: 0, pp: 0, pt: 0,
      ab: 6, tele: 0, ph: 0, x: 0, z: 0 };
    pathPos(d, tmp); e.x = tmp.x; e.z = tmp.z;
    s.enemies.push(e);
    return e;
  }

  // ---------------------------------------------------------------- damage
  // src = { p: player index, t: tower id or 0 }
  hit(e, amount, type, src, o = {}) {
    if (e.hp <= 0 || amount <= 0) return;
    const E = ENEMIES[e.k];
    if (E.res && E.res[type]) amount *= E.res[type];
    if (o.big && (E.boss || e.k === 'ogre')) amount *= o.big;
    if (type === 'shock' && e.wet > 0) amount *= 1.25;
    if ((e.slowT > 0 || e.stun > 0) && (this.has(0, 'brittle') || this.has(1, 'brittle'))) amount *= 1.12;
    if (!src.t && e.hp < e.max * 0.5 && this.has(src.p, 'execute')) amount *= 1.6;
    const key = type === 'phys' ? 'pa' : 'ma';
    let through = amount * (o.pierce || 0), rest = amount - through, dealt = 0;
    // Plate shrugs off weak blows: each physical hit loses a flat amount while the armour holds.
    if (type === 'phys' && e.pa > 0) rest = Math.max(rest * 0.3, rest - PLATE);
    if (e[key] > 0) {
      const a = Math.min(e[key], rest * (o.shred || 1));
      e[key] -= a; dealt += a; rest -= a / (o.shred || 1);
      if (e[key] <= 0.01) { e[key] = 0; this.ev('break', e.id, key === 'pa' ? 0 : 1); }
    }
    through = Math.min(e.hp, through + Math.max(0, rest));
    e.hp -= through; dealt += through;
    const p = this.s.players[src.p];
    if (p) p.dmg += dealt;
    if (src.t) { const t = this.s.towers.find((q) => q.id === src.t); if (t) t.dmg += dealt; }
    if (e.hp <= 0.01) this.kill(e, src);
  }

  kill(e, src) {
    const s = this.s, E = ENEMIES[e.k];
    e.hp = 0;
    this.income(E.gold);
    if (s.players[src.p]) s.players[src.p].kills++;
    this.ev('die', e.id, e.k);
    if (E.split) for (let i = 0; i < E.split[1]; i++) this.spawn(E.split[0], Math.max(0, e.d - 0.9 + i * 0.6));
    if (e.k === 'king') for (const o of s.enemies) if (o !== e) o.hp = 0;
  }

  income(total) {
    const s = this.s, each = (total * (s.coop ? ECONOMY.coopIncome : 1)) / s.players.length;
    for (const p of s.players) { p.gold += each; p.earned += each; }
  }

  slow(e, f, t) { if (e.ma > 0 || e.hp <= 0) return; if (ENEMIES[e.k].boss) f = 1 - (1 - f) * 0.5; if (f <= e.slow || e.slowT <= 0) { e.slow = f; e.slowT = Math.max(e.slowT, t); } }
  // After a stun, an enemy cannot be stunned again for a while. This stops permanent stun locks.
  stun(e, t) { if (e.ma > 0 || e.hp <= 0 || e.imm > 0) return; if (ENEMIES[e.k].boss) t *= 0.4; e.stun = Math.max(e.stun, t); e.imm = t + 2.5; }
  burn(e, dps, t, src) { if (e.ma > 0) return; if (dps >= e.burn || e.burnT <= 0) { e.burn = dps; e.bp = src.p; e.bt = src.t || 0; } e.burnT = Math.max(e.burnT, t); }
  poison(e, dps, t, src) { if (e.ma > 0) return; if (dps >= e.pois || e.poisT <= 0) { e.pois = dps; e.pp = src.p; e.pt = src.t || 0; } e.poisT = Math.max(e.poisT, t); }

  near(x, z, r) { return this.s.enemies.filter((e) => e.hp > 0 && (e.x - x) ** 2 + (e.z - z) ** 2 <= (r + 0.35) ** 2); }
  splash(x, z, r, dmg, type, src, o) { const es = this.near(x, z, r); for (const e of es) this.hit(e, dmg, type, src, o); return es; }

  // ---------------------------------------------------------------- surfaces
  lay(x, z, r, k, pow, ttl, src, vol = 1) {
    const s = this.s;
    for (const i of cellsNear(x, z, r)) {
      const c = s.cells[i], put = () => { s.cells[i] = { k, pow, t: ttl, p: src.p, src: src.t || 0, vol }; };
      if (!c) { put(); continue; }
      const hot = c.k === 'f' || c.k === 'i';
      if (k === 'o' || k === 'p') {
        if (hot) { put(); this.element(CELL_POS[i][0], CELL_POS[i][1], 0.6, 'fire', c.pow, { p: c.p, t: c.src }); }
        else if (c.k === k || c.k === 'w') { if (c.k !== k || pow >= c.pow) put(); else c.t = Math.max(c.t, ttl); }
      } else if (k === 'w') {
        if (hot) { s.cells[i] = null; this.ev('steam', i); }
        else if (c.k === 'w') c.t = Math.max(c.t, ttl);
      } else if (k === 'c') {
        if (hot) { s.cells[i] = null; this.ev('steam', i); } else if (c.k !== 'o' && c.k !== 'p') put();
      } else if (k === 'f' || k === 'i') {
        if (c.k === 'w' || c.k === 'c' || c.k === 'e') { s.cells[i] = null; this.ev('steam', i); }
        else if (k === 'i' || pow >= c.pow) { if (!(c.k === 'i' && k === 'f')) put(); }
        else c.t = Math.max(c.t, ttl);
      }
    }
  }

  flood(start, k) {
    const c = this.s.cells, out = [start];
    for (const dir of [-1, 1]) for (let i = start + dir; c[i] && c[i].k === k; i += dir) out.push(i);
    return out;
  }

  // An element touches the ground. This is where combos happen.
  element(x, z, r, el, pow, src) {
    const s = this.s, done = new Set();
    for (const i of cellsNear(x, z, r)) {
      const c = s.cells[i];
      if (!c || done.has(i)) continue;
      let to = null;
      if (el === 'fire') { if (c.k === 'o') to = 'i'; else if (c.k === 'p') to = 'boom'; else if (c.k === 'w' || c.k === 'c' || c.k === 'e') { s.cells[i] = null; this.ev('steam', i); } }
      else if (el === 'shock' && c.k === 'w') to = 'e';
      else if (el === 'frost') { if (c.k === 'w') to = 'c'; else if (c.k === 'f' || c.k === 'i') { s.cells[i] = null; this.ev('steam', i); } }
      if (!to) continue;
      const group = this.flood(i, c.k);
      group.forEach((g) => done.add(g));
      const bond = s.coop && c.p !== src.p;
      const k = (bond ? 1.3 : 1) * ((to === 'i' || to === 'boom') && this.has(src.p, 'volatile') ? 1.4 : 1);
      const gate = bond ? 'bondAt' : 'fillAt';
      if (s.time >= (s[gate] || 0)) { s[gate] = s.time + (bond ? OATH.bondGap : OATH.gap); this.fill((bond ? OATH.bond : OATH.combo) * (this.has(src.p, 'vow') ? 1.6 : 1)); }
      const mid = group[Math.floor(group.length / 2)];
      for (const q of new Set([c.p, src.p])) if (s.players[q]) { s.players[q].combos++; if (bond) s.players[q].bonds++; }
      if (bond) this.income(4);
      if (to === 'boom') {
        const dmg = c.pow * 3.4 * c.vol * k, set = new Set();
        for (const g of group) { for (const e of this.near(CELL_POS[g][0], CELL_POS[g][1], 1)) if (!ENEMIES[e.k].fly) set.add(e); }
        for (const g of group) s.cells[g] = { k: 'f', pow: pow * 0.5, t: 1.2, p: src.p, src: src.t || 0, vol: 1 };
        for (const e of set) this.hit(e, dmg, 'fire', { p: c.p, t: c.src });
      } else {
        for (const g of group) {
          const o = s.cells[g];
          if (to === 'i') s.cells[g] = { k: 'i', pow: (13 + pow * 0.9) * k, t: 4.5, p: src.p, src: src.t || o.src, vol: 1 };
          if (to === 'e') s.cells[g] = { k: 'e', pow: (5 + pow * 0.45) * k, t: this.has(src.p, 'static') ? 5 : 3, p: src.p, src: src.t || o.src, vol: 1 };
          if (to === 'c') s.cells[g] = { k: 'c', pow: bond ? 0.42 : 0.5, t: 4, p: src.p, src: src.t || 0, vol: 1 };
        }
      }
      this.ev('combo', to, mid, group.length, bond ? 1 : 0);
    }
  }

  surfaces(dt) {
    const s = this.s;
    for (let i = 0; i < CELLS; i++) { const c = s.cells[i]; if (c && (c.t -= dt) <= 0) s.cells[i] = null; }
    s.surfT -= dt;
    if (s.surfT > 0) return;
    s.surfT += 0.25;
    s.zapN = (s.zapN || 0) + 1;
    for (const e of s.enemies) {
      if (e.hp <= 0 || ENEMIES[e.k].fly) continue;
      const c = s.cells[Math.floor(e.d)];
      if (!c) continue;
      const src = { p: c.p, t: c.src };
      if (c.k === 'o') this.slow(e, 0.66, 0.5);
      else if (c.k === 'c') this.slow(e, c.pow, 0.5);
      else if (c.k === 'w') e.wet = 2;
      else if (c.k === 'p') { this.hit(e, c.pow * 0.25, 'poison', src); this.poison(e, c.pow * 0.5, 2, src); }
      else if (c.k === 'f' || c.k === 'i') { this.hit(e, c.pow * 0.25, 'fire', src); this.burn(e, c.pow * 0.35, 2, src); }
      else if (c.k === 'e') { e.wet = 2; if (s.zapN % 2) { this.hit(e, c.pow, 'shock', src); this.stun(e, 0.45); } }
    }
  }

  // ---------------------------------------------------------------- towers
  target(t) {
    const r = t.st.range * (this.s.twist === 'fog' ? FOG : 1) + 0.3, ground = t.k === 'golem' || t.k === 'cauldron' || t.k === 'tide';
    let best = null, bv = -Infinity;
    for (const e of this.s.enemies) {
      if (e.hp <= 0 || e.d < 1.5 || (ground && ENEMIES[e.k].fly)) continue;
      const q = (e.x - t.x) ** 2 + (e.z - t.z) ** 2;
      if (q > r * r) continue;
      const m = MODES[t.mode], v = m === 'first' ? e.d : m === 'last' ? -e.d : m === 'strong' ? e.hp + e.pa + e.ma : -q;
      if (v > bv) { bv = v; best = e; }
    }
    return best;
  }

  towers(dt) {
    const s = this.s, banners = s.players.filter((p) => p.perks.includes('banner'));
    for (const t of s.towers) {
      if (t.mute > 0) { t.mute -= dt; continue; }
      t.rally = Math.max(0, t.rally - dt);
      t.cd -= dt * (1 + t.aura + (t.rally > 0 ? 0.4 : 0) + (banners.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 5) ? 0.15 : 0));
      if (t.cd > 0) continue;
      const e = this.target(t);
      if (!e) { t.cd = 0; continue; }
      const st = t.st, src = { p: t.owner, t: t.id };
      t.cd += st.cd; t.n++;
      // Lead the target so that lobbed shots land where it will be.
      const spd = e.stun > 0 ? 0 : ENEMIES[e.k].speed * DIFFICULTY[s.difficulty].speed * (e.slowT > 0 ? e.slow : 1);
      const lead = (fl) => pathPos(e.d + spd * fl, {});
      if (t.k === 'arrow') {
        const es = st.shots === 1 ? [e] : s.enemies.filter((o) => o.hp > 0 && o.d >= 1.5 && Math.hypot(o.x - t.x, o.z - t.z) <= st.range * (s.twist === 'fog' ? FOG : 1) + 0.3)
          .sort((a, b) => (a === e ? -1 : b === e ? 1 : b.d - a.d)).slice(0, st.shots);
        for (const o of es) {
          const fl = Math.hypot(o.x - t.x, o.z - t.z) / 26;
          s.pending.push({ t: fl, a: 'arrow', e: o.id, dmg: st.dmg, src, o: { pierce: st.pierce || 0, big: st.big || 0 } });
          this.ev('shot', 'arrow', t.id, o.id, r2(fl));
        }
      } else if (t.k === 'pyre') {
        const fl = 0.45, q = lead(fl);
        s.pending.push({ t: fl, a: 'pyre', x: q.x, z: q.z, st: { ...st }, src });
        this.ev('lob', 'fire', t.id, r1(q.x), r1(q.z), fl, st.dmg > 50 ? 1 : 0);
      } else if (t.k === 'tide') {
        const fl = 0.4, q = lead(fl);
        s.pending.push({ t: fl, a: 'tide', x: q.x, z: q.z, st: { ...st }, src });
        this.ev('lob', st.ice ? 'ice' : 'water', t.id, r1(q.x), r1(q.z), fl, 0);
      } else if (t.k === 'cauldron') {
        const fl = 0.55, q = lead(fl), oil = st.oil && t.n % 2 === 0;
        s.pending.push({ t: fl, a: 'brew', x: q.x, z: q.z, st: { ...st }, oil: !!oil, src });
        this.ev('lob', oil ? 'oil' : 'poison', t.id, r1(q.x), r1(q.z), fl, 0);
      } else if (t.k === 'storm') {
        this.chain(t.x, t.z, e, st.jumps, st.dmg, src, { stun: st.stun || 0, shred: st.shred || 0 }, t.id);
      } else if (t.k === 'golem') {
        this.ev('slam', t.id, r1(st.range));
        for (const o of this.near(t.x, t.z, st.range)) {
          if (ENEMIES[o.k].fly) continue;
          const soft = o.slowT > 0 || o.stun > 0;
          this.hit(o, st.dmg * (soft && st.shatter ? st.shatter : 1), 'phys', src);
          if (st.stun) this.stun(o, st.stun);
        }
      }
    }
  }

  chain(x, z, first, jumps, dmg, src, o, from) {
    const hitIds = [first.id], hits = [first];
    let cur = first;
    for (let j = 1; j < jumps + 1; j++) {
      let best = null, bd = 3.1 ** 2;
      for (const e of this.s.enemies) {
        if (e.hp <= 0 || hitIds.includes(e.id)) continue;
        const q = (e.x - cur.x) ** 2 + (e.z - cur.z) ** 2;
        if (q < bd) { bd = q; best = e; }
      }
      if (!best) break;
      hitIds.push(best.id); hits.push(best); cur = best;
    }
    this.ev('bolt', from, r1(x), r1(z), hitIds);
    this.element(first.x, first.z, 0.9, 'shock', dmg, src);
    hits.forEach((e, i) => { this.hit(e, dmg * 0.9 ** i, 'shock', src, o); if (o.stun) this.stun(e, o.stun); });
  }

  resolve(q) {
    const s = this.s, st = q.st;
    if (q.a === 'arrow') { const e = s.enemies.find((o) => o.id === q.e); if (e) this.hit(e, q.dmg, 'phys', q.src, q.o); }
    else if (q.a === 'pyre') {
      for (const e of this.splash(q.x, q.z, st.splash, st.dmg, 'fire', q.src)) { this.burn(e, st.dmg * 0.15, 2, q.src); if (st.stun) this.stun(e, st.stun); }
      this.element(q.x, q.z, st.splash, 'fire', st.dmg, q.src);
      if (st.flame) this.lay(q.x, q.z, st.splash, st.flame > 40 ? 'i' : 'f', st.flame, st.flameT || 2.6, q.src);
    } else if (q.a === 'tide') {
      for (const e of this.splash(q.x, q.z, st.splash, st.dmg, st.ice ? 'frost' : 'water', q.src)) {
        e.wet = 2; if (st.slow) this.slow(e, st.slow, 1.8); if (st.stun) this.stun(e, st.stun);
      }
      if (st.ice) this.element(q.x, q.z, st.splash, 'frost', st.dmg, q.src);
      this.lay(q.x, q.z, st.splash, st.ice ? 'c' : 'w', st.ice ? 0.55 : 0, st.ice ? 3.2 : st.ttl, q.src);
    } else if (q.a === 'brew') {
      if (q.oil) {
        this.lay(q.x, q.z, st.splash, 'o', 0, st.ttl, q.src);
        if (st.oil > 1) this.element(q.x, q.z, 0.7, 'fire', st.dmg, q.src);
      } else this.lay(q.x, q.z, st.splash, 'p', st.dmg, st.ttl, q.src, st.volatile);
    } else if (q.a === 'skill') this.skill(q);
  }

  // ---------------------------------------------------------------- heroes
  cast(pi, n, x, z) {
    const s = this.s, p = s.players[pi];
    if (![0, 1, 2].includes(n) || !num(x) || !num(z) || p.cd[n] > 0) return false;
    if (n === 2 && this.level() < ULT_LEVEL) return false;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > CAST_RANGE) { x = p.x + ((x - p.x) / d) * CAST_RANGE; z = p.z + ((z - p.z) / d) * CAST_RANGE; }
    const faster = { witch: ['', 'flask', 'starfall'], storm: [], frost: ['', '', 'winter'], knight: [] }[p.hero][n];
    p.cd[n] = HEROES[p.hero].skills[n].cd * (this.has(pi, 'mind') ? 0.85 : 1) * (faster && this.has(pi, faster) ? 0.65 : 1);
    p.face = Math.atan2(x - p.x, z - p.z);
    const delay = n === 2 ? 0.9 : 0.35;
    s.pending.push({ t: delay, a: 'skill', x, z, h: p.hero, n, src: { p: pi, t: 0 } });
    this.ev('cast', pi, n, r1(x), r1(z), delay);
    return true;
  }

  skill({ x, z, h, n, src, echo }) {
    const s = this.s, P = this.power(src.p) * (echo ? 0.5 : 1), has = (k) => this.has(src.p, k), again = (t) => { if (!echo) s.pending.push({ t, a: 'skill', x, z, h, n, src, echo: 1 }); };
    let r = HEROES[h].skills[n].r + ({ 'witch1flask': 0.8, 'storm1flood': 1, 'frost0pierce': 0.9, 'frost1perma': 0.8, 'knight1hymn': 2 }[h + n + s.players[src.p].perks.find((k) => ({ witch1: 'flask', storm1: 'flood', frost0: 'pierce', frost1: 'perma', knight1: 'hymn' })[h + n] === k)] || 0);
    this.ev('skill', h, n, r1(x), r1(z), r);
    if (h === 'witch') {
      if (n === 0) { for (const e of this.splash(x, z, r, 30 * P, 'fire', src)) this.burn(e, 5 * P, 3, src); this.element(x, z, r, 'fire', 16 * P, src); if (has('scorch')) this.lay(x, z, r, 'f', 14 * P, 4, src); if (has('twin')) again(0.6); }
      if (n === 1) this.lay(x, z, r, 'o', 0, 9, src);
      if (n === 2) { for (const e of this.splash(x, z, r, 170 * P, 'fire', src)) this.stun(e, 0.8); this.element(x, z, r, 'fire', 24 * P, src); this.lay(x, z, r, 'i', 18 * P, 5, src); }
    } else if (h === 'storm') {
      if (n === 0) { const e = this.near(x, z, r + 1).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
        if (e) { const p = s.players[src.p]; this.chain(p.x, p.z, e, has('fork') ? 9 : 5, 24 * P, src, {}, 0); } else this.element(x, z, r, 'shock', 24 * P, src); }
      if (n === 1) { this.lay(x, z, r, 'w', 0, 9, src); for (const e of this.near(x, z, r)) { e.wet = 4; if (has('flood')) this.slow(e, 0.6, 3); } }
      if (n === 2) s.zones.push({ x, z, r, t: has('longstorm') ? 8 : 5, next: 0, dmg: 34 * P, src, follow: has('longstorm') ? 1 : 0 });
    } else if (h === 'frost') {
      if (n === 0) { for (const e of this.splash(x, z, r, 56 * P * (has('pierce') ? 1.25 : 1), 'frost', src)) this.slow(e, 0.45, 3); this.element(x, z, r, 'frost', 20, src); }
      if (n === 1) this.lay(x, z, r, 'c', 0.45, has('perma') ? 10 : 6, src);
      if (n === 2) { for (const e of this.near(x, z, r)) { e.ma = Math.max(0, e.ma - 70 * P); this.hit(e, 100 * P, 'frost', src); this.stun(e, 2.6); } this.element(x, z, r, 'frost', 20, src); }
    } else {
      if (n === 0) { if (has('crush')) for (const e of this.near(x, z, r)) { e.pa = Math.max(0, e.pa - 60 * P); e.ma = Math.max(0, e.ma - 60 * P); } for (const e of this.splash(x, z, r, 58 * P, 'phys', src)) this.stun(e, 0.3); }
      if (n === 1) for (const t of s.towers) if (Math.hypot(t.x - x, t.z - z) <= r) t.rally = has('hymn') ? 10 : 6;
      if (n === 2) { for (const e of this.splash(x, z, r, 260 * P, 'phys', src)) this.stun(e, 1.5); if (has('quake')) again(1.1); }
    }
  }

  // ---------------------------------------------------------------- the oath
  fill(n) { const s = this.s; if (s.oath >= 100) return; s.oath = Math.min(100, s.oath + n); if (s.oath >= 100) this.ev('full'); }

  pact(x, z, pi) {
    const s = this.s, who = this.active(), k = who.length > 1 ? pactOf(who.map((p) => p.hero)) : 'solo', { r } = PACTS[k], src = { p: pi, t: 0 }, P = heroPower(this.level());
    s.oath = 0; s.oaths++; for (const p of s.players) p.vow = 0;
    this.ev('pact', k, r1(x), r1(z), r);
    const near = CELL_POS.reduce((b, c, i) => (Math.hypot(c[0] - x, c[1] - z) < Math.hypot(CELL_POS[b][0] - x, CELL_POS[b][1] - z) ? i : b), 0);
    const strip = (e, part) => { e.pa *= 1 - part; e.ma *= 1 - part; }, rally = (t) => { for (const q of s.towers) q.rally = Math.max(q.rally, t); };
    if (k === 'storm+witch') s.zones.push({ x, z, r, t: 6, next: 0, dmg: 52 * P, src, fire: 1 });
    else if (k === 'frost+witch') { for (const e of this.near(x, z, r)) { strip(e, 0.7); this.hit(e, 250 * P, 'frost', src); this.hit(e, 250 * P, 'fire', src); this.stun(e, 3); } }
    else if (k === 'knight+witch') {
      const set = new Set(); for (let i = Math.max(0, near - 13); i <= Math.min(CELLS - 1, near + 13); i++) { const [cx, cz] = CELL_POS[i]; for (const e of this.near(cx, cz, 1.4)) set.add(e); this.lay(cx, cz, 0.6, 'i', 30 * P, 6, src); }
      for (const e of set) { this.hit(e, 190 * P, 'phys', src); this.hit(e, 110 * P, 'fire', src); }
    } else if (k === 'frost+storm') { for (const e of this.near(x, z, r)) { e.ma *= 0.3; this.hit(e, 190 * P, 'frost', src); this.stun(e, 2.8); } for (const e of s.enemies) { e.wet = 8; this.slow(e, 0.55, 8); } this.lay(x, z, r, 'c', 0.45, 8, src); }
    else if (k === 'knight+storm') { for (const e of this.near(x, z, r)) { strip(e, 0.4); this.hit(e, 260 * P, 'phys', src); this.hit(e, 120 * P, 'shock', src); this.stun(e, 2.5); } this.lay(x, z, r, 'w', 0, 8, src); this.element(x, z, r, 'shock', 50 * P, src); }
    else if (k === 'frost+knight') { s.zones.push({ k: 'wall', d: near + 0.5, x: CELL_POS[near][0], z: CELL_POS[near][1], r, t: 6, next: 0, src }); rally(9); for (const e of this.near(x, z, r + 1)) this.hit(e, 120 * P, 'frost', src); }
    else { for (const e of this.near(x, z, r)) { this.hit(e, 210 * P, 'phys', src); this.stun(e, 1.8); } rally(6); }
  }

  heroes(dt) {
    const s = this.s;
    s.players.forEach((p, pi) => {
      const P = this.power(pi), fleet = p.perks.includes('feet') ? 1.3 : 1;
      if (p.vow > 0 && (p.vow -= dt) <= 0) this.ev('lapse', pi);
      for (let i = 0; i < 3; i++) p.cd[i] = Math.max(0, p.cd[i] - dt);
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), step = 6.5 * fleet * dt;
      if (d > 0.05) { const k = Math.min(1, step / d); p.x += dx * k; p.z += dz * k; p.face = Math.atan2(dx, dz); }
      p.atk -= dt * fleet;
      if (p.atk > 0) return;
      const a = HEROES[p.hero].attack;
      let best = null;
      for (const e of s.enemies) if (e.hp > 0 && e.d > 1 && Math.hypot(e.x - p.x, e.z - p.z) <= a.range + 0.3 && (!best || e.d > best.d)) best = e;
      if (!best) { p.atk = 0; return; }
      p.atk += a.cd;
      if (d <= 0.05) p.face = Math.atan2(best.x - p.x, best.z - p.z);
      this.ev('zap', pi, best.id);
      const src = { p: pi, t: 0 };
      if (p.perks.includes('sweep')) this.splash(best.x, best.z, 1.5, a.dmg * P, a.type, src);
      else if (p.perks.includes('arc')) this.chain(p.x, p.z, best, 2, a.dmg * P, src, {}, 0);
      else this.hit(best, a.dmg * P, a.type, src);
      if (p.perks.includes('bite')) this.slow(best, 0.65, 1.5);
    });
    for (const q of s.zones) {
      q.t -= dt; q.next -= dt;
      if (q.k === 'wall') continue;
      if (q.follow) { const e = this.near(q.x, q.z, q.r + 3).sort((a, b) => b.d - a.d)[0]; if (e) { const d = Math.hypot(e.x - q.x, e.z - q.z), k = Math.min(1, (3 * dt) / (d || 1)); q.x += (e.x - q.x) * k; q.z += (e.z - q.z) * k; } }
      if (q.next <= 0) {
        q.next += q.fire ? 0.2 : 0.33;
        const es = this.near(q.x, q.z, q.r), e = es[Math.floor(this.rand() * es.length)];
        const a = this.rand() * 6.28, rr = Math.sqrt(this.rand()) * q.r;
        const x = e ? e.x : q.x + Math.cos(a) * rr, z = e ? e.z : q.z + Math.sin(a) * rr;
        this.ev('strike', r1(x), r1(z));
        this.splash(x, z, q.fire ? 1.4 : 1, q.dmg, 'shock', q.src);
        if (q.fire) { this.element(x, z, 1.2, 'fire', q.dmg, q.src); this.lay(x, z, 1.2, 'i', q.dmg * 0.4, 3, q.src); continue; }
        this.element(x, z, 1, 'shock', q.dmg, q.src);
      }
    }
    s.zones = s.zones.filter((q) => q.t > 0);
  }

  // ---------------------------------------------------------------- enemies
  enemies(dt) {
    const s = this.s, pace = DIFFICULTY[s.difficulty].speed * (s.twist === 'swift' ? 1.15 : 1), walls = s.zones.filter((q) => q.k === 'wall');
    for (const e of [...s.enemies]) {
      if (e.hp <= 0) continue;
      const E = ENEMIES[e.k];
      if (e.burnT > 0) { e.burnT -= dt; this.hit(e, e.burn * dt, 'fire', { p: e.bp, t: e.bt }); if (e.hp <= 0) continue; }
      if (e.poisT > 0) { e.poisT -= dt; this.hit(e, e.pois * dt, 'poison', { p: e.pp, t: e.pt }); if (e.hp <= 0) continue; }
      e.wet = Math.max(0, e.wet - dt); e.slowT = Math.max(0, e.slowT - dt); e.imm = Math.max(0, e.imm - dt);
      if (e.stun > 0) { e.stun -= dt; continue; }
      if (E.boss) this.boss(e, dt);
      if (E.heal) {
        e.ab -= dt;
        if (e.ab <= 0) { e.ab = 2.5; this.ev('heal', e.id); for (const o of this.near(e.x, e.z, 3.2)) if (!ENEMIES[o.k].boss) o.hp = Math.min(o.max, o.hp + o.max * E.heal); }
      }
      if (e.tele > 0) continue; // a boss stands still while it raises its bell
      let go = E.speed * pace * (e.slowT > 0 ? e.slow : 1) * dt;
      // Nothing on foot passes the ice wall. Bosses push through slowly.
      for (const w of walls) if (!E.fly && e.d <= w.d && e.d + go > w.d - 0.6) go = E.boss ? go * 0.25 : 0;
      e.d += go;
      pathPos(e.d, tmp); e.x = tmp.x; e.z = tmp.z;
      if (e.d >= PATH_LEN - 0.6) {
        const left = (e.hp + e.pa + e.ma) / (e.max + e.pm + e.mm);
        e.hp = 0;
        // A boss ends the battle however weak it is. Others cost what is left of them.
        const n = E.boss ? s.lives : Math.min(s.lives, E.leak ? Math.max(1, Math.ceil(E.leak * left)) : 0);
        s.lives -= n; s.leaked += n; (s.leakBy ||= {})[s.wave] = (s.leakBy[s.wave] || 0) + n;
        if (E.boss) this.ev('breach', e.k);
        if (n) this.ev('leak', n, e.id); else this.ev('escape', e.id);
      }
    }
    s.enemies = s.enemies.filter((e) => e.hp > 0);
  }

  boss(e, dt) {
    if (e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) { this.ev('toll', e.id); for (const t of this.s.towers) if (Math.hypot(t.x - e.x, t.z - e.z) < 5.5) t.mute = 2.5; }
      return;
    }
    e.ab -= dt;
    if (e.ab <= 0 && e.d > 4) { e.ab = 11; e.tele = 1.4; this.ev('tele', e.id); }
    if (e.k === 'king') {
      const ph = e.hp < e.max * 0.33 ? 2 : e.hp < e.max * 0.66 ? 1 : 0;
      if (ph > e.ph) {
        e.ph = ph;
        // Each phase swaps the defence, so a team with only one damage type stalls.
        if (ph === 1) { e.pa = 0; e.ma = e.mm = e.pm; } else { e.ma *= 0.5; e.pa = e.pm * 0.5; }
        this.ev('rise', e.id); for (let i = 0; i < 8; i++) this.spawn(i % 4 ? 'husk' : 'bone', Math.max(0.1, e.d - 3 + i * 0.5));
      }
    }
  }

  // ---------------------------------------------------------------- main step
  step(dt = TICK) {
    const s = this.s;
    if (s.phase === 'won' || s.phase === 'lost') return;
    s.time += dt;
    while (s.spawns.length && s.spawns[0].t <= s.time) { const q = s.spawns.shift(); this.spawn(q.k, 0, q.c || 0); }
    this.enemies(dt);
    this.surfaces(dt);
    this.towers(dt);
    this.heroes(dt);
    const due = [];
    s.pending = s.pending.filter((q) => ((q.t -= dt) <= 0 ? (due.push(q), false) : true));
    for (const q of due) this.resolve(q);
    s.enemies = s.enemies.filter((e) => e.hp > 0);
    if (s.lives <= 0) { s.lives = 0; s.phase = 'lost'; this.ev('lost'); return; }
    if (s.phase === 'wave' && !s.spawns.length && !s.enemies.length) {
      const bonus = ECONOMY.clearBase + ECONOMY.clearStep * s.wave;
      if (s.wave >= WAVES.length) { s.phase = 'won'; this.ev('won'); return; }
      this.income(bonus + (s.twist ? TWISTS[s.twist].gold : 0));
      for (const p of s.players) if (p.perks.includes('tithe')) p.gold += 40;
      s.phase = 'build';
      this.ev('clear', s.wave, Math.floor(((bonus + (s.twist ? TWISTS[s.twist].gold : 0)) * (s.coop ? ECONOMY.coopIncome : 1)) / s.players.length));
      s.twist = null;
      this.fill(OATH.wave);
      this.offers();
      this.autoStart();
    }
  }

  // ---------------------------------------------------------------- what the screen needs
  snapshot() {
    const s = this.s;
    return {
      ph: s.phase, w: s.wave, l: s.lives, ml: s.maxLives, lv: this.level(), au: s.auto ? 1 : 0, df: s.difficulty,
      rt: s.retries, oa: Math.floor(s.oath), tw: s.twist, om: s.omen, wl: s.zones.filter((q) => q.k === 'wall').map((q) => [r1(q.x), r1(q.z), r1(q.d)]),
      p: s.players.map((p) => ({ n: p.name, h: p.hero, g: Math.floor(p.gold), r: p.ready ? 1 : 0, x: r2(p.x), z: r2(p.z), f: r2(p.face),
        c: p.cd.map(r1), s: [Math.round(p.dmg), p.kills, p.combos, p.bonds, p.sent, s.oaths], k: p.perks, of: p.offer, v: p.vow > 0 ? 1 : 0 })),
      e: s.enemies.map((e) => [e.id, ENEMY_KEYS.indexOf(e.k), r2(e.d), r2(e.hp / e.max), e.pm ? r2(e.pa / e.pm) : 0, e.mm ? r2(e.ma / e.mm) : 0,
        (e.stun > 0 ? 1 : 0) | (e.slowT > 0 ? 2 : 0) | (e.burnT > 0 ? 4 : 0) | (e.poisT > 0 ? 8 : 0) | (e.wet > 0 ? 16 : 0) | (e.tele > 0 ? 32 : 0) | (e.c ? 64 : 0)]),
      t: s.towers.map((t) => [t.id, TOWER_KEYS.indexOf(t.k), t.owner, t.x, t.z, t.up[0], t.up[1], t.mode, t.spent, Math.round(t.dmg),
        (t.mute > 0 ? 1 : 0) | (t.rally > 0 ? 2 : 0) | (t.aura > 0 ? 4 : 0)]),
      c: s.cells.map((c) => (c ? c.k : '.')).join(''),
    };
  }
  drain() { const e = this.events; this.events = []; return e; }
}
