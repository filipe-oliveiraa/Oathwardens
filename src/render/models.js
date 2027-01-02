// All models are built from simple shapes and merged into one mesh with vertex colours.
import * as THREE from 'three';
import PIECES from './pieces.json';
import PIECES_BIN from './pieces.bin';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  cyl: (top = 1, n = 8) => new THREE.CylinderGeometry(0.5 * top, 0.5, 1, n),
  cone: (n = 7) => new THREE.ConeGeometry(0.5, 1, n),
  ball: (d = 1) => new THREE.IcosahedronGeometry(0.5, d),
  gem: () => new THREE.OctahedronGeometry(0.5),
  ring: (t = 0.12, n = 14, arc = Math.PI * 2) => new THREE.TorusGeometry(0.5, t, 5, n, arc),
};
// part: [shape, colour, x,y,z, sx,sy,sz, rx,ry,rz, ...shape args]
export function model(parts) {
  const gs = parts.map(([shape, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, ...args]) => {
    const built = shape[0] === '@'; let g = built ? piece(shape.slice(1), color) : SHAPES[shape](...args);
    if (g.index) g = g.toNonIndexed();
    if (!built) g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    if (built) return g;
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // Slightly darker near the ground, so shapes read at a small size.
      const k = 0.78 + 0.22 * Math.min(1, Math.max(0, g.attributes.position.getY(i) / 1.1));
      a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const m = mergeGeometries(gs);
  m.computeVertexNormals();
  return m;
}

const P = Math.PI;
const BONE = '#e9dfc4', STONE = '#9b9a8c', DARK = '#4b4a4f', GOLD = '#dca23c', WOOD = '#7b4f30';

// Building pieces (see tools/bake_towers.py). roof recolours the blue parts, stone the grey ones.
const pieceBuf = PIECES_BIN.buffer.slice(PIECES_BIN.byteOffset, PIECES_BIN.byteOffset + PIECES_BIN.byteLength);
function piece(name, { roof = '#8c2f3a', stone = '#8d93a3' }) {
  const m = PIECES[name], v = new DataView(pieceBuf, m.v[0]), idx = new Uint16Array(pieceBuf, m.i[0], m.i[1]), pos = new Float32Array(idx.length * 3), col = new Float32Array(idx.length * 3);
  const c = new THREE.Color(), R = new THREE.Color(roof), S = new THREE.Color(stone), q = {};
  idx.forEach((k, i) => {
    for (let a = 0; a < 3; a++) pos[i * 3 + a] = (v.getInt16(k * 10 + a * 2, true) / 32767) * m.r;
    c.setRGB(v.getUint8(k * 10 + 6) / 255, v.getUint8(k * 10 + 7) / 255, v.getUint8(k * 10 + 8) / 255, THREE.SRGBColorSpace).getHSL(q, THREE.SRGBColorSpace);
    if (q.h > 0.5 && q.h < 0.65 && q.s > 0.35) c.copy(R).multiplyScalar(0.45 + q.l * 1.25); else if (q.s < 0.16 && q.l < 0.8) c.copy(S).multiplyScalar(0.25 + q.l * 1.5);
    c.toArray(col, i * 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Towers. `base` stands still, `top` moves, `lit` glows. t is the highest tier, v is 1 when the second
// path leads. Every tier adds something you can see from across the map.
const round = (n, r, f, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * P * 2; return f(Math.cos(a) * r, Math.sin(a) * r, -a, i); });
const plinth = (c = '#7c8394') => [['cyl', '#3f4452', 0, 0.07, 0, 1.78, 0.14, 1.78, 0, 0, 0, 0.95, 12], ['cyl', c, 0, 0.2, 0, 1.56, 0.16, 1.56, 0, 0, 0, 0.94, 12]];
const TOWER_DEF = {
  arrow: (t, v) => { const roof = v ? '#2f6f86' : '#8c2f3a', h = 1.95 + t * 0.2; return { y: h + 0.22, turn: true,
    base: [...plinth(), ['@keep', { roof }, 0, 0.2, 0, h, h * 0.98, h, 0, 0.4], ...(t > 0 ? [['@flag', { roof }, 0.5, h - 0.1, 0.35, 1.0]] : []), ...(t > 1 ? [['@flag', { roof }, -0.5, h - 0.1, -0.35, 1.15, 1.15, 1.15, 0, P]] : []), ...(t > 2 ? [['@watch', { roof, stone: '#9aa0b0' }, -0.62, 0.15, 0.45, 1.75], ['@watch', { roof, stone: '#9aa0b0' }, 0.6, 0.15, -0.5, 1.75]] : [])],
    lit: t > 2 ? [['gem', '#ffcf5a', -0.62, 2.02, 0.45, 0.16, 0.26, 0.16], ['gem', '#ffcf5a', 0.6, 2.02, -0.5, 0.16, 0.26, 0.16]] : null,
    top: [['cyl', '#4a3326', 0, 0.02, 0, 0.5, 0.2, 0.5], ['box', WOOD, 0.1, 0.2, 0, 1.1, 0.14, 0.18], ['box', t > 1 ? GOLD : '#5e3a22', 0.44, 0.22, 0.34, 0.1, 0.1, 0.78 + t * 0.06, 0, 0.35, 0], ['box', t > 1 ? GOLD : '#5e3a22', 0.44, 0.22, -0.34, 0.1, 0.1, 0.78 + t * 0.06, 0, -0.35, 0], ['cone', '#e8edf2', 0.8, 0.24, 0, 0.15, 0.34, 0.15, 0, 0, -P / 2], ...(t > 1 && !v ? [['box', WOOD, 0.1, 0.44, 0, 1.0, 0.1, 0.13], ['box', GOLD, 0.42, 0.46, 0, 0.1, 0.09, 1.05]] : []), ...(t > 1 && v ? [['box', '#3a4a60', 0.35, 0.24, 0, 1.25, 0.1, 0.12], ['cone', '#7fe0ff', 1.06, 0.24, 0, 0.2, 0.46, 0.2, 0, 0, -P / 2]] : [])] }; },
  pyre: (t, v) => { const n = 3 + t, h = 1.35 + t * 0.16; return { y: 1.4 + t * 0.08, flame: true,
    base: [...plinth('#6b5f66'), ...round(n, 0.66, (x, z, a) => ['@pillar', { stone: '#8a7480' }, x, 0.2, z, h, h, h, 0, a]), ['cyl', '#4a3034', 0, 0.7, 0, 0.6, 0.9, 0.6, 0, 0, 0, 1.25, 10], ['cyl', t > 1 ? GOLD : '#b8743a', 0, 1.22, 0, 1.0 + t * 0.06, 0.34, 1.0 + t * 0.06, P, 0, 0, 0.6, 12], ...(t > 1 ? round(n, 0.66, (x, z, a) => ['cone', GOLD, x, h + 0.34, z, 0.16, 0.42, 0.16]) : []), ...(t > 2 ? [['ring', GOLD, 0, h + 0.2, 0, 1.36, 1.36, 1.36, P / 2, 0, 0, 0.05, 20], ['@skull', {}, 0, 0.18, 0.84, 0.5]] : [])],
    lit: t > 0 ? round(n, 0.66, (x, z) => ['gem', v ? '#ffd15a' : '#ff7a2e', x, h + (t > 1 ? 0.62 : 0.32), z, 0.13, 0.22, 0.13]) : null,
    top: [['cone', '#ff6a1e', 0, 0.3, 0, 0.62, 0.86 + t * 0.2, 0.62], ['cone', '#ffcf55', 0, 0.26, 0, 0.38, 0.6 + t * 0.16, 0.38], ...(t > 1 ? [['cone', '#ff6a1e', 0.2, 0.22, 0.1, 0.34, 0.55, 0.34, 0, 0, -0.3], ['cone', '#ff6a1e', -0.2, 0.22, -0.08, 0.34, 0.6, 0.34, 0, 0, 0.3]] : [])] }; },
  tide: (t, v) => ({ y: 1.55 + t * 0.14, float: true,
    base: [...plinth('#6f8a92'), ['cyl', '#7f97a3', 0, 0.55, 0, 1.4, 0.56, 1.4, P, 0, 0, 0.8, 12], ['ring', '#a9bcc6', 0, 0.84, 0, 1.38, 1.38, 1.38, P / 2, 0, 0, 0.07, 18], ...round(t > 2 ? 4 : t > 1 ? 3 : 2, 0.74, (x, z, a) => ['@pillar', { stone: '#8fb0ba' }, x, 0.15, z, 1.45 + t * 0.15, 1.45 + t * 0.15, 1.45 + t * 0.15, 0, a], 0.4), ...(t > 2 ? [['@arch', { stone: v ? '#cfd9e6' : '#a9cfe0' }, 0, 0.1, -0.5, 2.5, 2.5, 2.5]] : []), ...(t > 1 && !v ? round(6, 0.78, (x, z, a, i) => ['cone', '#c9f3ff', x, 0.4, z, 0.2, 0.7 + (i % 2) * 0.25, 0.2, z * 0.35, 0, -x * 0.35], 0.1) : [])],
    lit: [['cyl', t && !v ? '#4fb4d8' : '#2fb0d6', 0, 0.82, 0, 1.18, 0.05, 1.18, 0, 0, 0, 1, 14], ...(v && t > 1 ? round(4, 0.5, (x, z) => ['ball', '#dff8ff', x, 0.9, z, 0.16]) : [])],
    top: [['ball', t && !v ? '#86d2ea' : '#45b8de', 0, 0.06, 0, 0.5 + t * 0.07, 0.5 + t * 0.07, 0.5 + t * 0.07, 0, 0, 0, 2], ['ring', t > 1 ? GOLD : '#d9eef0', 0, 0.06, 0, 0.92 + t * 0.06, 0.92 + t * 0.06, 0.92, P / 2.4, 0, 0, 0.05], ...(t > 2 ? [['ring', GOLD, 0, 0.06, 0, 1.25, 1.25, 1.25, P / 1.7, 0.5, 0, 0.035]] : [])] }),
  storm: (t, v) => { const h = 1.95 + t * 0.28; return { y: h + 0.62, float: true,
    base: [...plinth('#6a6f8c'), ['@obelisk', { stone: '#6f78a8' }, 0, 0.2, 0, h, h, h], ...(t > 0 ? round(t > 2 ? 4 : 2, 0.72, (x, z, a) => ['@pillar', { stone: '#7f88b4' }, x, 0.15, z, 0.85 + t * 0.14, 0.85 + t * 0.14, 0.85 + t * 0.14, 0, a], 0.5) : []), ...(t > 1 ? [['ring', GOLD, 0, h * 0.62, 0, 1.05, 1.05, 1.05, P / 2, 0, 0, 0.06, 18]] : []), ...(t > 2 ? [['ring', GOLD, 0, h * 0.86, 0, 1.3, 1.3, 1.3, P / 2, 0, 0, 0.05, 20], ...round(6, 0.65, (x, z) => ['cone', GOLD, x, h * 0.86 + 0.18, z, 0.1, 0.34, 0.1])] : [])],
    lit: [['box', v ? '#c9a2ff' : '#7fa8ff', 0, h * 0.55, 0.28, 0.1, h * 0.42, 0.14], ['box', v ? '#c9a2ff' : '#7fa8ff', 0, h * 0.55, -0.28, 0.1, h * 0.42, 0.14], ...(t > 0 ? round(t > 2 ? 4 : 2, 0.72, (x, z) => ['gem', '#9fc0ff', x, 1.22 + t * 0.14, z, 0.16, 0.28, 0.16], 0.5) : [])],
    top: [['gem', v && t > 1 ? '#d5b5ff' : '#b4caff', 0, 0, 0, 0.44 + t * 0.06, 0.74 + t * 0.12, 0.44 + t * 0.06], ...(t > 1 ? round(t + 1, 0.46, (x, z) => ['gem', '#8fb0ff', x, -0.1, z, 0.15, 0.3, 0.15]) : [])] }; },
  cauldron: (t, v) => ({ y: 1.0, base: [...plinth('#5f6b58'), ['ball', '#33373f', 0, 0.82, 0, 1.24 + t * 0.06, 1.0, 1.24 + t * 0.06, 0, 0, 0, 2], ['ring', t > 1 ? GOLD : '#5a6068', 0, 1.15, 0, 1.18 + t * 0.03, 1.18 + t * 0.03, 1.18, P / 2, 0, 0, 0.08, 18], ['@post', {}, -0.62, 0.1, -0.35, 2.0 + t * 0.15, 2.0 + t * 0.15, 2.0 + t * 0.15, 0, 0.9], ...(t > 0 ? [['@skull', {}, 0.62, 0.15, 0.56, 0.5, 0.5, 0.5, 0, 0.7]] : []), ...(t > 1 ? [['@skull', {}, -0.55, 0.15, 0.62, 0.42, 0.42, 0.42, 0, -0.6], ['cone', BONE, 0.68, 1.2, 0, 0.2, 0.66, 0.2, 0, 0, -0.5], ['cone', BONE, -0.68, 1.2, 0, 0.2, 0.66, 0.2, 0, 0, 0.5]] : []), ...(t > 2 ? [['@tree', {}, 0.45, 0.1, -0.68, 3.0, 3.0, 3.0, 0, 1], ['@ribs', {}, 0, 0.12, 0, 1.75, 1.05, 1.9]] : [])],
    lit: [['cyl', v ? '#9dff3a' : t ? '#b06bff' : '#7fe03a', 0, 1.14, 0, 1.02, 0.06, 1.02, 0, 0, 0, 1, 14], ...(t > 1 ? [['ball', '#9dff3a', 0.62, 0.55, 0.7, 0.14], ['ball', '#9dff3a', -0.5, 0.5, 0.76, 0.12]] : [])],
    top: [['ball', v || !t ? '#c8ff7a' : '#9a7ab5', 0.18, 0.22, 0.1, 0.24], ['ball', '#9be84e', -0.2, 0.2, -0.14, 0.17], ['cyl', WOOD, -0.1, 0.5, 0.25, 0.09, 1.0, 0.09, 0.3, 0, 0.3]] }),
  golem: (t, v) => ({ y: 0.28, slam: true, actor: 'golem', size: 1.0 + t * 0.09, base: [...plinth('#6f6a62'), ...round(3 + t, 0.82, (x, z, a, i) => ['ball', '#7d7a72', x, 0.24, z, 0.34 + (i % 2) * 0.12, 0.34, 0.3, 0, a, 0, 0]), ...(t > 1 ? [['@obelisk', { stone: '#847f74' }, -0.6, 0.1, -0.62, 1.5, 1.5, 1.5, 0, 0.3, 0.08], ['@obelisk', { stone: '#847f74' }, 0.62, 0.1, -0.6, 1.25, 1.25, 1.25, 0, -0.3, -0.1]] : []), ...(t > 2 ? [['@arch', { stone: '#9a9488' }, 0, 0.1, -0.78, 3.0]] : [])],
    lit: t > 0 ? round(3 + t, 0.62, (x, z) => ['box', v ? '#ffb45e' : '#5fffc0', x, 0.29, z, 0.2, 0.03, 0.09]) : null, top: [['box', '#6f6a62', 0, 0, 0, 0.01]] }),
};
const cache = {};
export function towerModel(k, a, b) {
  const key = k + a + b;
  if (cache[key]) return cache[key];
  const t = Math.max(a, b), d = TOWER_DEF[k](t, b > a ? 1 : 0);
  const pips = []; // one gem per upgrade, warm for the first path and cool for the second
  for (let i = 0; i < a; i++) pips.push(['gem', '#ff8f5a', -0.28 + i * 0.28, 0.34, 0.84, 0.2]);
  for (let i = 0; i < b; i++) pips.push(['gem', '#5ad0ff', 0.84, 0.34, 0.28 - i * 0.28, 0.2]);
  return (cache[key] = { ...d, baseGeo: model(d.base), topGeo: model(d.top), litGeo: model([...(d.lit || []), ...pips, ['box', '#000000', 0, -1, 0, 0.01]]) });
}

const TEAL = ['#1f5a58', '#2b7a6e', '#47a08a'], PLUM = ['#54346f', '#7c4c98', '#b273bd'];
export const PROPS = {
  pine: () => model([['cyl', '#3b2c35', 0, 0.9, 0, 0.34, 1.8, 0.34], ['cone', TEAL[0], 0, 1.9, 0, 2.1, 1.9, 2.1], ['cone', TEAL[1], 0.06, 2.9, 0, 1.6, 1.7, 1.6], ['cone', TEAL[2], 0, 3.85, 0.04, 1.0, 1.5, 1.0]]),
  oak: () => model([['cyl', '#4a3540', 0.05, 0.8, 0, 0.5, 1.7, 0.5, 0, 0, 0.14], ['cyl', '#4a3540', -0.35, 1.85, 0.1, 0.26, 1.2, 0.26, 0.2, 0, 0.7], ['cyl', '#4a3540', 0.3, 1.9, 0, 0.26, 1.1, 0.26, 0, 0, -0.7], ['ball', PLUM[0], 0, 2.5, 0, 2.1, 1.5, 2.1], ['ball', PLUM[1], 0.75, 2.85, 0.3, 1.5, 1.1, 1.5], ['ball', PLUM[2], -0.55, 3.0, 0.2, 1.35, 1.0, 1.35]]),
  rock: () => model([['ball', '#6f7a80', 0, 0.35, 0, 1.3, 1.0, 1.1, 0.3, 0.5, 0, 0], ['ball', '#8a949a', 0.55, 0.2, 0.3, 0.7, 0.6, 0.7, 0, 1, 0, 0], ['ball', '#4f8a72', -0.1, 0.72, 0, 0.8, 0.3, 0.7, 0, 0, 0, 0]]),
  pillar: () => model([['box', '#8f93a0', 0, 0.12, 0, 1.3, 0.24, 1.3], ['cyl', '#b9bac4', 0, 1.2, 0, 0.85, 2.0, 0.85, 0, 0, 0.04, 0.9, 10], ['cyl', '#a3a5b2', 0.1, 2.2, 0.05, 0.9, 0.16, 0.9, 0.12, 0, 0.1, 1, 10], ['ball', '#4f9a80', 0.3, 0.4, 0.35, 0.5, 0.4, 0.5]]),
  fallen: () => model([['cyl', '#a3a5b2', 0, 0.42, 0, 0.85, 2.6, 0.85, 0.1, 0, P / 2, 0.92, 10], ['cyl', '#8f93a0', 1.9, 0.4, 0.6, 0.85, 0.8, 0.85, 0.3, 0.5, P / 2, 1, 10], ['ball', '#4f9a80', -0.5, 0.8, 0, 0.9, 0.3, 0.6]]),
  stone: () => model([['box', '#5d6674', 0, 1.15, 0, 0.95, 2.4, 0.5, 0.04, 0.3, 0.07], ['cone', '#5d6674', -0.09, 2.5, 0, 0.95, 0.6, 0.6, 0, 0.3, 0.07, 4], ['ball', '#4f8a72', 0.3, 0.12, 0.3, 0.9, 0.35, 0.7]]),
  crystal: () => model([['ball', '#566070', 0, 0.12, 0, 1.5, 0.5, 1.3, 0, 0, 0, 0]]),
  mushroom: () => model([['cyl', '#cfc4d8', 0, 0.6, 0, 0.3, 1.2, 0.3, 0, 0, 0.08, 0.7], ['cyl', '#cfc4d8', 0.62, 0.34, 0.3, 0.18, 0.7, 0.18, 0, 0, -0.1, 0.7], ['cyl', '#cfc4d8', -0.5, 0.24, 0.4, 0.14, 0.5, 0.14, 0, 0, 0.1, 0.7]]),
  rib: () => model([0, 1, 2, 3, 4].map((i) => ['ring', '#c9c6b8', i * 1.5, 0, 0, 4.2 - Math.abs(i - 1.5) * 0.5, 5.2 - Math.abs(i - 1.5) * 0.8, 4, 0, P / 2, 0, 0.045, 14, P * 0.92])),
  island: () => model([['cone', '#5a6270', 0, -0.75, 0, 2.0, 1.9, 1.8, P, 0.3, 0, 6], ['cyl', '#4f8a72', 0, 0.22, 0, 2.05, 0.2, 1.85, 0, 0.3, 0, 0.94, 6], ['cone', TEAL[1], 0.3, 0.9, 0, 0.7, 1.3, 0.7]]),
  tuft: () => model([['cone', '#4f9a74', 0, 0.16, 0, 0.1, 0.34, 0.1, 0, 0, 0.2, 4], ['cone', '#6ab58a', 0.1, 0.13, 0.05, 0.1, 0.28, 0.1, 0.2, 0, -0.3, 4], ['cone', '#438a70', -0.08, 0.12, 0.08, 0.1, 0.26, 0.1, 0.3, 0, 0.3, 4]]),
  flower: () => model([['cyl', '#4f9a74', 0, 0.12, 0, 0.04, 0.26, 0.04], ['ball', '#c9a6ff', 0, 0.28, 0, 0.16], ['ball', '#fff0b0', 0, 0.34, 0, 0.07]]),
  portal: () => model([...[1, -1].flatMap((s) => [['box', '#4b5364', 0, 0.2, s * 1.85, 1.1, 0.4, 1.0], ['box', '#687186', 0, 1.35, s * 1.85, 0.6, 2.3, 0.62], ['box', '#4b5364', 0, 2.5, s * 1.8, 0.8, 0.3, 0.84]]), ...[0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (i / 6) * P; return ['box', i % 2 ? '#687186' : '#7c869c', 0, 2.6 + Math.sin(a) * 1.55, Math.cos(a) * 1.8, 0.62, 0.95, 0.6, -a + P / 2, 0, 0]; }), ['cone', '#7c869c', 0, 4.75, 0, 0.4, 0.8, 0.4]]),
  shrine: () => model([['cyl', '#8f93a0', 0, 0.12, 0, 4.6, 0.24, 4.6, 0, 0, 0, 0.96, 12], ['cyl', '#b9bac4', 0, 0.36, 0, 3.6, 0.26, 3.6, 0, 0, 0, 0.95, 12],
    ...[0, 1, 2, 3, 4, 5].filter((i) => i !== 4).flatMap((i) => { const a = i * 1.047 + 0.52; return [['cyl', '#d2d2da', Math.cos(a) * 1.5, 1.5, Math.sin(a) * 1.5, 0.36, 2.2, 0.36, 0, 0, 0, 0.86], ['box', '#a9abb8', Math.cos(a) * 1.5, 2.66, Math.sin(a) * 1.5, 0.6, 0.2, 0.6]]; }),
    ['ring', '#d2d2da', 0, 2.86, 0, 3.1, 3.1, 1.6, P / 2, 0, 0, 0.055, 18], ['cyl', GOLD, 0, 0.75, 0, 0.9, 0.55, 0.9, 0, 0, 0, 0.7]]),
};
// The parts of the scenery that shine by themselves.
export const GLOWS = {
  wall: () => model([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => ['cone', i % 2 ? '#7fd8f2' : '#bdf2ff', (i % 2) * 0.12, 1.1 - Math.abs(i) * 0.06, i * 0.3, 0.62, 2.7 - Math.abs(i) * 0.2 + (i % 2) * 0.4, 0.5, i * 0.05, i, (i % 3) * 0.08, 5])),
  stone: () => model([['box', '#4df0d8', 0.05, 1.75, 0.3, 0.1, 0.5, 0.04, 0.04, 0.3, 0.07], ['box', '#4df0d8', 0.08, 1.2, 0.3, 0.34, 0.09, 0.04, 0.04, 0.3, 0.5], ['box', '#4df0d8', 0.08, 0.9, 0.3, 0.1, 0.42, 0.04, 0.04, 0.3, -0.5]]),
  crystal: () => model([['gem', '#6fd6ff', 0, 0.95, 0, 0.62, 2.1, 0.62, 0, 0, 0.1], ['gem', '#9a7bff', 0.45, 0.6, 0.15, 0.42, 1.3, 0.42, 0.2, 0, -0.45], ['gem', '#6fd6ff', -0.42, 0.5, 0.2, 0.36, 1.1, 0.36, 0.25, 0, 0.5], ['gem', '#9a7bff', 0.1, 0.42, 0.45, 0.28, 0.85, 0.28, 0.5, 0, 0]]),
  mushroom: () => model([['cone', '#3fd6c0', 0, 1.3, 0, 1.25, 0.55, 1.25, 0, 0, 0.08, 10], ['cone', '#7f9bff', 0.66, 0.74, 0.3, 0.72, 0.36, 0.72, 0, 0, -0.1, 9], ['cone', '#3fd6c0', -0.53, 0.54, 0.4, 0.55, 0.3, 0.55, 0, 0, 0.1, 9]]),
  portal: () => model([1, -1].flatMap((s) => [0.8, 1.4, 2.0].map((y, i) => ['box', '#c07bff', 0.32, y, s * 1.85, 0.05, 0.3, i === 1 ? 0.3 : 0.1, 0.6 * s, 0, 0]))),
};
