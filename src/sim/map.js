// The level layout. Shared by the simulation and the renderer, so it has no graphics code.
export const BOUNDS = { x: 20, z: 11.5 };
export const PATH_HALF = 1.15;

// The road starts at the portal and ends at the shrine. It follows three rules from good tower
// defence maps: neighbouring lanes run close enough for one tower to reach both, every stretch has
// strong and weak spots, and the last stretch gives a final chance to stop a leak.
const WAYPOINTS = [
  [-20.2, -7.6], [-16.5, -8.4], [-12, -8.3], [-9, -5.8], [-11, -2.8], [-15.6, -1.6], [-17.3, 2], [-15.2, 6.6], [-10.5, 8.4],
  [-6, 6.6], [-4.9, 2.2], [-5, -3], [-2.6, -7.4], [2, -8.6], [6, -6.4], [5, -2.8], [1, -0.6], [-0.2, 3.4], [2.6, 7.6], [7.4, 8.3],
  [10.4, 5.2], [9.9, 0.6], [11, -4.4], [14.6, -7.9], [18, -5.4], [16.6, -0.4], [15.6, 3.2],
];

// Places where nothing can be built: [x, z, radius, kind]
export const BLOCKERS = [
  [15.9, 5.4, 2.4, 'shrine'], [-20.4, -7.6, 1.8, 'portal'], [-10.6, 2.9, 1.7, 'pond'], [2.3, -5, 1.0, 'stone'], [5.4, 3.6, 1.1, 'crystal'],
  [-19, -4.2, 1.1, 'tree'], [-5.8, -9.9, 1.1, 'tree'], [9.2, -9.4, 1.2, 'tree'], [-18.4, 8.9, 1.3, 'tree'], [-1.6, 9.6, 1.1, 'mushroom'],
  [13.6, -2.4, 0.9, 'pillar'], [-13.4, -5.2, 0.8, 'pillar'], [-2.3, 0.3, 0.8, 'pillar'], [8.2, -2.2, 0.8, 'stone'], [18.9, 1.2, 1.0, 'crystal'],
];

function catmull(p0, p1, p2, p3, t) {
  const f = (a, b, c, d) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

// Resample the curve at equal distances. Position is then a lookup by distance travelled, so a
// fast enemy never loses time or overshoots at a corner.
const STEP = 0.25;
function buildPath() {
  const raw = [];
  for (let i = 0; i < WAYPOINTS.length - 1; i++) {
    const a = WAYPOINTS[Math.max(0, i - 1)], b = WAYPOINTS[i], c = WAYPOINTS[i + 1];
    const d = WAYPOINTS[Math.min(WAYPOINTS.length - 1, i + 2)];
    for (let t = 0; t < 1; t += 1 / 60) raw.push(catmull(a, b, c, d, t));
  }
  raw.push(WAYPOINTS[WAYPOINTS.length - 1]);
  const out = [raw[0]];
  let need = STEP;
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i - 1];
    const b = raw[i];
    let len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (len >= need) {
      const k = need / len;
      a = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      out.push(a);
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      need = STEP;
    }
    need -= len;
  }
  return out;
}

export const PATH = buildPath();
export const PATH_LEN = (PATH.length - 1) * STEP;

export function pathPos(d, out = {}) {
  const f = Math.max(0, Math.min(PATH.length - 1.001, d / STEP));
  const i = Math.floor(f), k = f - i, a = PATH[i], b = PATH[i + 1];
  out.x = a[0] + (b[0] - a[0]) * k;
  out.z = a[1] + (b[1] - a[1]) * k;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  out.dx = (b[0] - a[0]) / l;
  out.dz = (b[1] - a[1]) / l;
  return out;
}

// Surfaces live in cells one unit long, measured along the road.
export const CELLS = Math.floor(PATH_LEN);
export const CELL_POS = Array.from({ length: CELLS }, (_, i) => {
  const p = pathPos(i + 0.5);
  return [p.x, p.z];
});

export function cellsNear(x, z, r) {
  const out = [];
  for (let i = 0; i < CELLS; i++) {
    const c = CELL_POS[i];
    if ((c[0] - x) ** 2 + (c[1] - z) ** 2 <= r * r) out.push(i);
  }
  return out;
}

export const TOWER_R = 0.85;
export function distToPath(x, z) {
  let m = Infinity;
  for (const p of PATH) m = Math.min(m, (p[0] - x) ** 2 + (p[1] - z) ** 2);
  return Math.sqrt(m);
}
export function canBuild(x, z, towers) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > BOUNDS.x - 0.6 || Math.abs(z) > BOUNDS.z - 0.6) return false;
  if (distToPath(x, z) < PATH_HALF + TOWER_R) return false;
  for (const b of BLOCKERS) if (Math.hypot(b[0] - x, b[1] - z) < b[2] + TOWER_R * 0.8) return false;
  for (const t of towers) if (Math.hypot(t.x - x, t.z - z) < TOWER_R * 2) return false;
  return true;
}
