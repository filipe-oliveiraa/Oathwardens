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
    const rv = c.createConvolver(); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev = c.createGain(); this.rev.connect(rv).connect(rg).connect(this.mus);
    this.beat = 0; this.next = c.currentTime + 0.3; this.timer = setInterval(() => this.music(), 200);
  }
  volume() { if (!this.c) return; this.master.gain.value = this.set.sound; this.mus.gain.value = this.set.music * 0.5; }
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
      wave: () => { [98, 147, 196].forEach((f) => T(f, f * 1.005, 1.3, 'sawtooth', 0.09)); T(294, 294, 0.9, 'sawtooth', 0.05, 0.35); }, clear: () => [523, 659, 784].forEach((f, i) => T(f, f, 0.45, 'triangle', 0.13, i * 0.09)),
      won: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => T(f, f, 0.8, 'triangle', 0.17, i * 0.16)), lost: () => [330, 294, 247, 165].forEach((f, i) => T(f, f * 0.98, 0.9, 'sawtooth', 0.09, i * 0.28)),
      click: () => T(620, 480, 0.05, 'triangle', 0.09), no: () => { T(190, 150, 0.12, 'square', 0.06); },
    }[n] || (() => {}))();
  }
  // A slow modal tune: low drone, plucked notes, and a drum while a wave is on.
  music() {
    const c = this.c; if (c.state !== 'running') return; if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.1;
    while (this.next < c.currentTime + 0.5) {
      const w = this.next - c.currentTime, b = this.beat++, bar = Math.floor(b / 8) % 8, root = [110, 110, 98, 98, 130.8, 130.8, 98, 82.4][bar], sc = [1, 1.125, 1.2, 1.5, 1.667, 2, 2.25, 2.4, 3];
      const note = (f, d, v, ty) => this.tone(f, f, d, ty, v, Math.max(0, w), this.rev), dry = (f, d, v, ty) => this.tone(f, f, d, ty, v, Math.max(0, w), this.mus);
      if (b % 8 === 0) { dry(root, 3.4, 0.17, 'triangle'); dry(root * 1.5, 3.2, 0.07, 'sine'); note(root * 2, 3, 0.05, 'sawtooth'); }
      if (Math.sin(b * 12.9 + bar) > -0.1) note(root * 2 * sc[Math.floor(Math.abs(Math.sin(b * 7.3)) * sc.length)], 0.9, 0.11, 'triangle');
      if (this.battle) { if (b % 4 === 0) this.tone(72, 38, 0.24, 'sine', 0.5, Math.max(0, w), this.mus); if (b % 8 === 6 || b % 8 === 3) this.tone(110, 60, 0.13, 'sine', 0.26, Math.max(0, w), this.mus); }
      this.next += this.battle ? 0.27 : 0.4;
    }
  }
}
