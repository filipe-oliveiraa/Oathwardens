// A session runs (or follows) one battle. The host owns the simulation; the guest only sends wishes
// and draws what the host reports. Both screens are fed by the same snapshots.
import { Sim } from './sim/sim.js';
import { TICK, OATH } from './sim/data.js';

// A worker keeps time even when the host's tab is in the background, so the ally never freezes.
function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${1000 * TICK})`], { type: 'text/javascript' })));
    w.onmessage = fn; return () => w.terminate();
  } catch { const i = setInterval(fn, 1000 * TICK); return () => clearInterval(i); }
}

export class HostSession {
  constructor({ players, difficulty, link, onFrame, seed, sim, onSave, onTrouble }) {
    this.me = 0; this.link = link; this.onFrame = onFrame; this.speed = 1; this.paused = null; this.away = false;
    this.sim = sim || new Sim({ players, difficulty, seed: seed || (Math.random() * 1e9) | 0 });
    this.onSave = onSave; this.onTrouble = onTrouble; this.saved = null; this.faults = 0;
    this.acc = 0; this.last = performance.now(); this.n = 0; this.out = [];
    this.stop = ticker(() => this.tick());
  }
  tick() {
    const now = performance.now(); let dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    if (!this.paused && !this.away) {
      this.acc += dt * this.speed; let guard = 24;
      try { while (this.acc >= TICK && guard--) { this.sim.step(); this.acc -= TICK; } } catch (e) { this.recover(e); }
      if (guard < 0) this.acc = 0;
    }
    if (this.onSave && this.sim.checkpoint !== this.saved) this.onSave((this.saved = this.sim.checkpoint));
    const ev = this.sim.drain(), s = this.sim.snapshot(), meta = { sp: this.speed, pz: this.paused, aw: this.away };
    this.onFrame(s, ev, meta, Math.max(TICK, dt));
    if (this.link) { this.out.push(...ev); if (++this.n % 2 === 0) { this.link.send({ t: 'snap', s, ev: this.out, m: meta }); this.out = []; } }
  }
  // A bug in the rules must not end the evening: go back to the start of the wave.
  recover(e) {
    console.error(e); this.acc = 0; const back = ++this.faults <= 3 && Sim.restore(this.sim.checkpoint);
    if (back) { this.sim = back; this.sim.ev('retry'); } else this.paused = 'a fault';
    this.onTrouble?.(!!back);
  }
  run(pi, c) {
    if (!c || typeof c !== 'object') return false;
    if (c.c === 'speed') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1; return true; }
    if (c.c === 'pause') { this.paused = this.paused ? null : this.sim.s.players[pi].name; return true; }
    if (c.c === 'retry') return this.sim.retryWave();
    // Two seconds on the clock, whatever the game speed.
    if (c.c === 'oath') c = { c: 'oath', x: c.x, z: c.z, win: OATH.window * this.speed };
    try { return this.sim.cmd(pi, c); } catch (e) { this.recover(e); return false; }
  }
  send(c) { return this.run(0, c); }
  remote(c) { return this.run(1, c); }
  setAway(v, forever) { this.away = v && !forever; const p = this.sim.s.players[1]; if (p) p.gone = v; }
  end() { this.stop(); }
}

export class GuestSession {
  constructor({ link, onFrame }) { this.me = 1; this.link = link; this.onFrame = onFrame; this.last = performance.now(); this.gap = 0.07; }
  receive(m) {
    const now = performance.now(), g = Math.min(0.3, (now - this.last) / 1000); this.last = now; this.gap += (g - this.gap) * 0.15;
    this.onFrame(m.s, Array.isArray(m.ev) ? m.ev : [], m.m || {}, Math.max(0.05, this.gap * 1.25));
  }
  send(c) { this.link.send({ t: 'cmd', c }); return true; }
  end() {}
}
