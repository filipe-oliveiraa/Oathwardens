// Particles, rings, projectiles and screen shake. Everything is pooled.
import * as THREE from 'three';

const MAX = 3200;
export class FX {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 4); this.size = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { scale: { value: 600 } },
      vertexShader: 'attribute vec4 color; attribute float size; uniform float scale; varying vec4 c; void main(){ c=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/-m.z; gl_Position=projectionMatrix*m; }',
      // color.a < 0 means additive light; otherwise a normal puff.
      fragmentShader: 'varying vec4 c; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,r)*abs(c.a); if(a<.01) discard; gl_FragColor=vec4(c.rgb*a, c.a<0.?0.:a);\n#include <colorspace_fragment>\n}',
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    this.ps = []; this.scene = scene; this.trauma = 0; this.shakeScale = 1; this.time = 0;
    this.rings = Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false; m.renderOrder = 3; scene.add(m); return { m, t: 1, d: 1 };
    });
    this.flights = [];
  }
  p(x, y, z, vx, vy, vz, o) {
    if (this.ps.length >= MAX) this.ps.shift();
    this.ps.push({ x, y, z, vx, vy, vz, t: 0, life: o.life, s0: o.size, s1: o.end ?? 0, c: o.c, a: o.a ?? 1, add: o.add, g: o.g || 0, drag: o.drag || 0 });
  }
  burst(x, y, z, n, o) {
    const c = new THREE.Color(o.color), c2 = new THREE.Color(o.color2 || o.color), k = o.glow || 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = Math.random(), sp = o.speed * (0.4 + Math.random() * 0.6), r = (o.spread || 0) * Math.sqrt(Math.random()), q = new THREE.Color().lerpColors(c, c2, Math.random());
      this.p(x + Math.cos(a) * r, y + Math.random() * (o.h || 0), z + Math.sin(a) * r, Math.cos(a) * sp, (o.up || 0) + u * sp * (o.lift ?? 0.8), Math.sin(a) * sp,
        { life: o.life * (0.6 + Math.random() * 0.4), size: o.size * (0.6 + Math.random() * 0.6), end: o.end, c: [q.r * k, q.g * k, q.b * k], a: o.alpha, add: o.add, g: o.g, drag: o.drag });
    }
  }
  bolt(a, b, color = [1.0, 1.3, 2.4], w = 0.34) {
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(6, Math.min(40, Math.round(d * 6)));
    let ox = 0, oy = 0, oz = 0;
    for (let i = 0; i <= n; i++) {
      const k = i / n, f = Math.sin(k * Math.PI);
      if (i % 3 === 0) { ox = (Math.random() - 0.5) * 0.7 * f; oy = (Math.random() - 0.5) * 0.6 * f; oz = (Math.random() - 0.5) * 0.7 * f; }
      const j = (i % 3) / 3;
      this.p(a.x + (b.x - a.x) * k + ox * (1 - j * 0.5), a.y + (b.y - a.y) * k + oy * (1 - j * 0.5), a.z + (b.z - a.z) * k + oz * (1 - j * 0.5), 0, 0, 0, { life: 0.2, size: w, end: 0.05, c: color, add: 1 });
    }
  }
  ring(x, z, r, color, d = 0.45, y = 0.12) {
    const q = this.rings.reduce((a, b) => (b.t / b.d > a.t / a.d ? b : a));
    q.t = 0; q.d = d; q.r = r; q.m.visible = true; q.m.position.set(x, y, z); q.m.material.color.set(color);
  }
  // from, to: functions or points. The shot follows a moving target.
  fly(mesh, from, to, dur, arc, trail, done) { this.scene.add(mesh); this.flights.push({ mesh, from, to, dur: Math.max(0.05, dur), arc, trail, done, t: 0 }); }
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  update(dt) {
    this.time += dt;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur), b = typeof f.to === 'function' ? f.to() || f.last : f.to;
      f.last = b;
      if (b) {
        const ox = f.mesh.position.x, oy = f.mesh.position.y, oz = f.mesh.position.z;
        f.mesh.position.set(f.from.x + (b.x - f.from.x) * k, f.from.y + (b.y - f.from.y) * k + Math.sin(k * Math.PI) * f.arc, f.from.z + (b.z - f.from.z) * k);
        if (f.t > dt) f.mesh.lookAt(2 * f.mesh.position.x - ox, 2 * f.mesh.position.y - oy, 2 * f.mesh.position.z - oz);
        if (f.trail) f.trail(f.mesh.position);
      }
      if (k >= 1 || !b) { this.scene.remove(f.mesh); this.flights.splice(i, 1); if (b && f.done) f.done(b); }
    }
    for (const r of this.rings) if (r.m.visible) {
      r.t += dt; const k = r.t / r.d;
      if (k >= 1) { r.m.visible = false; continue; }
      const e = 1 - (1 - k) ** 3, s = r.r * (0.25 + 0.75 * e); r.m.scale.set(s, 1, s); r.m.material.opacity = (1 - k) * 0.85;
    }
    let n = 0;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i]; p.t += dt;
      if (p.t >= p.life) continue;
      const k = p.t / p.life, dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.g * dt;
      p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      const a = p.a * (1 - k * k);
      this.col[n * 4] = p.c[0]; this.col[n * 4 + 1] = p.c[1]; this.col[n * 4 + 2] = p.c[2]; this.col[n * 4 + 3] = p.add ? -a : a;
      this.size[n] = p.s0 + (p.s1 - p.s0) * k;
      this.ps[n++] = p;
    }
    this.ps.length = n;
    const g = this.points.geometry; g.setDrawRange(0, n);
    for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true;
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
  }
  clear() { for (const f of this.flights) this.scene.remove(f.mesh); this.flights = []; this.ps.length = 0; }
  shakeOffset(out) {
    const s = this.trauma ** 2 * this.shakeScale * 0.55, t = this.time * 30;
    return out.set(Math.sin(t * 1.7) * s, Math.sin(t * 2.3) * s * 0.6, Math.sin(t * 1.1) * s);
  }
}
