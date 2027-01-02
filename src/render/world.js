import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PATH, PATH_LEN, BLOCKERS, BOUNDS, CELL_POS, pathPos, distToPath } from '../sim/map.js';
import { ENEMIES, ENEMY_KEYS, TOWER_KEYS, HEROES, towerStats, FOG } from '../sim/data.js';
import { PROPS, GLOWS, towerModel } from './models.js';
import { Actors, TALL, STRIDE } from './actors.js';
import { makeSurface } from './surface.js';
import { FX } from './fx.js';

export const PLAYER_COLORS = ['#ffb347', '#5fe0d0'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const now0 = (w) => w.time;
// The light changes with the twist of the wave.
const MOODS = { none: { sky: '#cfd8ff', sun: '#ffc890', fog: '#4a6478' }, blood: { sky: '#d6b4c4', sun: '#ff9c7c', fog: '#6a2836' }, fog: { sky: '#b4c8dc', sun: '#e6d2c0', fog: '#5c7484' }, ward: { sky: '#c9b0ff', sun: '#d9a8ff', fog: '#54407a' }, plate: { sky: '#dfe3e8', sun: '#ffe0b0', fog: '#565f6c' } };
const hash = (n) => { const s = Math.sin(n * 91.7) * 4375.85; return s - Math.floor(s); };
const MAXE = 220, UP = V(0, 1, 0);

export class World {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#22383f');
    this.scene.fog = new THREE.Fog('#4a6478', 62, 105);
    this.cam = new THREE.PerspectiveCamera(30, 1, 1, 200);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.02 });
    this.glow = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.0 });
    this.shine = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.35 });
    this.shine.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb*vColor.rgb*1.15;'); };
    this.scene.add((this.sky = new THREE.HemisphereLight('#cfd8ff', '#2f5a58', 1.5)));
    const sun = (this.sun = new THREE.DirectionalLight('#ffc890', 2.9));
    sun.position.set(-16, 26, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 70 });
    this.scene.add(sun);
    this.fx = new FX(this.scene);
    this.surface = makeSurface(); this.scene.add(this.surface.mesh);
    this.buildGround(); this.buildProps(); this.buildActors();
    // Shared by every tower and hero, so building and selling never fills graphics memory.
    const ring = (a, b, n) => new THREE.RingGeometry(a, b, n).rotateX(-Math.PI / 2);
    this.ringGeo = [[ring(0.86, 0.98, 40), ring(0.86, 0.98, 6)], [ring(0.52, 0.64, 32), ring(0.52, 0.64, 6)]];
    this.ringMat = PLAYER_COLORS.map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false })); this.pool = {}; this.spare = [];
    this.time = 0; this.freeze = 0; this.zoom = 1; this.pan = V(0, 0, 0);
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 0.92);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.resize();
    addEventListener('resize', () => this.resize());
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost?.(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.onLost?.(false); });
  }

  // ------------------------------------------------------------ scenery
  buildGround() {
    const W = 2048, H = 1280, S = 32, canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, c = canvas(), lit = canvas();
    const g = c.getContext('2d'), l = lit.getContext('2d'), X = (x) => W / 2 + x * S, Z = (z) => H / 2 + z * S;
    let seed = 7; const R = () => hash(seed++);
    g.fillStyle = '#48705a'; g.fillRect(0, 0, W, H); l.fillStyle = '#000'; l.fillRect(0, 0, W, H);
    const blob = (x, y, r, col, a, q = g) => { const k = q.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, col); k.addColorStop(1, 'transparent'); q.globalAlpha = a; q.fillStyle = k; q.fillRect(x - r, y - r, r * 2, r * 2); q.globalAlpha = 1; };
    for (let i = 0; i < 280; i++) blob(R() * W, R() * H, 60 + R() * 170, ['#5c8a5e', '#2f5f58', '#6b9a62', '#35584f', '#6d5c8c', '#4a7d78'][Math.floor(R() * 6)], 0.3);
    for (let i = 0; i < 15000; i++) { g.strokeStyle = ['#6fa577', '#3d7060', '#8ab57c', '#345f52'][i % 4]; g.globalAlpha = 0.32; const x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 6 - 3, y - 4 - R() * 7); g.stroke(); }
    g.globalAlpha = 1;
    // Glowing moss, in clusters
    for (let i = 0; i < 70; i++) { const x = R() * W, y = R() * H, col = R() > 0.4 ? '#39e0c4' : '#9b7bff'; if (distToPath((x - W / 2) / S, (y - H / 2) / S) < 1.7) continue; blob(x, y, 34, col, 0.22, l); for (let k = 0; k < 12; k++) { l.fillStyle = col; l.globalAlpha = 0.9; l.beginPath(); l.arc(x + (R() - 0.5) * 52, y + (R() - 0.5) * 40, 0.8 + R() * 1.5, 0, 7); l.fill(); } l.globalAlpha = 1; }
    const road = (w, col, jitter = 0) => { g.strokeStyle = col; g.lineWidth = w * S; g.lineJoin = g.lineCap = 'round'; g.beginPath(); PATH.forEach((p, i) => { const jx = jitter * (hash(i * 3.3) - 0.5), jz = jitter * (hash(i * 5.1) - 0.5); g[i ? 'lineTo' : 'moveTo'](X(p[0] + jx), Z(p[1] + jz)); }); g.stroke(); };
    g.globalAlpha = 0.4; road(3.6, '#1f3a3a', 0.3); g.globalAlpha = 0.8; road(2.9, '#4b4452', 0.3); g.globalAlpha = 1; road(2.45, '#8b8079', 0.16);
    PATH.forEach((p, i) => {
      if (i % 2) return;
      for (let j = 0; j < 4; j++) {
        const q = PATH[Math.min(PATH.length - 1, i + 1)], a = Math.atan2(q[1] - p[1], q[0] - p[0]), o = (j - 1.5) * 0.56 + (R() - 0.5) * 0.2;
        g.save(); g.translate(X(p[0] - Math.sin(a) * o), Z(p[1] + Math.cos(a) * o)); g.rotate(a + R() * 0.5 - 0.25);
        const w = 5.5 + R() * 2.5, h = 6 + R() * 2;
        g.fillStyle = 'rgba(40,34,50,.5)'; g.beginPath(); g.ellipse(1, 2, w, h, 0, 0, 7); g.fill();
        g.fillStyle = ['#b7aca3', '#a59a94', '#c6bdb2', '#9b919a'][Math.floor(R() * 4)]; g.beginPath(); g.ellipse(0, 0, w - 0.6, h - 0.6, 0, 0, 7); g.fill(); g.restore();
      }
    });
    // Old rune circles set into the road
    for (let d = 34; d < PATH.length - 30; d += 78) {
      const p = PATH[d]; l.save(); l.translate(X(p[0]), Z(p[1])); l.strokeStyle = '#4de8ff'; l.lineWidth = 1.6; l.globalAlpha = 0.75;
      for (const r of [29, 21]) { l.beginPath(); l.arc(0, 0, r, 0, 7); l.stroke(); }
      for (let k = 0; k < 8; k++) { l.rotate(Math.PI / 4); l.beginPath(); l.moveTo(22, 0); l.lineTo(28, (hash(d + k) - 0.5) * 9); l.moveTo(25, -3); l.lineTo(25, 3); l.stroke(); }
      const n = 3 + (d % 3); l.beginPath(); for (let k = 0; k <= n; k++) l.lineTo(Math.cos((k / n) * 6.283) * 19, Math.sin((k / n) * 6.283) * 19); l.stroke(); l.restore();
    }
    // Fade the edges into the plain ground around it, so no seam shows.
    for (const [x0, y0, x1, y1] of [[0, 0, 150, 0], [W, 0, W - 150, 0], [0, 0, 0, 150], [0, H, 0, H - 150]]) for (const [q, col] of [[g, '#3f6654'], [l, '#000000']]) { const k = q.createLinearGradient(x0, y0, x1, y1); k.addColorStop(0, col); k.addColorStop(1, col + '00'); q.fillStyle = k; q.fillRect(0, 0, W, H); }
    const tex = (q) => { const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    this.ground = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 1, emissive: '#ffffff', emissiveMap: tex(lit), emissiveIntensity: 1 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 40).rotateX(-Math.PI / 2), this.ground); m.receiveShadow = true; this.scene.add(m);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3f6654', roughness: 1 })); far.position.y = -0.05; this.scene.add(far);
    // Mist that gathers outside the battlefield and never covers it
    this.clock = { value: 0 };
    const noise = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return ns(p)*.55+ns(p*2.1+3.)*.3+ns(p*4.3+7.)*.15;}';
    const shader = (frag, add, u = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { time: this.clock, ...u }, vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v=uv; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `uniform float time; uniform vec3 a, b; varying vec2 v; varying vec3 w; ${noise} void main(){ ${frag} \n#include <colorspace_fragment>\n }` });
    const pair = (a, b) => ({ a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } });
    for (const y of [0.5, 1.4]) { const mist = new THREE.Mesh(new THREE.PlaneGeometry(130, 90).rotateX(-Math.PI / 2), shader(`float e=max(abs(w.x)-22.5,(abs(w.z)-12.8)*1.2); float m=fb(w.xz*.16+vec2(time*.05,time*.02)); gl_FragColor=vec4(mix(a,b,m), smoothstep(-.5,7.,e)*smoothstep(.25,.75,m)*.45);`, false, pair('#6d7fb0', '#a7d8d8'))); mist.position.y = y; mist.renderOrder = 6; this.scene.add(mist); }
    this.swirl = (a, b) => shader('vec2 p=v*2.-1.; float r=length(p), t=atan(p.y,p.x); float tw=t+r*4.-time*.9; float s=fb(vec2(cos(tw),sin(tw))*1.5+vec2(r*2.,-time*.3))*.8+.5*sin(t*3.+r*9.-time*2.2)*.5; float k=smoothstep(1.,.72,r); gl_FragColor=vec4(mix(a,b,clamp(s+.25,0.,1.))*(1.+1.3*smoothstep(.5,.9,s)+.9*smoothstep(.45,0.,r)), k*.93);', false, pair(a, b));
    this.shaft = shader('float k=smoothstep(0.,.35,v.x)*smoothstep(1.,.65,v.x)*smoothstep(0.,.25,v.y)*smoothstep(1.,.5,v.y); k*=smoothstep(0.,5.,w.y); gl_FragColor=vec4(mix(a,b,v.y)*k*(.16+.06*sin(time*.6+w.x)),1.);', true, pair('#8fe0d8', '#ffd9a0'));
  }

  buildProps() {
    const put = { pine: [], oak: [], rock: [], pillar: [], fallen: [], stone: [], crystal: [], mushroom: [], rib: [], tuft: [], flower: [] }, add = (o) => { this.scene.add(o); return o; };
    let s = 400; const R = () => hash(s++);
    for (const [x, z, r, k] of BLOCKERS) {
      if (k === 'tree') put[R() > 0.45 ? 'oak' : 'pine'].push([x, z, 0.72 * r]);
      else if (k === 'pond') {
        this.pond = add(new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 40).rotateX(-Math.PI / 2), this.swirl('#0d5a7a', '#5ff5e0'))); this.pond.position.set(x, 0.05, z);
        for (let i = 0; i < 10; i++) { const a = i * 0.63 + R() * 0.3; put.rock.push([x + Math.cos(a) * r, z + Math.sin(a) * r, 0.28 + R() * 0.25]); }
      } else if (k === 'shrine') {
        this.shrine = add(new THREE.Group()); const m = new THREE.Mesh(PROPS.shrine(), this.mat); m.castShadow = m.receiveShadow = true;
        this.heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.62), new THREE.MeshStandardMaterial({ color: '#7df5dc', emissive: '#39d9bd', emissiveIntensity: 1.7, flatShading: true })); this.shrine.add(m, this.heart); this.shrine.position.set(x, 0, z);
      } else if (k === 'portal') {
        const q = add(new THREE.Group()), m = new THREE.Mesh(PROPS.portal(), this.mat), lit = new THREE.Mesh(GLOWS.portal(), this.shine), disc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 40).rotateY(Math.PI / 2), this.swirl('#3a1670', '#d08bff')); m.castShadow = true; disc.position.y = 1.95; disc.scale.y = 1.15; q.add(m, lit, disc); q.position.set(x, 0, z); q.rotation.y = -0.62;
      } else put[k].push([x, z, k === 'pillar' ? 0.95 : r]);
    }
    // Around the field: forest, ruins, and things that glow. Thinner at the front, so nothing hides the road.
    const free = (x, z) => Math.abs(x) > BOUNDS.x + 1.6 || z < -BOUNDS.z - 1.6 || z > BOUNDS.z + 3;
    for (let i = 0; i < 460; i++) { const x = (R() - 0.5) * 100, z = (R() - 0.5) * 68 - 6; if (!free(x, z) || Math.hypot(Math.abs(x) - 23, z + 1) < 4.4 || (z > 12 && R() > 0.4)) continue; const k = R(); put[k > 0.52 ? 'pine' : k > 0.17 ? 'oak' : k > 0.11 ? 'mushroom' : k > 0.07 ? 'crystal' : k > 0.035 ? 'stone' : 'fallen'].push([x, z, 0.85 + R() * 0.75]); }
    for (const [x, z] of [[-22.6, 8.4], [22.9, 7.8], [22.4, -10.6], [-22.8, -12]]) put.mushroom.push([x, z, 1.5]);
    for (const [x, z] of [[21.9, 4.2], [-22.3, 5.2], [-3.8, 12.3], [9.5, 12.4]]) put.crystal.push([x, z, 1.1]);
    put.rib.push([-30.5, 9.5, 0.9], [26.5, 12, 0.8]);
    for (let i = 0; i < 560; i++) { const x = (R() - 0.5) * 46, z = (R() - 0.5) * 28; if (distToPath(x, z) > 1.5 && !BLOCKERS.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + 0.2)) put[R() > 0.25 ? 'tuft' : 'flower'].push([x, z, 0.8 + R() * 0.8]); }
    const o = new THREE.Object3D(), tone = new THREE.Color();
    for (const k in put) for (const [geo, mat] of [[PROPS[k], this.mat], [GLOWS[k], this.shine]]) {
      if (!geo) continue; const im = add(new THREE.InstancedMesh(geo(), mat, put[k].length));
      put[k].forEach(([x, z, sc], i) => { o.position.set(x, 0, z); o.rotation.y = k === 'stone' || k === 'rib' ? (hash(i * 7.7) - 0.5) * 0.7 : hash(i * 7.7) * 6.28; o.scale.setScalar(sc); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, tone.setHSL(0, 0, 0.84 + hash(i * 3.1) * 0.16)); });
      im.castShadow = mat === this.mat && k !== 'tuft' && k !== 'flower'; im.receiveShadow = mat === this.mat;
    }
    // Two giant statues keep watch
    for (const [k, x, z, yaw] of [['oracle', -22.9, 1.2, 0.8], ['guardian', 22.8, -3, -0.8]]) { const a = add(new Actors(k, 1)); a.setMatrixAt(0, new THREE.Matrix4()); a.setColorAt(0, tone.set('#a9c4c4')); a.pose(0, 'move', 0); a.done(1); a.position.set(x, 0, z); a.rotation.y = yaw; a.scale.setScalar(3.1); }
    this.islands = [[-25, -12, 1.2], [26, -11.5, 1.4], [-27, 9, 1], [28, 5, 1.1], [3, -16, 1.5], [-12, -17, 1.1], [15, -18, 1.3]].map(([x, z, k], i) => { const m = add(new THREE.Mesh(PROPS.island(), this.mat)); m.castShadow = true; m.scale.setScalar(k); m.position.set(x, 5 + (i % 3), z); return m; });
    for (const [x, z, k] of [[-19, 3, 1], [-7, -9, 0.8], [7.6, 1, 0.9], [20, -6, 1.1]]) { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(4.5 * k, 20), this.shaft)); m.position.set(x, 7, z); m.rotation.set(-0.25, 0, -0.42); m.renderOrder = 7; }
  }

  buildActors() {
    this.em = {};
    for (const k of ENEMY_KEYS) {
      const im = new Actors(ENEMIES[k].model || k, ENEMIES[k].boss || ENEMIES[k].model ? 4 : MAXE);
      im.count = 0; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.em[k] = im; this.scene.add(im);
    }
    this.bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, toneMapped: false }), 1000);
    this.bars.frustumCulled = false; this.bars.renderOrder = 8; this.bars.count = 0; this.bars.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(this.bars);
    this.gone = new Map(); this.corpses = []; this.enemies = new Map(); this.towers = new Map(); this.heroes = [];
    const disc = (c, a) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: a, depthWrite: false, toneMapped: false })); m.renderOrder = 2; m.position.y = 0.09; m.visible = false; this.scene.add(m);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); rim.renderOrder = 2; m.add(rim); m.rim = rim; return m; };
    this.wall = new THREE.Mesh(GLOWS.wall(), this.shine); this.wall.visible = false; this.wall.castShadow = true; this.scene.add(this.wall);
    this.rangeDisc = disc('#fff3c4', 0.13); this.aimDisc = disc('#ff9a4d', 0.22); this.lostRim = disc('#ff6a5a', 0.1); this.reachDisc = disc('#ffffff', 0.05);
    this.ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, flatShading: true });
    this.ghost = new THREE.Group(); this.ghost.visible = false; this.ghost.add(new THREE.Mesh(undefined, this.ghostMat), new THREE.Mesh(undefined, this.ghostMat), new THREE.Mesh(undefined, this.ghostMat)); this.scene.add(this.ghost);
    this.shots = { arrow: new THREE.BoxGeometry(0.06, 0.06, 0.75), orb: new THREE.IcosahedronGeometry(0.2, 1) };
    this.shotMat = {}; for (const [k, c, e] of [['arrow', '#f4e6c0', 0.3], ['fire', '#ffb24d', 3], ['water', '#7fdcff', 0.8], ['ice', '#dffaff', 1], ['oil', '#2a2035', 0], ['poison', '#9fe83c', 0.7]]) this.shotMat[k] = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e });
  }

  // ------------------------------------------------------------ snapshots
  reset() {
    for (const t of this.towers.values()) { this.giveBack(t); this.scene.remove(t.g); }
    this.towers.clear(); this.enemies.clear(); this.gone.clear(); this.corpses = [];
    for (const h of this.heroes) this.scene.remove(h.g);
    this.heroes = []; this.snap = null; this.fx.clear();
  }
  apply(s, gap) {
    const now = this.time; this.snap = s;
    const seen = new Set();
    for (const [id, ti, d, hp, pa, ma, st] of s.e) {
      seen.add(id);
      let e = this.enemies.get(id);
      if (!e) { e = { id, k: ENEMY_KEYS[ti], shown: d, off: (hash(id) - 0.5) * 1.1, born: now, flash: 0, yaw: null, hp }; if (ENEMIES[e.k].boss) e.off = 0; this.enemies.set(id, e); }
      if (hp < e.hp - 0.004) e.flash = Math.min(1, e.flash + 0.3 + (e.hp - hp) * 2);
      Object.assign(e, { from: e.shown, to: d, t0: now, dur: gap, hp, pa, ma, st });
    }
    // Keep the fallen for a moment: their death event and late arrows still need to know where they were.
    for (const [id, e] of this.enemies) if (!seen.has(id)) { this.enemies.delete(id); e.left = now; this.gone.set(id, e); }
    for (const [id, e] of this.gone) if (now - e.left > 1) this.gone.delete(id);
    const ts = new Set();
    for (const a of s.t) {
      const [id, k, owner, x, z, u0, u1, , , , fl] = a; ts.add(id);
      let t = this.towers.get(id); const key = k + '-' + u0 + u1;
      if (!t || t.key !== key) {
        if (t) this.scene.remove(t.g);
        const old = t; t = { id, key, k: TOWER_KEYS[k], owner, x, z, pop: 0, kick: 0, yaw: old ? old.yaw : 0 };
        if (TOWER_KEYS[k] === 'golem') { const c = PATH.reduce((b, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? q : b)); t.face = Math.atan2(c[0] - x, c[1] - z); }
        const M = towerModel(t.k, u0, u1); t.def = M; t.tier = Math.max(u0, u1);
        t.g = new THREE.Group(); t.g.position.set(x, 0, z);
        const b = new THREE.Mesh(M.baseGeo, this.mat), lit = new THREE.Mesh(M.litGeo, this.shine), top = (t.top = M.actor ? this.borrow(M.actor) : new THREE.Mesh(M.topGeo, M.flame || M.float ? this.shine : this.mat));
        if (old) this.giveBack(old);
        b.castShadow = b.receiveShadow = top.castShadow = true; top.position.y = M.y; top.rotation.y = t.yaw;
        const ring = new THREE.Mesh(this.ringGeo[0][owner], this.ringMat[owner]); ring.position.y = 0.06;
        t.g.add(b, lit, top, ring); this.scene.add(t.g); this.towers.set(id, t);
      }
      t.fl = fl;
    }
    for (const [id, t] of this.towers) if (!ts.has(id)) { this.giveBack(t); this.scene.remove(t.g); this.towers.delete(id); }
    s.p.forEach((p, i) => {
      let h = this.heroes[i];
      if (!h || h.k !== p.h) {
        if (h) this.scene.remove(h.g);
        h = this.heroes[i] = { k: p.h, x: p.x, z: p.z, f: 0, lunge: 0, walk: 0 }; h.g = new THREE.Group();
        h.m = this.pool[p.h] ||= new Actors(p.h, 1); h.m.setMatrixAt(0, new THREE.Matrix4()); h.m.pose(0, 'idle', 0);
        const ring = new THREE.Mesh(this.ringGeo[1][i], this.ringMat[i]); ring.position.y = 0.1; ring.renderOrder = 4;
        h.g.add(h.m, ring); h.g.scale.setScalar(1.05); this.scene.add(h.g);
      }
      Object.assign(h, { fx: h.x, fz: h.z, tx: p.x, tz: p.z, tf: p.f, t0: now, dur: gap });
    });
  }

  // Animated towers reuse their figures, because a new one costs graphics memory.
  borrow(k) { const a = this.spare.pop() || new Actors(k, 1); a.setMatrixAt(0, new THREE.Matrix4()); return a; }
  giveBack(t) { if (t.def.actor && t.top) { t.top.removeFromParent(); this.spare.push(t.top); t.top = null; } }
  enemyPos(id) { const e = this.enemies.get(id) || this.gone.get(id); return e && e.px !== undefined ? V(e.px, e.py + 0.6 * ENEMIES[e.k].size, e.pz) : null; }
  muzzle(t) { return V(t.x, t.def.y + 0.25, t.z); }

  // ------------------------------------------------------------ events become effects
  event(e, audio, ui) {
    const fx = this.fx, [k, ...a] = e, calm = this.settings.calm;
    const tw = (id) => this.towers.get(id);
    switch (k) {
      case 'shot': { const t = tw(a[1]); if (!t) break; t.kick = 1; t.aim = a[2]; const m = new THREE.Mesh(this.shots.arrow, this.shotMat.arrow); m.position.copy(this.muzzle(t)); const id = a[2];
        fx.fly(m, this.muzzle(t), () => this.enemyPos(id), a[3], 0.25, null, (p) => fx.burst(p.x, p.y, p.z, 3, { color: '#fff1c9', speed: 2.5, life: 0.2, size: 0.16 })); audio.play('arrow', t.x); break; }
      case 'lob': { const t = tw(a[1]); if (!t) break; t.kick = 1; const c = a[0], m = new THREE.Mesh(this.shots.orb, this.shotMat[c]); if (a[5]) m.scale.setScalar(1.9); m.position.copy(this.muzzle(t));
        const col = { fire: '#ff8a2e', water: '#7fdcff', ice: '#dffaff', oil: '#3a2c48', poison: '#a5e83c' }[c], big = a[5];
        fx.fly(m, this.muzzle(t), V(a[2], 0.2, a[3]), a[4], c === 'fire' ? 1.4 : 2.1, c === 'fire' ? (p) => fx.p(p.x, p.y, p.z, 0, 0.5, 0, { life: 0.3, size: 0.5, c: [1.5, 0.5, 0.1], add: 1, a: 0.8 }) : null, (p) => {
          if (c === 'fire') { fx.burst(p.x, 0.3, p.z, big ? 26 : 13, { color: '#ffd25a', color2: '#ff5a1e', speed: big ? 5 : 3.4, life: 0.4, size: big ? 0.85 : 0.6, add: 1, glow: 1.3, spread: 0.5 }); fx.ring(p.x, p.z, big ? 2.6 : 1.7, '#ffae4a', 0.3); if (big) fx.shake(0.12); audio.play('boom', p.x, big ? 0.9 : 0.45); }
          else { fx.burst(p.x, 0.2, p.z, 12, { color: col, speed: 3.2, life: 0.45, size: 0.3, g: 9, up: 2, spread: 0.6 }); fx.ring(p.x, p.z, 2, col, 0.4); audio.play(c === 'ice' ? 'ice' : 'splash', p.x, 0.5); }
        }); break; }
      case 'bolt': { const t = a[0] ? tw(a[0]) : null; let from = t ? V(t.x, t.def.y + 0.2, t.z) : V(a[1], 1.5, a[2]); if (t) t.kick = 1;
        a[3].forEach((id) => { const p = this.enemyPos(id); if (!p) return; fx.bolt(from, p); fx.burst(p.x, p.y, p.z, 3, { color: '#bcd0ff', speed: 3, life: 0.2, size: 0.22, add: 1, glow: 1.5 }); from = p; }); audio.play('bolt', from.x, 0.6); break; }
      case 'slam': { const t = tw(a[0]); if (!t) break; t.kick = 1; t.hit = this.time; fx.ring(t.x, t.z, a[1], '#e6d5a8', 0.4); fx.burst(t.x, 0.15, t.z, 12, { color: '#b9a077', speed: 5, life: 0.5, size: 0.6, end: 1, alpha: 0.5, lift: 0.1, drag: 4, spread: 1 }); audio.play('slam', t.x, 0.55); break; }
      case 'zap': { const h = this.heroes[a[0]], p = this.enemyPos(a[1]); if (!h || !p) break; h.act = ['act', now0(this), 1.7]; h.aim = a[1]; const c = HEROES[h.k].color;
        if (h.k === 'knight') { fx.burst(p.x, p.y, p.z, 5, { color: '#fff3d0', speed: 4, life: 0.2, size: 0.24, add: 1 }); audio.play('hit', p.x, 0.35); }
        else { const m = new THREE.Mesh(this.shots.orb, this.shotMat[{ witch: 'fire', storm: 'water', frost: 'ice' }[h.k]]); m.scale.setScalar(0.7); const o = V(h.x, 1.4, h.z); m.position.copy(o); fx.fly(m, o, () => this.enemyPos(a[1]), 0.16, 0.1, null, (q) => fx.burst(q.x, q.y, q.z, 4, { color: c, speed: 2.6, life: 0.25, size: 0.25, add: 1 })); } break; }
      case 'die': { const E = this.gone.get(a[0]) || this.enemies.get(a[0]); if (!E || E.px === undefined) break; if (this.corpses.length < 60) this.corpses.push({ e: E, t: 0 }); const S = ENEMIES[a[1]], big = S.boss ? 60 : S.size > 1.4 ? 22 : 9; const col = { husk: '#a3ad78', imp: '#ff7a3c', bone: '#e9dfc4', hex: '#b57bff', garg: '#9fb0b8', brood: '#d8678f', spawn: '#d8678f', shaman: '#6dffa8', ogre: '#b0926c', gilded: '#ffd35c', bell: '#ffce6a', king: '#7dffdd' }[a[1]];
        fx.burst(E.px, E.py + 0.5, E.pz, big, { color: col, color2: '#fff6dd', speed: S.boss ? 8 : 3.6, life: S.boss ? 1.1 : 0.5, size: 0.42, g: 6, up: 2, spread: 0.3 }); fx.burst(E.px, E.py + 0.4, E.pz, 4, { color: '#4b4650', speed: 1.3, life: 0.6, size: 0.9, end: 1.4, alpha: 0.35, lift: 1 });
        if (S.boss) { fx.ring(E.px, E.pz, 7, '#ffe6a8', 0.9); fx.shake(0.9); this.freeze = calm ? 0 : 0.12; audio.play('bossdie', E.px); } else { if (S.size > 1.4) fx.shake(0.18); audio.play('die', E.px, 0.5); }
        if (S.gold > 2) ui.coin(E.px, E.pz); break; }
      case 'break': { const p = this.enemyPos(a[0]); if (!p) break; fx.burst(p.x, p.y, p.z, 9, { color: a[1] ? '#8fb8ff' : '#dfe6ee', speed: 4, life: 0.45, size: 0.26, g: 8, up: 2 }); audio.play('break', p.x, 0.5); break; }
      case 'combo': { const [x, z] = CELL_POS[a[1]], n = Math.min(a[2], 9);
        const D = { i: ['Inferno', '#ffb04a', 'inferno'], boom: ['Detonation', '#d9ff5e', 'bigboom'], e: ['Electrified', '#a9c2ff', 'zapfield'], c: ['Ice', '#c9f6ff', 'ice'] }[a[0]];
        for (let i = -Math.floor(n / 2); i <= n / 2; i++) { const c = CELL_POS[a[1] + i]; if (!c) continue;
          if (a[0] === 'boom') fx.burst(c[0], 0.3, c[1], 9, { color: '#f4ff8a', color2: '#ff7a22', speed: 4.5, life: 0.5, size: 0.8, add: 1, glow: 1.3, spread: 0.7, up: 1 });
          if (a[0] === 'i') fx.burst(c[0], 0.2, c[1], 6, { color: '#ffd25a', color2: '#ff5a1e', speed: 1.5, life: 0.6, size: 0.7, add: 1, up: 2.5, spread: 0.9 });
          if (a[0] === 'e') fx.bolt(V(c[0] - 0.6, 0.2, c[1] - 0.5), V(c[0] + 0.6, 0.3, c[1] + 0.5));
          if (a[0] === 'c') fx.burst(c[0], 0.2, c[1], 4, { color: '#ffffff', speed: 1.6, life: 0.6, size: 0.25, up: 1, spread: 0.9 }); }
        if (a[0] === 'boom') { fx.shake(0.3); fx.ring(x, z, 2 + n * 0.3, '#eaff8a', 0.45); }
        audio.play(D[2], x, 0.7); ui.float(x, z, (a[3] ? 'Oathbond ' : '') + D[0], a[3] ? '#ffe08a' : D[1], a[3]); if (a[3]) { fx.ring(x, z, 3.4, '#ffe08a', 0.7); audio.play('bond', x); } break; }
      case 'steam': { const c = CELL_POS[a[0]]; fx.burst(c[0], 0.3, c[1], 3, { color: '#e8eeee', speed: 0.8, life: 1.1, size: 0.9, end: 1.9, alpha: 0.3, up: 1.1, spread: 0.7 }); if (hash(this.time) > 0.6) audio.play('steam', c[0], 0.3); break; }
      case 'cast': { const h = this.heroes[a[0]]; if (h) { h.act = [a[1] === 2 ? 'ult' : 'act', now0(this), 1.4]; h.aim = 0; h.ax = a[2]; h.az = a[3]; } const r = HEROES[h.k].skills[a[1]].r, c = HEROES[h.k].color; fx.ring(a[2], a[3], r, c, a[4]); if (h.k === 'witch' && a[1] === 2) { const m = new THREE.Mesh(this.shots.orb, this.shotMat.fire); m.scale.setScalar(5); m.position.set(a[2] - 7, 17, a[3] - 7); fx.fly(m, m.position.clone(), V(a[2], 0, a[3]), a[4], 0, (p) => fx.burst(p.x, p.y, p.z, 3, { color: '#ffae3c', color2: '#ff4a12', speed: 1, life: 0.5, size: 1.3, add: 1, spread: 0.5 })); }
        else if (h.k === 'witch') { const m = new THREE.Mesh(this.shots.orb, this.shotMat[a[1] ? 'oil' : 'fire']); m.scale.setScalar(1.5); const o = V(h.x, 1.5, h.z); m.position.copy(o); fx.fly(m, o, V(a[2], 0.2, a[3]), a[4], 2); } audio.play('cast', a[2]); break; }
      case 'skill': { const [h, n, x, z, r] = a, c = HEROES[h].color, ult = n === 2;
        if (ult) { fx.shake(0.65); fx.ring(x, z, r * 1.25, c, 0.7); }
        fx.ring(x, z, r, c, 0.45);
        if (h === 'witch') { if (n !== 1) { fx.burst(x, 0.4, z, ult ? 70 : 26, { color: '#ffe07a', color2: '#ff4a12', speed: ult ? 8 : 5, life: ult ? 0.8 : 0.5, size: ult ? 1.3 : 0.8, add: 1, glow: 1.4, spread: r * 0.4, up: 1 }); audio.play('bigboom', x, ult ? 1 : 0.6); } else { fx.burst(x, 0.3, z, 20, { color: '#3a2c48', speed: 4, life: 0.5, size: 0.4, g: 9, up: 2, spread: 1 }); audio.play('splash', x); } }
        if (h === 'storm') { if (n === 1) { fx.burst(x, 6, z, 70, { color: '#a9dcf5', speed: 0.1, life: 0.9, size: 0.18, spread: r, g: 16, h: 5 }); audio.play('rain', x); } if (ult) audio.play('zapfield', x); }
        if (h === 'frost') { fx.burst(x, 0.4, z, ult ? 80 : 28, { color: '#ffffff', color2: '#9ff0ff', speed: ult ? 8 : 4, life: 0.8, size: 0.34, spread: r * 0.5, drag: 2, up: 1, add: 1 }); audio.play('ice', x, 1); }
        if (h === 'knight') { if (n === 1) { fx.burst(x, 0.3, z, 40, { color: '#ffe08a', speed: 1, life: 1, size: 0.3, spread: r, up: 2.5, add: 1 }); audio.play('rally', x); } else { fx.burst(x, 0.2, z, ult ? 50 : 18, { color: '#c8ad7c', color2: '#8a7350', speed: ult ? 9 : 5, life: 0.6, size: 0.6, end: 1.1, alpha: 0.7, spread: r * 0.3, drag: 3, up: 1 }); audio.play('slam', x, 1); if (!ult) fx.shake(0.15); } }
        break; }
      case 'vow': { const h = this.heroes[a[0]]; if (!h) break; h.act = ['ult', this.time, 0.9]; fx.ring(h.x, h.z, 2.4, '#ffe08a', 1); for (let i = 0; i < 26; i++) fx.p(h.x, i * 0.3, h.z, 0, 0.5, 0, { life: 1.6, size: 0.4, c: [1.7, 1.35, 0.5], add: 1 }); audio.play('vow', h.x); break; }
      case 'full': audio.play('bond'); break;
      case 'perk': { const h = this.heroes[a[0]]; if (h) { fx.ring(h.x, h.z, 2, '#ffe08a', 0.7); fx.burst(h.x, 0.4, h.z, 30, { color: '#ffe9a8', speed: 1.4, life: 1, size: 0.3, spread: 0.7, up: 2.6, add: 1 }); } audio.play('up3'); break; }
      case 'twist': audio.play('bell'); fx.shake(0.25); break;
      case 'escape': ui.toast && ui.toast('The thief got away.'); break;
      case 'pact': { const [k, x, z, r] = a, C = { 'storm+witch': ['#ffb04a', '#9fb8ff'], 'frost+witch': ['#ff8a3c', '#bff4ff'], 'knight+witch': ['#ff6a1e', '#ffd86a'], 'frost+storm': ['#dffaff', '#8fb6ff'], 'knight+storm': ['#fff0b0', '#9fb8ff'], 'frost+knight': ['#bff4ff', '#ffe08a'], solo: ['#ffe08a', '#ffffff'] }[k];
        this.freeze = calm ? 0 : 0.14; fx.shake(1); for (const h of this.heroes) { h.act = ['ult', this.time, 1.2]; fx.bolt(V(h.x, 2.2, h.z), V(x, 0.5, z), [1.9, 1.5, 0.6], 0.5); }
        for (let i = 0; i < 4; i++) setTimeout(() => this.fx.ring(x, z, r * (1.3 - i * 0.18), C[i % 2], 0.8), i * 110); fx.burst(x, 0.5, z, 110, { color: C[0], color2: C[1], speed: 11, life: 1.1, size: 1.1, spread: r * 0.35, up: 2, drag: 1.5, add: 1, glow: 1.4 });
        if (k === 'knight+witch') CELL_POS.forEach((c, i) => { const d = Math.hypot(c[0] - x, c[1] - z); if (d < 15) setTimeout(() => this.fx.burst(c[0], 0.3, c[1], 7, { color: '#ffd25a', color2: '#ff4a12', speed: 3, life: 0.7, size: 1, up: 3, add: 1, spread: 0.7 }), d * 45); });
        if (k === 'frost+storm') for (let i = 0; i < 260; i++) fx.p((Math.random() - 0.5) * 44, 3 + Math.random() * 7, (Math.random() - 0.5) * 25, 3 + Math.random() * 2, -2.4, 1, { life: 2.6, size: 0.24, c: [1.2, 1.4, 1.6] });
        if (k === 'knight+storm') for (let i = 0; i < 6; i++) fx.bolt(V(x + (Math.random() - 0.5) * 5, 16, z - 3), V(x + (Math.random() - 0.5) * r, 0.1, z + (Math.random() - 0.5) * r), [1.6, 1.6, 2.4], 0.9);
        audio.play('pact', x); break; }
      case 'strike': fx.bolt(V(a[0] + 1, 14, a[1] - 1), V(a[0], 0.1, a[1]), [1.3, 1.5, 2.6], 0.6); fx.burst(a[0], 0.2, a[1], 10, { color: '#dfe8ff', speed: 5, life: 0.3, size: 0.4, add: 1, glow: 1.4 }); fx.shake(0.12); audio.play('bolt', a[0], 0.9); break;
      case 'heal': { const p = this.enemyPos(a[0]); if (p) { fx.ring(p.x, p.z, 3.2, '#6dffa8', 0.7); fx.burst(p.x, 0.3, p.z, 10, { color: '#6dffa8', speed: 0.5, life: 0.9, size: 0.25, spread: 2.4, up: 1.6, add: 1 }); } break; }
      case 'tele': { const p = this.enemyPos(a[0]); if (p) fx.ring(p.x, p.z, 5.5, '#ff5d5d', 1.4); audio.play('bellup', p ? p.x : 0); break; }
      case 'toll': { const p = this.enemyPos(a[0]); if (p) { fx.ring(p.x, p.z, 5.5, '#ffce6a', 0.6); ui.float(p.x, p.z, 'Towers silenced', '#ff9a8a'); } fx.shake(0.4); audio.play('bell'); break; }
      case 'rise': { const p = this.enemyPos(a[0]); if (p) { fx.burst(p.x, 0.4, p.z, 50, { color: '#7dffdd', speed: 5, life: 0.9, size: 0.5, add: 1, up: 1 }); ui.float(p.x, p.z, 'The King changes his guard', '#7dffdd'); } fx.shake(0.5); audio.play('wave'); break; }
      case 'build': { const t = tw(a[0]); if (t) t.pop = 1; fx.burst(a[1], 0.15, a[2], 16, { color: '#d9c7a0', speed: 3.5, life: 0.5, size: 0.6, end: 1.1, alpha: 0.5, lift: 0.3, drag: 3, spread: 0.7 }); audio.play('build', a[1]); break; }
      case 'up': { const t = tw(a[0]); if (t) t.pop = 1; fx.ring(a[1], a[2], 1.9, '#ffe08a', 0.6); fx.burst(a[1], 0.5, a[2], 12 + a[3] * 10, { color: '#ffe9a8', speed: 1.2, life: 0.9, size: 0.3, spread: 0.8, up: 2.6, add: 1 }); audio.play(a[3] === 3 ? 'up3' : 'up', a[1]); break; }
      case 'sell': fx.burst(a[0], 0.5, a[1], 16, { color: '#ffd35c', speed: 3, life: 0.6, size: 0.25, g: 8, up: 3 }); audio.play('coin'); break;
      case 'leak': { fx.shake(Math.min(0.8, 0.25 + a[0] * 0.05)); fx.burst(this.shrine.position.x, 1.8, this.shrine.position.z, 24, { color: '#ff6a5a', speed: 5, life: 0.6, size: 0.45, add: 1 }); this.hurt = 1; audio.play('leak'); break; }
      case 'ping': { const c = PLAYER_COLORS[a[0]]; for (let i = 0; i < 3; i++) setTimeout(() => this.fx.ring(a[1], a[2], 1.7, c, 0.6), i * 260); for (let i = 0; i < 14; i++) fx.p(a[1], i * 0.3, a[2], 0, 0.4, 0, { life: 1.3, size: 0.35, c: new THREE.Color(c).toArray(), add: 1 }); audio.play('ping'); break; }
      case 'won': for (let i = 0; i < 9; i++) setTimeout(() => { const x = (Math.random() - 0.5) * 34, z = (Math.random() - 0.5) * 18; this.fx.burst(x, 5, z, 50, { color: ['#ffe08a', '#7dffdd', '#ff9ab5'][i % 3], speed: 7, life: 1.2, size: 0.4, g: 4, add: 1 }); }, i * 350); break;
    }
  }

  // ------------------------------------------------------------ every frame
  frame(dt) {
    if (this.freeze > 0) { this.freeze -= dt; this.render(); return; }
    this.time += dt;
    const now = this.time, fx = this.fx, o = (this._o ||= new THREE.Object3D()), col = (this._c ||= new THREE.Color()), pt = {};
    const count = {}; let nb = 0;
    const camQ = this.cam.quaternion, right = (this._r ||= V()).set(1, 0, 0).applyQuaternion(camQ), camUp = (this._u ||= V()).set(0, 1, 0).applyQuaternion(camQ);
    const bar = (x, y, z, w, h, off, c) => { if (nb >= 1000) return; o.position.set(x, y, z).addScaledVector(right, off); o.quaternion.copy(camQ); o.scale.set(Math.max(0.001, w), h, 1); o.updateMatrix(); this.bars.setMatrixAt(nb, o.matrix); this.bars.setColorAt(nb++, col.set(c)); };
    for (const e of this.enemies.values()) {
      const E = ENEMIES[e.k], im = this.em[e.k];
      e.shown = e.from + (e.to - e.from) * Math.min(1.25, (now - e.t0) / e.dur);
      pathPos(e.shown, pt);
      const stun = e.st & 1, grow = Math.min(1, (now - e.born) * 4);
      e.px = pt.x - pt.dz * e.off; e.pz = pt.z + pt.dx * e.off; e.py = E.fly ? 1.5 + Math.sin(now * 3 + e.id) * 0.18 : 0;
      const yaw = Math.atan2(-pt.dz, pt.dx); if (e.yaw === null) e.yaw = yaw; e.yaw += Math.atan2(Math.sin(yaw - e.yaw), Math.cos(yaw - e.yaw)) * Math.min(1, dt * 9);
      o.position.set(e.px, e.py, e.pz); o.rotation.set(0, 0, 0); o.rotation.order = 'YXZ'; o.rotation.y = e.yaw; if (stun) o.rotation.x = Math.sin(now * 38) * 0.025; if (e.st & 32 && !e.raise) e.raise = now; else if (!(e.st & 32)) e.raise = 0;
      const sq = 1 + e.flash * 0.12, size = E.size * (e.st & 64 ? 1.4 : 1); o.scale.set(size * sq * grow, size * (2 - sq) * grow, size * sq * grow); o.updateMatrix();
      const i = (count[e.k] = (count[e.k] || 0) + 1) - 1; if (i >= im.instanceMatrix.count) continue;
      im.setMatrixAt(i, o.matrix);
      // Feet follow the distance walked, so nobody slides and a stunned enemy stands frozen.
      if (e.raise) im.pose(i, 'act', now - e.raise); else im.pose(i, 'move', E.fly ? now + e.id : ((e.shown + e.id * 0.37) / (STRIDE[e.k] * E.size)) * im.length('move'));
      if (e.st & 2) col.setRGB(0.72, 0.95, 1.25); else if (e.st & 8) col.setRGB(0.8, 1.2, 0.55); else if (e.st & 4) col.setRGB(1.5, 0.85, 0.55); else if (e.st & 16) col.setRGB(0.75, 0.88, 1.1); else col.setRGB(1, 1, 1);
      if (stun) col.setRGB(0.9, 1.15, 1.6);
      if (e.k === 'gilded') col.setRGB(1.5 + Math.sin(now * 9) * 0.3, 1.6, 0.35); else if (e.st & 64) { col.r *= 1.5; col.g *= 1.05; col.b *= 0.75; }
      const f = e.flash * 1.5; col.r += f; col.g += f; col.b += f; e.flash = Math.max(0, e.flash - dt * 6); im.setColorAt(i, col);
      if (e.st & 4 && Math.random() < dt * 9) fx.p(e.px, e.py + 0.5, e.pz, 0, 1.6, 0, { life: 0.45, size: 0.5, c: [1.5, 0.55, 0.1], add: 1, a: 0.8 });
      if (e.st & 8 && Math.random() < dt * 5) fx.p(e.px, e.py + 0.8, e.pz, 0, 0.9, 0, { life: 0.6, size: 0.24, c: [0.6, 1, 0.2] });
      if (e.hp < 0.995 || e.pa > 0 || e.ma > 0) {
        const w = E.boss ? 2.6 : 0.62 + E.size * 0.28, y = e.py + (TALL[e.k] + 0.28) * E.size, h = E.boss ? 0.2 : 0.13;
        bar(e.px, y, e.pz, w + 0.07, h + 0.07, 0, '#1d1716'); bar(e.px, y, e.pz, w * e.hp, h, (-w * (1 - e.hp)) / 2, '#e5533d');
        let k = 1; for (const [v, c] of [[e.pa, '#e3e1da'], [e.ma, '#5aa6ff']]) if (v > 0) { const yy = y + (h + 0.03) * k++; bar(e.px, yy, e.pz, w + 0.07, h * 0.8 + 0.05, 0, '#1d1716'); bar(e.px, yy, e.pz, w * v, h * 0.75, (-w * (1 - v)) / 2, c); }
      }
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const q = this.corpses[i], e = q.e, im = this.em[e.k], S = ENEMIES[e.k].size, len = im.length('die'), hold = ENEMIES[e.k].boss ? 1.6 : 0.5; q.t += dt;
      if (q.t > len + hold) { this.corpses.splice(i, 1); continue; }
      const n = count[e.k] || 0; if (n >= im.instanceMatrix.count) continue; count[e.k] = n + 1;
      o.position.set(e.px, e.py * Math.max(0, 1 - q.t * 2.5) - Math.max(0, q.t - len) * 0.5 * S, e.pz); o.rotation.set(0, e.yaw || 0, 0, 'YXZ'); o.scale.setScalar(S); o.updateMatrix();
      im.setMatrixAt(n, o.matrix); im.pose(n, 'die', q.t * 1.25); im.setColorAt(n, col.setScalar(0.8));
    }
    for (const k of ENEMY_KEYS) this.em[k].done(Math.min(count[k] || 0, this.em[k].instanceMatrix.count));
    this.bars.count = nb; this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;

    for (const t of this.towers.values()) {
      t.pop = Math.max(0, t.pop - dt * 3.2); t.kick = Math.max(0, t.kick - dt * 5);
      const p = t.pop, s = 1 + Math.sin((1 - p) * Math.PI * 2.5) * 0.22 * p; t.g.scale.set(2 - s, s, 2 - s);
      const d = t.def, top = t.top;
      if (d.turn) { const q = this.enemyPos(t.aim); if (q) { const y = Math.atan2(-(q.z - t.z), q.x - t.x); t.yaw += Math.atan2(Math.sin(y - t.yaw), Math.cos(y - t.yaw)) * Math.min(1, dt * 16); } top.rotation.y = t.yaw; top.position.x = -Math.cos(t.yaw) * t.kick * 0.18; top.position.z = Math.sin(t.yaw) * t.kick * 0.18; }
      if (d.float) { top.position.y = d.y + Math.sin(now * 2 + t.id) * 0.09; top.rotation.y = now * (0.8 + t.kick * 6); top.scale.setScalar(1 + t.kick * 0.35); }
      if (d.flame) { top.scale.set(1 + Math.sin(now * 11 + t.id) * 0.09 + t.kick * 0.4, 1 + Math.sin(now * 15 + t.id) * 0.13 + t.kick * 0.5, 1 + Math.cos(now * 12) * 0.09 + t.kick * 0.4); if (Math.random() < dt * 5) fx.p(t.x, 1.9, t.z, 0, 1.4, 0, { life: 0.7, size: 0.18, c: [1.6, 0.8, 0.2], add: 1 }); }
      if (d.slam) { top.position.y = d.y; top.scale.setScalar(d.size); const u = now - (t.hit ?? -9); top.rotation.y += Math.atan2(Math.sin((t.face || 0) - top.rotation.y), Math.cos((t.face || 0) - top.rotation.y)) * Math.min(1, dt * 8); if (u < 0.62) top.pose(0, 'act', 0.35 + u * 1.5); else top.pose(0, 'move', now + t.id); top.done(1); }
      if (t.k === 'cauldron') top.rotation.y = now * 0.9;
      if (t.fl & 1) { t.g.rotation.z = Math.sin(now * 40) * 0.03; if (Math.random() < dt * 6) fx.p(t.x, 2.4, t.z, 0, 0.6, 0, { life: 0.7, size: 0.35, c: [0.5, 0.5, 0.58], a: 0.7 }); } else t.g.rotation.z = 0;
      if (this.snap && this.snap.tw === 'fog' && Math.random() < dt * 2.5) { const a = Math.random() * 6.28; fx.p(t.x + Math.cos(a) * 0.9, 0.5 + Math.random() * 0.8, t.z + Math.sin(a) * 0.9, Math.cos(a + 1.57) * 0.5, 0.1, Math.sin(a + 1.57) * 0.5, { life: 1.8, size: 0.9, end: 1.5, c: [0.62, 0.72, 0.82], a: 0.28 }); }
      if (t.fl & 2 && Math.random() < dt * 8) fx.p(t.x + Math.random() - 0.5, 0.4, t.z + Math.random() - 0.5, 0, 2, 0, { life: 0.8, size: 0.24, c: [1.5, 1.1, 0.3], add: 1 });
      if (t.tier === 3 && Math.random() < dt * 3) fx.p(t.x + Math.random() - 0.5, 0.5, t.z + Math.random() - 0.5, 0, 1.1, 0, { life: 1.2, size: 0.17, c: [1.6, 1.25, 0.6], add: 1 });
    }
    for (const h of this.heroes) {
      const k = Math.min(1.1, (now - h.t0) / h.dur); h.x = h.fx + (h.tx - h.fx) * k; h.z = h.fz + (h.tz - h.fz) * k;
      const mv = Math.hypot(h.tx - h.fx, h.tz - h.fz) > 0.015; h.walk = mv ? h.walk + dt * 13 : 0;
      h.f += Math.atan2(Math.sin(h.tf - h.f), Math.cos(h.tf - h.f)) * Math.min(1, dt * 14); 
      h.g.position.set(h.x, 0, h.z); h.m.rotation.y = h.f;
      if (h.act && (now - h.act[1]) * h.act[2] > h.m.length(h.act[0]) * 0.85) h.act = null;
      // While walking, the legs keep going and the body turns to the target and strikes.
      const u = h.act && (now - h.act[1]) * h.act[2], foe = h.aim ? this.enemyPos(h.aim) : null; if (foe) { h.ax = foe.x; h.az = foe.z; }
      const want = h.act && mv && h.ax !== undefined ? Math.atan2(h.ax - h.x, h.az - h.z) - h.f : 0, turn = Math.max(-1.5, Math.min(1.5, Math.atan2(Math.sin(want), Math.cos(want)))); h.twist = (h.twist || 0) + (turn - (h.twist || 0)) * Math.min(1, dt * 18);
      if (h.act && mv) h.m.upper(0, h.act[0], u, h.twist); else if (mv && Math.abs(h.twist) > 0.02) h.m.upper(0, 'move', (h.walk / 13) * 1.25, h.twist); else h.m.upper(0);
      if (h.act && !mv) h.m.pose(0, h.act[0], u); else if (mv) h.m.pose(0, 'move', (h.walk / 13) * 1.25); else h.m.pose(0, 'idle', now);
      h.m.done(1);
    }
    // Ambient life: flames on burning road, drifting motes.
    const S = this.surface; S.update(this.snap ? this.snap.c : '', dt, now);
    for (let i = 0; i < CELL_POS.length; i++) { const k = S.kindAt(i); if ((k === 2 || k === 3) && Math.random() < dt * (k === 3 ? 9 : 4)) fx.p(CELL_POS[i][0] + (Math.random() - 0.5) * 1.7, 0.2, CELL_POS[i][1] + (Math.random() - 0.5) * 1.7, 0, 1.8 + Math.random(), 0, { life: 0.55, size: k === 3 ? 0.75 : 0.5, c: [1.6, 0.6, 0.12], add: 1, a: 0.75 }); }
    if (Math.random() < dt * 9) fx.p((Math.random() - 0.5) * 48, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 23, (Math.random() - 0.5) * 0.5, 0.25, (Math.random() - 0.5) * 0.5, { life: 4, size: 0.15, end: 0.02, c: Math.random() > 0.5 ? [0.5, 1.7, 1.5] : [1.6, 1.25, 0.6], add: 1, a: 0.9 });
    const tw = this.snap ? this.snap.tw : null, M = (this.mood ||= { sky: new THREE.Color('#cfd8ff'), sun: new THREE.Color('#ffc890'), fog: new THREE.Color('#4a6478') }), G = MOODS[tw] || MOODS.none, ease = Math.min(1, dt * 1.2);
    this.sky.color.lerp(col.set(G.sky), ease); this.sun.color.lerp(col.set(G.sun), ease); this.scene.fog.color.lerp(col.set(G.fog), ease);
    const wl = (this.snap && this.snap.wl) || []; if (wl.length && !this.wall.visible) { const [x, z, d] = wl[0], q = pathPos(d, {}); this.wall.position.set(x, 0, z); this.wall.rotation.y = Math.atan2(-q.dz, q.dx); this.wallT = now; } this.wall.visible = wl.length > 0; if (this.wall.visible) { this.wall.scale.y = Math.min(1, (now - this.wallT) * 5); if (Math.random() < dt * 14) fx.p(this.wall.position.x + Math.random() - 0.5, Math.random() * 2.5, this.wall.position.z + (Math.random() - 0.5) * 2.4, 0, 0.5, 0, { life: 0.9, size: 0.25, c: [0.9, 1.3, 1.5], add: 1 }); }
    this.clock.value = now; this.ground.emissiveIntensity = 0.95 + Math.sin(now * 1.3) * 0.3; this.islands.forEach((m, i) => { m.position.y = 5 + (i % 3) + Math.sin(now * 0.5 + i) * 0.35; m.rotation.y = now * 0.05 + i; });
    this.heart.rotation.y = now; this.heart.position.y = 1.9 + Math.sin(now * 1.6) * 0.12; this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.6);
    this.heart.material.emissive.set('#39d9bd').lerp(col.set('#ff3b2e'), this.hurt);
    fx.update(dt); this.render();
  }
  render() {
    if (this.lost) return;
    const c = this.cam; c.position.copy(this.camPos).add(this.fx.shakeOffset((this._s ||= V()))); c.updateMatrixWorld();
    if (this.settings.quality === 'low') this.r.render(this.scene, c); else this.composer.render();
  }

  // ------------------------------------------------------------ camera
  resize() {
    const w = innerWidth, h = innerHeight, low = this.settings.quality === 'low';
    this.r.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false);
    this.composer.setPixelRatio(this.r.getPixelRatio()); this.composer.setSize(w, h);
    this.sun.castShadow = !low; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.fx.mat.uniforms.scale.value = (h * this.r.getPixelRatio()) / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
    this.place();
  }
  // Fit the whole battlefield between the top bar and the bottom bar, whatever the window shape.
  place() {
    const c = this.cam, tilt = 0.98, dir = V(0, Math.sin(tilt), Math.cos(tilt)), h = innerHeight, top = 1 - (2 * 62) / h, bot = -1 + (2 * 138) / h;
    let d = 50, cx = 0, cz = 0;
    const corners = [[-20, -11], [20, -11], [-20, 11], [20, 11]];
    for (let i = 0; i < 30; i++) {
      c.position.set(cx, 0, cz).addScaledVector(dir, d); c.up.copy(UP); c.lookAt(cx, 0, cz); c.updateMatrixWorld();
      let x1 = -9, y0 = 9, y1 = -9; for (const q of corners) { const p = V(q[0], 0, q[1]).project(c); x1 = Math.max(x1, Math.abs(p.x)); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const k = Math.max(x1 / 0.97, (y1 - y0) / (top - bot)); d *= 1 + (k - 1) * 0.7;
      cz -= ((y0 + y1) / 2 - (top + bot) / 2) * d * 0.25;
    }
    // Fog starts behind the battlefield, however far back a tall window pushes the camera.
    this.scene.fog.near = d + 14; this.scene.fog.far = d + 62; this.fogAt = d;
    d /= this.zoom; const s = this.zoom - 1;
    const px = THREE.MathUtils.clamp(this.pan.x, -13 * s, 13 * s), pz = THREE.MathUtils.clamp(this.pan.z, -9 * s, 9 * s); this.pan.set(px, 0, pz);
    c.position.set(px, 0, cz + pz).addScaledVector(dir, d); c.lookAt(px, 0, cz + pz); this.camPos = c.position.clone(); c.updateMatrixWorld();
  }
  wheel(dy, x, z) { const o = this.zoom; this.zoom = THREE.MathUtils.clamp(this.zoom * (dy < 0 ? 1.12 : 1 / 1.12), 1, 2); const k = 1 - o / this.zoom; if (k > 0) { this.pan.x += (x - this.pan.x) * k; this.pan.z += (z - this.pan.z) * k; } this.place(); }
  pick(cx, cy) {
    const v = V((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position), t = -this.cam.position.y / v.y;
    return { x: this.cam.position.x + v.x * t, z: this.cam.position.z + v.z * t };
  }
  towerAt(x, z) { let b = null, bd = 1.1; for (const t of this.towers.values()) { const d = Math.min(Math.hypot(t.x - x, t.z - z), Math.hypot(t.x - x, t.z - 0.75 - z)); if (d < bd) { bd = d; b = t; } } return b; }
  project(x, y, z) { const v = V(x, y, z).project(this.cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }

  showGhost(k, x, z, ok) {
    const g = this.ghost; g.visible = !!k; this.rangeDisc.visible = !!k; this.lostRim.visible = false; if (!k) return;
    if (g.k !== k) { g.k = k; const M = towerModel(k, 0, 0); g.children[0].geometry = M.baseGeo; g.children[1].geometry = M.topGeo; g.children[1].position.y = M.y; g.children[2].geometry = M.litGeo; if (M.actor && !this.ghostFigure) { const f = (this.ghostFigure = new Actors(M.actor, 1)); f.setMatrixAt(0, new THREE.Matrix4()); f.pose(0, 'move', 0); f.done(1); f.position.y = M.y; g.add(f); } if (this.ghostFigure) this.ghostFigure.visible = !!M.actor; }
    g.position.set(x, 0, z); this.ghostMat.color.set(ok ? '#ffffff' : '#ff6a5a'); this.ghostMat.emissive.set(ok ? '#000000' : '#6a1008'); this.reach(x, z, towerStats(k, 0, 0).range, ok ? '#fff3c4' : '#ff7a6a');
  }
  disc(m, x, z, r, c) { m.visible = true; m.position.x = x; m.position.z = z; m.scale.set(r, 1, r); m.material.color.set(c); m.rim.material.color.set(c); }
  showRange(t, r, tower) { this.lostRim.visible = false; if (!t) this.rangeDisc.visible = false; else if (tower) this.reach(t.x, t.z, r, '#fff3c4'); else this.disc(this.rangeDisc, t.x, t.z, r, '#fff3c4'); }
  // A tower's range. In Grave Fog the red band is the part it lost.
  reach(x, z, r, c) { const fog = this.snap && this.snap.tw === 'fog'; this.disc(this.rangeDisc, x, z, r * (fog ? FOG : 1), c); if (fog) this.disc(this.lostRim, x, z, r, '#ff6a5a'); }
  // How far a hero attacks by itself.
  showReach(h, r, c) { if (!h) this.reachDisc.visible = false; else this.disc(this.reachDisc, h.x, h.z, r, c); }
  showAim(on, x, z, r, c) { if (!on) this.aimDisc.visible = false; else this.disc(this.aimDisc, x, z, r, c); }

  // Portraits for the interface, drawn from the same models as the battlefield.
  portraits(S = 160) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(S, S); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); sc.add(new THREE.HemisphereLight('#fff1dc', '#56606a', 1.9)); const l = new THREE.DirectionalLight('#ffe0b0', 3); l.position.set(-3, 5, 6); sc.add(l);
    const figure = (k, clip, t, tall, yaw, bust) => { const a = new Actors(k, 1); a.setMatrixAt(0, new THREE.Matrix4()); a.setColorAt(0, new THREE.Color(1, 1, 1)); a.pose(0, clip, t); a.done(1); a.rotation.y = yaw; sc.add(a); const y = tall * (bust ? 0.72 : 0.5), D = tall * (bust ? 1.9 : 3.1); cam.position.set(0, y + D * 0.2, D); cam.lookAt(0, y, 0); r.render(sc, cam); sc.remove(a); return r.domElement.toDataURL('image/png'); };
    const snap = (meshes, yaw) => { const g = new THREE.Group(); meshes.forEach((m) => g.add(m)); g.rotation.y = yaw; sc.add(g); g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V()), R = b.getSize(V()).length() * 0.5; cam.position.set(c.x, c.y + R * 1.6, c.z + R * 4.3); cam.lookAt(c); r.render(sc, cam); sc.remove(g); return r.domElement.toDataURL('image/png'); };
    const M = (g, y = 0) => { const m = new THREE.Mesh(g, this.mat); m.position.y = y; return m; }, out = { tower: {}, hero: {}, enemy: {} };
    for (const k of TOWER_KEYS) { const t = towerModel(k, 0, 0); const lit = new THREE.Mesh(t.litGeo, this.shine); out.tower[k] = t.actor ? figure(t.actor, 'move', 0, 1.95, 0.35) : snap([M(t.baseGeo), M(t.topGeo, t.y), lit], -0.6); }
    out.face = {}; for (const k in HEROES) { out.hero[k] = figure(k, 'idle', 0, 2.1, 0.35); out.face[k] = figure(k, 'idle', 0, 1.95, 0.35, true); }
    for (const k of ENEMY_KEYS) out.enemy[k] = figure(ENEMIES[k].model || k, 'move', 0.25, TALL[k] * ({ garg: 1.35, brood: 1.25, spawn: 1.2, ogre: 1.15, shaman: 1.15 }[k] || 1.05), -1.0);
    r.dispose(); r.forceContextLoss(); return out;
  }
}
export { PATH_LEN };
