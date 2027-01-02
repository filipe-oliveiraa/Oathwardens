// All sound is synthesised, so the game ships with no audio files.
export class Audio {
  constructor(settings) { this.set = settings; this.last = {}; }
  unlock() {
    if (this.c) { this.c.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.c = new C()); this.master = c.createGain(); const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master); this.mus = c.createGain(); this.mus.connect(this.master); this.volume();
    const b = (this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < len; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    const rv = c.createConvolver(); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.22; this.rev = c.createGain(); this.rev.connect(rv).connect(rg).connect(this.mus);
    this.score = c.createGain(); this.score.gain.value = 0.62; this.score.connect(this.mus); this.next = c.currentTime + 0.2; this.timer = setInterval(() => this.music(), 200);
  }
  volume() { if (!this.c) return; this.master.gain.value = this.set.sound; this.mus.gain.setTargetAtTime(this.set.mute ? 0 : this.set.music, this.c.currentTime, 0.05); }
  tone(f, f2, d, type, v, when = 0, out) {
    const c = this.c, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out || this.out); o.start(t); o.stop(t + d + 0.02);
  }
  hiss(f, f2, d, v, q = 1, type = 'lowpass', when = 0) {
    const c = this.c, t = c.currentTime + when, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 0.8); s.stop(t + d + 0.02);
  }
  play(n, x = 0, v = 1) {
    if (!this.c || this.set.sound <= 0) return;
    const now = this.c.currentTime, gap = { arrow: 0.05, hit: 0.07, die: 0.05, boom: 0.06, bolt: 0.06, splash: 0.08, slam: 0.07, steam: 0.3, coin: 0.05 }[n] || 0.03;
    if (now - (this.last[n] || -1) < gap) return; this.last[n] = now;
    const pan = this.c.createStereoPanner(); pan.pan.value = Math.max(-0.7, Math.min(0.7, x / 24)); const g = this.c.createGain(); g.gain.value = v; g.connect(pan).connect(this.sfx); this.out = g;
    const r = 0.92 + Math.random() * 0.16, T = (...a) => this.tone(...a), H = (...a) => this.hiss(...a);
    ({
      arrow: () => { H(3800 * r, 900, 0.07, 0.1, 2, 'bandpass'); T(420 * r, 180, 0.06, 'triangle', 0.07); },
      hit: () => { H(2600, 500, 0.09, 0.22); T(210 * r, 90, 0.08, 'square', 0.06); },
      boom: () => { H(1300 * r, 90, 0.32, 0.42); T(150 * r, 42, 0.26, 'sine', 0.35); },
      bigboom: () => { H(1900, 60, 0.8, 0.65); T(120, 30, 0.7, 'sine', 0.6); H(5000, 900, 0.16, 0.2); },
      inferno: () => { H(500, 2400, 0.5, 0.35, 1, 'bandpass'); T(90, 50, 0.5, 'sawtooth', 0.14); },
      bolt: () => { H(6500 * r, 1300, 0.12, 0.26, 1, 'highpass'); T(1500 * r, 130, 0.11, 'sawtooth', 0.07); },
      zapfield: () => { for (let i = 0; i < 5; i++) { H(5200, 1600, 0.06, 0.24, 2, 'bandpass', i * 0.055); } T(95, 75, 0.5, 'sawtooth', 0.12); },
      splash: () => { H(900 * r, 2600, 0.14, 0.22, 1.5, 'bandpass'); H(2400, 500, 0.25, 0.14, 1, 'bandpass', 0.05); },
      rain: () => H(2600, 1900, 1.4, 0.24, 0.6, 'bandpass'), steam: () => H(3600, 5200, 0.7, 0.14, 0.7, 'highpass'),
      ice: () => { [1560, 2090, 2790, 3330].forEach((f, i) => T(f * r, f * 0.97, 0.35, 'sine', 0.09, i * 0.03)); H(7000, 3000, 0.18, 0.13, 1, 'highpass'); },
      slam: () => { T(95 * r, 34, 0.28, 'sine', 0.7); H(480, 80, 0.22, 0.42); },
      break: () => { [900, 1370, 1810].forEach((f) => T(f * r, f * 0.8, 0.16, 'square', 0.035)); H(4200, 1400, 0.14, 0.15, 1, 'bandpass'); },
      die: () => { T(330 * r, 95, 0.16, 'triangle', 0.13); H(900, 220, 0.12, 0.13); },
      bossdie: () => { T(75, 24, 1.7, 'sine', 0.8); H(1500, 40, 1.8, 0.6); [262, 330, 392, 523].forEach((f, i) => T(f, f, 1.2, 'triangle', 0.13, 0.3 + i * 0.13)); },
      bell: () => { [110, 221, 277, 331, 444].forEach((f, i) => T(f, f * 0.995, 2.4 - i * 0.3, 'sine', 0.26 / (1 + i * 0.5))); }, bellup: () => T(70, 150, 1.3, 'sawtooth', 0.1),
      cast: () => { T(330, 760, 0.2, 'triangle', 0.11); H(1200, 4200, 0.2, 0.09, 2, 'bandpass'); }, rally: () => [294, 370, 440, 587].forEach((f, i) => T(f, f, 0.38, 'sawtooth', 0.055, i * 0.07)),
      build: () => { T(170, 75, 0.16, 'sine', 0.5); H(1500, 300, 0.12, 0.25); T(520, 520, 0.16, 'triangle', 0.08, 0.07); },
      up: () => [392, 523, 659].forEach((f, i) => T(f, f, 0.26, 'triangle', 0.13, i * 0.06)), up3: () => [392, 523, 659, 784, 1047].forEach((f, i) => T(f, f, 0.6, 'triangle', 0.14, i * 0.08)),
      coin: () => { T(1180, 1180, 0.07, 'square', 0.035); T(1570, 1570, 0.16, 'square', 0.035, 0.06); }, ping: () => { T(880, 880, 0.14, 'sine', 0.2); T(1320, 1320, 0.25, 'sine', 0.2, 0.11); },
      bond: () => [659, 831, 988, 1319].forEach((f, i) => T(f, f, 0.5, 'sine', 0.13, i * 0.05)), leak: () => { T(200, 62, 0.45, 'sawtooth', 0.22); T(211, 66, 0.45, 'sawtooth', 0.18); },
      vow: () => { [392, 494, 587].forEach((f, i) => T(f, f, 1.1, 'triangle', 0.14, i * 0.07)); T(98, 98, 1.3, 'sine', 0.3); },
      pact: () => { T(70, 26, 2, 'sine', 0.85); H(2600, 50, 1.9, 0.6); [196, 294, 392, 494, 587, 784].forEach((f, i) => T(f, f, 1.7, 'triangle', 0.12, 0.05 + i * 0.05)); },
      wave: () => { [98, 147, 196].forEach((f) => T(f, f * 1.005, 1.3, 'sawtooth', 0.09)); T(294, 294, 0.9, 'sawtooth', 0.05, 0.35); }, clear: () => [523, 659, 784].forEach((f, i) => T(f, f, 0.45, 'triangle', 0.13, i * 0.09)),
      won: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => T(f, f, 0.8, 'triangle', 0.17, i * 0.16)), lost: () => [330, 294, 247, 165].forEach((f, i) => T(f, f * 0.98, 0.9, 'sawtooth', 0.09, i * 0.28)),
      click: () => T(620, 480, 0.05, 'triangle', 0.09), no: () => { T(190, 150, 0.12, 'square', 0.06); },
    }[n] || (() => {}))();
  }
  // ---------------------------------------------------------------- the score
  // Original music in D minor, written as data below and played by synthesised strings, choir, lute
  // and war drums. Three pieces: preparing, battle and boss. They change on the next bar.
  note(n) { return 440 * 2 ** ((n - 69) / 12); }
  // One instrument note. o: type, attack, release, low-pass cutoff, detune in cents, vibrato, pan, reverb.
  ins(n, t, d, v, o) {
    const c = this.c, f = this.note(n), g = c.createGain(), lp = c.createBiquadFilter(), p = c.createStereoPanner(), a = o.a ?? 0.01, r = o.r ?? 0.1;
    lp.type = 'lowpass'; lp.Q.value = o.q ?? 0.6; lp.frequency.setValueAtTime(o.lp * (o.bite || 1), t); lp.frequency.exponentialRampToValueAtTime(o.lp, t + Math.min(d, 0.18));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); if (o.pluck) g.gain.exponentialRampToValueAtTime(0.0008, t + d + r); else { g.gain.setValueAtTime(v, Math.max(t + a, t + d)); g.gain.linearRampToValueAtTime(0, t + d + r); }
    p.pan.value = o.pan || 0; lp.connect(g).connect(p); p.connect(this.score); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; p.connect(w).connect(this.rev); }
    for (const det of o.det || [0]) { const s = c.createOscillator(); s.type = o.type || 'sawtooth'; s.frequency.value = f; s.detune.value = det; s.connect(lp); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.3; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib, t + Math.min(0.5, d)); l.connect(lg).connect(s.detune); l.start(t); l.stop(t + d + r + 0.05); } s.start(t); s.stop(t + d + r + 0.05); }
  }
  // Ah: two saws through vowel-shaped filters.
  choir(n, t, d, v, pan) {
    const c = this.c, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.35); g.gain.setValueAtTime(v, t + Math.max(0.36, d - 0.1)); g.gain.linearRampToValueAtTime(0, t + d + 0.5);
    g.connect(p); p.connect(this.score); p.connect(this.rev);
    for (const [ff, q, k] of [[640, 5, 1], [1080, 7, 0.55], [2600, 9, 0.16]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; bg.gain.value = k * 3; for (const det of [-9, 7]) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = this.note(n); s.detune.value = det; s.connect(b); s.start(t); s.stop(t + d + 0.6); } b.connect(bg).connect(g); }
  }
  drum(t, v, f = 62, d = 0.42) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), s = c.createBufferSource(), b = c.createBiquadFilter(), h = c.createGain(); o.frequency.setValueAtTime(f * 2.1, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(this.score); g.connect(this.rev); o.start(t); o.stop(t + d + 0.05);
    s.buffer = this.noise; b.type = 'lowpass'; b.frequency.value = f * 14; h.gain.setValueAtTime(v * 0.5, t); h.gain.exponentialRampToValueAtTime(0.0008, t + 0.07); s.connect(b).connect(h).connect(this.score); s.start(t, Math.random() * 0.8); s.stop(t + 0.1);
  }
  music() {
    const c = this.c; if (c.state !== 'running') return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.1;
    if (this.set.music <= 0 || this.set.mute) return;
    while (this.next < c.currentTime + 1.3) {
      const mood = this.battle ? (this.boss ? 'boss' : 'battle') : 'calm'; if (mood !== this.mood) { this.mood = mood; this.bar = 0; }
      this.next += mood === 'calm' ? this.calm(this.next, this.bar++) : this.battlePiece(this.next, this.bar++, mood === 'boss');
    }
  }
  calm(t, b) {
    const e = 0.33, bar = e * 6, ch = CALM[b % CALM.length]; // a slow dance in three
    this.ins(ch[0] - 12, t, bar * 0.95, 0.08, CELLO); ch.slice(1).forEach((n, i) => this.ins(n, t, bar * 0.9, 0.035, { ...PAD, pan: i * 0.5 - 0.5 }));
    [0, 1, 2, 3, 2, 1].forEach((k, i) => this.ins((k ? ch[k] : ch[0]) + 12, t + i * e + (i % 2) * 0.012, 0.5, i ? 0.11 : 0.15, LUTE));
    if (b % 16 >= 4) for (const [at, n, d] of CALM_TUNE[(b - 4) % 12] || []) this.ins(n, t + at * e, d * e * 0.95, 0.11, FLUTE);
    return bar;
  }
  battlePiece(t, b, boss) {
    const e = boss ? 0.19 : 0.212, bar = e * 8, P = boss ? BOSS : BATTLE, [root, third, fifth] = P[b % P.length], sec = Math.floor(b / 8) % 4, k = Math.min(1, 0.7 + b * 0.05);
    // Driving low strings
    [0, 0, 12, 0, 7, 0, 12, 7].forEach((o, i) => { const v = (i === 0 ? 0.085 : i % 4 === 0 ? 0.068 : 0.05) * k; this.ins(root + o, t + i * e, e * 0.55, v, SPIC); if (i % 2 === 0) this.ins(root - 12, t + i * e, e * 0.6, v * 0.5, BASS); });
    // War drums
    for (const [at, v] of boss ? [[0, 0.5], [1.5, 0.25], [3, 0.4], [4, 0.36], [5.5, 0.25], [6, 0.4], [7, 0.3]] : [[0, 0.42], [3, 0.3], [4, 0.24], [6, 0.36]]) this.drum(t + at * e, v * k, boss ? 52 : 60);
    if (b % 4 === 3) for (let i = 0; i < 6; i++) this.drum(t + (5 + i * 0.5) * e, 0.12 + i * 0.045, 96, 0.16);
    for (let i = 0; i < 8; i++) if (i % 2) this.drum(t + i * e, 0.07, 150, 0.07);
    // Choir on the second half of the piece, and always for a boss
    if (boss || sec >= 1) [root + 24, third + 24, fifth + 12].forEach((n, i) => this.choir(n, t, bar, (boss ? 0.1 : 0.075), i * 0.6 - 0.6));
    // The tune: horns first, then strings above them
    const T = (boss ? BOSS_TUNE : BATTLE_TUNE)[b % 8] || [];
    if (boss || sec === 1 || sec === 3) for (const [at, n, d] of T) this.ins(n - 12, t + at * e, d * e * 0.92, 0.15, HORN);
    if (sec >= 2) for (const [at, n, d] of T) this.ins(n, t + at * e, d * e * 0.95, 0.085, VIOLIN);
    if (boss && b % 4 === 0) [38, 50, 57, 62].forEach((n, i) => this.ins(n + 12, t, 3, 0.09 / (1 + i), BELL));
    return bar;
  }
}

const CELLO = { lp: 620, a: 0.25, r: 0.4, det: [-5, 5], vib: 6, wet: 0.5 }, PAD = { lp: 900, a: 0.6, r: 0.8, det: [-8, 8], wet: 0.6 }, LUTE = { type: 'triangle', lp: 2600, bite: 1.6, pluck: 1, r: 0.5, wet: 0.35, pan: -0.2 };
const FLUTE = { type: 'triangle', lp: 2200, a: 0.07, r: 0.15, vib: 14, wet: 0.7, pan: 0.25 }, SPIC = { lp: 1900, bite: 1.8, a: 0.006, r: 0.07, det: [-7, 6], wet: 0.18, pan: -0.25 }, BASS = { lp: 360, a: 0.008, r: 0.08, wet: 0.1 };
const HORN = { lp: 1500, bite: 1.7, a: 0.05, r: 0.14, det: [-4, 5], vib: 5, wet: 0.45, pan: 0.2 }, VIOLIN = { lp: 3200, a: 0.06, r: 0.14, det: [-8, 0, 8], vib: 15, wet: 0.5, pan: -0.3 }, BELL = { type: 'sine', lp: 4000, a: 0.004, r: 0.6, pluck: 1, wet: 0.8 };
// Chords as [bass, low to high]. 50 is D3.
const CALM = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 60], [43, 50, 58, 62], [50, 57, 62, 65], [45, 52, 57, 61], [50, 57, 62, 65]];
// Tunes as [step, note, length] for each bar.
const CALM_TUNE = [[[0, 69, 3], [3, 74, 2], [5, 72, 1]], [[0, 70, 4], [4, 69, 2]], [[0, 67, 3], [3, 72, 2], [5, 71, 1]], [[0, 69, 6]], [[0, 74, 3], [3, 70, 3]], [[0, 69, 2], [2, 65, 2], [4, 67, 2]], [[0, 64, 4], [4, 61, 2]], [[0, 62, 6]], [], [], [[3, 69, 3]], [[0, 74, 5]]];
const BATTLE = [[38, 41, 45], [38, 41, 45], [34, 38, 41], [36, 40, 43], [38, 41, 45], [43, 46, 50], [34, 38, 41], [33, 37, 40]], BOSS = [[38, 41, 45], [39, 43, 46], [38, 41, 45], [36, 39, 43], [34, 38, 41], [39, 43, 46], [43, 46, 50], [33, 37, 40]];
const BATTLE_TUNE = [[[0, 74, 3], [3, 76, 1], [4, 77, 3], [7, 76, 1]], [[0, 74, 4], [4, 69, 4]], [[0, 70, 3], [3, 72, 1], [4, 74, 4]], [[0, 72, 3], [3, 74, 1], [4, 76, 4]], [[0, 77, 3], [3, 79, 1], [4, 81, 4]], [[0, 79, 3], [3, 77, 1], [4, 74, 4]], [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 72, 2]], [[0, 73, 6], [6, 69, 2]]];
const BOSS_TUNE = [[[0, 74, 6], [6, 77, 2]], [[0, 75, 8]], [[0, 74, 4], [4, 69, 4]], [[0, 72, 6], [6, 75, 2]], [[0, 74, 4], [4, 77, 4]], [[0, 79, 6], [6, 75, 2]], [[0, 82, 4], [4, 79, 4]], [[0, 81, 4], [4, 73, 4]]];
