// All models are built from simple shapes and merged into one mesh with vertex colours.
import * as THREE from 'three';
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
    let g = SHAPES[shape](...args);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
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

// Towers: `base` stands still, `top` turns or floats. Tiers add gems and height.
const plinth = (c = STONE) => [['cyl', DARK, 0, 0.08, 0, 1.7, 0.16, 1.7, 0, 0, 0, 0.95, 10], ['cyl', c, 0, 0.26, 0, 1.4, 0.24, 1.4, 0, 0, 0, 0.92, 10]];
const TOWER_DEF = {
  arrow: (t, v) => ({ y: 1.75 + t * 0.18, turn: true, base: [...plinth(), ['cyl', '#a79b7e', 0, 0.95 + t * 0.09, 0, 0.9, 1.3 + t * 0.18, 0.9, 0, 0, 0, 0.72], ['cyl', WOOD, 0, 1.6 + t * 0.18, 0, 1.1, 0.14, 1.1], ...[0, 1, 2, 3].map((i) => ['box', '#a79b7e', Math.cos(i * 1.57 + 0.78) * 0.44, 1.76 + t * 0.18, Math.sin(i * 1.57 + 0.78) * 0.44, 0.2, 0.24, 0.2])],
    top: [['box', WOOD, 0.1, 0.16, 0, 1.0, 0.13, 0.16], ['box', v ? '#d9c27e' : '#5e3a22', 0.42, 0.18, 0, 0.1, 0.1, 1.1 + t * 0.14], ['cone', '#e8edf2', 0.72, 0.2, 0, 0.14, 0.3, 0.14, 0, 0, -P / 2], ...(t > 1 ? [['box', WOOD, 0.1, 0.4, 0, 0.9, 0.1, 0.12], ['box', GOLD, 0.4, 0.42, 0, 0.1, 0.09, 1.0]] : [])] }),
  pyre: (t) => ({ y: 1.35, flame: true, base: [...plinth('#8a6a5a'), ...[0, 1, 2].map((i) => ['box', '#5b3a33', Math.cos(i * 2.09) * 0.4, 0.75, Math.sin(i * 2.09) * 0.4, 0.17, 1.0, 0.17, Math.sin(i * 2.09) * -0.25, 0, Math.cos(i * 2.09) * 0.25]), ['cyl', '#c27b3c', 0, 1.16, 0, 0.9 + t * 0.08, 0.3, 0.9 + t * 0.08, P, 0, 0, 0.55], ...(t > 1 ? [0, 1, 2, 3].map((i) => ['cone', GOLD, Math.cos(i * 1.57) * 0.52, 1.45, Math.sin(i * 1.57) * 0.52, 0.13, 0.45, 0.13]) : [])],
    top: [['cone', '#ff7b2e', 0, 0.28, 0, 0.56, 0.8 + t * 0.12, 0.56], ['cone', '#ffd75e', 0, 0.24, 0, 0.34, 0.56 + t * 0.1, 0.34]] }),
  tide: (t, v) => ({ y: 1.35, float: true, base: [...plinth('#8fa6a6'), ['cyl', '#6d8f97', 0, 0.55, 0, 1.25, 0.42, 1.25, P, 0, 0, 0.75, 10], ['cyl', v ? '#7fd6ea' : t ? '#c5f4ff' : '#58b7d6', 0, 0.75, 0, 1.06, 0.06, 1.06, 0, 0, 0, 1, 10], ...[0, 1, 2].map((i) => ['cone', '#a9c4c4', Math.cos(i * 2.09) * 0.58, 0.98, Math.sin(i * 2.09) * 0.58, 0.16, 0.5 + t * 0.14, 0.16])],
    top: [['ball', v ? '#8fe8ff' : t ? '#e2fbff' : '#62c8ea', 0, 0.1, 0, 0.5 + t * 0.07], ['ring', '#d9eef0', 0, 0.1, 0, 0.95, 0.95, 0.95, P / 2.4, 0, 0, 0.05]] }),
  storm: (t) => ({ y: 2.15 + t * 0.12, float: true, base: [...plinth('#7c7f97'), ['cyl', '#565a78', 0, 1.1, 0, 0.66, 1.55, 0.66, 0, 0.78, 0, 0.45, 4], ['box', '#9fb4ff', 0, 1.0, 0, 0.1, 1.1, 0.6], ['box', '#9fb4ff', 0, 1.0, 0, 0.6, 1.1, 0.1], ...(t ? [['ring', GOLD, 0, 1.5, 0, 0.8 + t * 0.1, 0.8 + t * 0.1, 0.8, P / 2, 0, 0, 0.07]] : [])],
    top: [['gem', '#bcd0ff', 0, 0, 0, 0.46 + t * 0.06, 0.72 + t * 0.1, 0.46 + t * 0.06]] }),
  cauldron: (t, v) => ({ y: 0.95, base: [...plinth('#77806a'), ['ball', '#3c4046', 0, 0.78, 0, 1.2 + t * 0.06, 0.95, 1.2 + t * 0.06], ['ring', '#5a6068', 0, 1.1, 0, 1.15, 1.15, 1.15, P / 2, 0, 0, 0.08], ...[0, 1, 2].map((i) => ['cone', '#6b4a32', Math.cos(i * 2.09) * 0.55, 0.3, Math.sin(i * 2.09) * 0.55, 0.2, 0.5, 0.2, P, 0, 0]), ...(t > 1 ? [['cone', BONE, 0.62, 1.1, 0, 0.16, 0.5, 0.16, 0, 0, -0.5], ['cone', BONE, -0.62, 1.1, 0, 0.16, 0.5, 0.16, 0, 0, 0.5]] : [])],
    top: [['cyl', v ? '#a6ff4a' : t ? '#4a3a55' : '#8ad83c', 0, 0.16, 0, 0.98, 0.06, 0.98, 0, 0, 0, 1, 10], ['ball', v || !t ? '#c8ff7a' : '#9a7ab5', 0.18, 0.22, 0.1, 0.24], ['ball', '#9be84e', -0.2, 0.2, -0.14, 0.17], ['cyl', WOOD, -0.1, 0.5, 0.25, 0.09, 1.0, 0.09, 0.3, 0, 0.3]] }),
  golem: (t, v) => ({ y: 0.34, slam: true, base: plinth('#827a6a'),
    top: [['box', '#8f8a78', 0, 0.72, 0, 0.72, 0.72, 0.95], ['ball', '#a8a38e', 0.14, 1.28, 0, 0.5, 0.46, 0.5], ['box', '#75c46a', -0.05, 1.1, 0, 0.66, 0.12, 0.9], ['box', v ? '#ffb45e' : '#8affd0', 0.37, 1.3, 0.1, 0.05, 0.08, 0.1], ['box', v ? '#ffb45e' : '#8affd0', 0.37, 1.3, -0.1, 0.05, 0.08, 0.1],
      ['ball', '#8f8a78', 0.24, 0.52, 0.68, 0.46 + t * 0.06, 0.66, 0.44 + t * 0.05], ['ball', '#8f8a78', 0.24, 0.52, -0.68, 0.46 + t * 0.06, 0.66, 0.44 + t * 0.05], ['box', '#6b6758', 0, 0.2, 0.25, 0.34, 0.42, 0.32], ['box', '#6b6758', 0, 0.2, -0.25, 0.34, 0.42, 0.32], ...(t > 1 ? [['gem', GOLD, 0.38, 0.8, 0, 0.3]] : [])] }),
};
const cache = {};
export function towerModel(k, a, b) {
  const key = k + a + b;
  if (cache[key]) return cache[key];
  const t = Math.max(a, b), d = TOWER_DEF[k](t, b > a ? 1 : 0);
  const pips = []; // one gem per upgrade, warm for the first path and cool for the second
  for (let i = 0; i < a; i++) pips.push(['gem', '#ff8f5a', -0.28 + i * 0.28, 0.36, 0.72, 0.22]);
  for (let i = 0; i < b; i++) pips.push(['gem', '#5ad0ff', 0.72, 0.36, 0.28 - i * 0.28, 0.22]);
  return (cache[key] = { ...d, baseGeo: model([...d.base, ...pips]), topGeo: model(d.top) });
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
  stone: () => model([['box', '#4df0d8', 0.05, 1.75, 0.3, 0.1, 0.5, 0.04, 0.04, 0.3, 0.07], ['box', '#4df0d8', 0.08, 1.2, 0.3, 0.34, 0.09, 0.04, 0.04, 0.3, 0.5], ['box', '#4df0d8', 0.08, 0.9, 0.3, 0.1, 0.42, 0.04, 0.04, 0.3, -0.5]]),
  crystal: () => model([['gem', '#6fd6ff', 0, 0.95, 0, 0.62, 2.1, 0.62, 0, 0, 0.1], ['gem', '#9a7bff', 0.45, 0.6, 0.15, 0.42, 1.3, 0.42, 0.2, 0, -0.45], ['gem', '#6fd6ff', -0.42, 0.5, 0.2, 0.36, 1.1, 0.36, 0.25, 0, 0.5], ['gem', '#9a7bff', 0.1, 0.42, 0.45, 0.28, 0.85, 0.28, 0.5, 0, 0]]),
  mushroom: () => model([['cone', '#3fd6c0', 0, 1.3, 0, 1.25, 0.55, 1.25, 0, 0, 0.08, 10], ['cone', '#7f9bff', 0.66, 0.74, 0.3, 0.72, 0.36, 0.72, 0, 0, -0.1, 9], ['cone', '#3fd6c0', -0.53, 0.54, 0.4, 0.55, 0.3, 0.55, 0, 0, 0.1, 9]]),
  portal: () => model([1, -1].flatMap((s) => [0.8, 1.4, 2.0].map((y, i) => ['box', '#c07bff', 0.32, y, s * 1.85, 0.05, 0.3, i === 1 ? 0.3 : 0.1, 0.6 * s, 0, 0]))),
};
