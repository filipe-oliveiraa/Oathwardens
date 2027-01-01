#!/usr/bin/env python3
"""Turns KayKit characters (CC0, kaylousberg.com) into the game's own cast.

It changes the proportions, recolours, attaches weapons and our own pieces, samples the animations
we use, and writes src/render/characters.bin and characters.json. The result is committed, so you
only need this to change a character. Needs numpy and Pillow, plus the two packs next to each other:

  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
  python3 tools/bake_characters.py <folder that holds both packs>
"""
import colorsys, io, json, math, os, struct, sys
import numpy as np
from PIL import Image

ROOT = sys.argv[1]
ADV = f'{ROOT}/KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures'
SKE = f'{ROOT}/KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons'
FPS = 15
TYPES = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def trs(t, q, s):
    x, y, z, w = q
    m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(s)
    m[:3, 3] = t
    return m


def move(x=0, y=0, z=0): m = np.eye(4); m[:3, 3] = [x, y, z]; return m
def scale(x, y=None, z=None): return np.diag([x, x if y is None else y, x if z is None else z, 1.0])
def rot(axis, a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m


class Gltf:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        if path.endswith('.glb'):
            n = struct.unpack('<I', raw[12:16])[0]; self.j = json.loads(raw[20:20 + n]); self.bin = [raw[28 + n:]]
        else:
            self.j = json.loads(raw); d = os.path.dirname(path); self.bin = [open(os.path.join(d, b['uri']), 'rb').read() for b in self.j['buffers']]
        self.dir = os.path.dirname(path); self.tex = {}

    def view(self, i): v = self.j['bufferViews'][i]; o = v.get('byteOffset', 0); return self.bin[v['buffer']][o:o + v['byteLength']], v.get('byteStride')
    def acc(self, i):
        a = self.j['accessors'][i]; raw, st = self.view(a['bufferView']); dt = np.dtype('<' + TYPES[a['componentType']]); w = WIDTH[a['type']]; o = a.get('byteOffset', 0)
        if st and st != dt.itemsize * w: out = np.stack([np.frombuffer(raw, dt, w, o + k * st) for k in range(a['count'])])
        else: out = np.frombuffer(raw, dt, a['count'] * w, o).reshape(a['count'], w)
        out = out.astype('f8')
        return out / np.iinfo(dt).max if a.get('normalized') else out

    def image(self, mat):
        m = self.j['materials'][mat].get('pbrMetallicRoughness', {})
        if 'baseColorTexture' not in m: return None
        im = self.j['images'][self.j['textures'][m['baseColorTexture']['index']]['source']]
        k = im.get('uri', im.get('bufferView'))
        if k not in self.tex: self.tex[k] = np.asarray(Image.open(io.BytesIO(self.view(k)[0]) if isinstance(k, int) else os.path.join(self.dir, im['uri'])).convert('RGB'))
        return self.tex[k]

    def geometry(self, mesh):
        out = []
        for p in self.j['meshes'][mesh]['primitives']:
            A = p['attributes']; uv = self.acc(A['TEXCOORD_0']); im = self.image(p['material'])
            if im is None: col = np.tile(np.array(self.j['materials'][p['material']].get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3]) * 255, (len(uv), 1))
            else: h, w = im.shape[:2]; col = im[np.clip((uv[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((uv[:, 0] % 1 * w).astype(int), 0, w - 1)].astype('f8')
            out.append(dict(pos=self.acc(A['POSITION']), nrm=self.acc(A['NORMAL']), col=col, idx=self.acc(p['indices']).astype(int).ravel(), j=self.acc(A['JOINTS_0']).astype(int) if 'JOINTS_0' in A else None, w=self.acc(A['WEIGHTS_0']) if 'WEIGHTS_0' in A else None))
        return out


# ------------------------------------------------------------------ simple shapes of our own
def lathe(profile, n=10):
    """Spin (radius, height) points round the y axis."""
    pos, nrm, idx = [], [], []; P = np.array(profile, float)
    for i, (r, y) in enumerate(P):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; nl = np.array([d[1], -d[0]]) / (np.hypot(*d) or 1)
        for k in range(n): a = 2 * math.pi * k / n; pos.append([r * math.cos(a), y, r * math.sin(a)]); nrm.append([nl[0] * math.cos(a), nl[1], nl[0] * math.sin(a)])
    for i in range(len(P) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; idx += [a, a + n, b, b, a + n, b + n]
    return np.array(pos), np.array(nrm), np.array(idx)
def ball(n=10, rows=7): return lathe([(0.5 * math.sin(math.pi * i / rows), -0.5 * math.cos(math.pi * i / rows)) for i in range(rows + 1)], n)
def horn(n=7): return lathe([(0.5, 0), (0.42, 0.3), (0.27, 0.65), (0.001, 1)], n)
def tube(n=7, a=0.5, b=0.38): return lathe([(0.001, 0), (a, 0), (b, 1), (0.001, 1)], n)
def shape(g, m, color, glow=0):
    p, n, i = g; R = m[:3, :3]; q = (p @ R.T) + m[:3, 3]; nn = n @ np.linalg.inv(R); nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
    if np.linalg.det(R) < 0: i = i.reshape(-1, 3)[:, ::-1].ravel()
    return dict(pos=q, nrm=nn, col=np.tile(np.array([int(color[k:k + 2], 16) for k in (1, 3, 5)], float), (len(q), 1)), idx=i, glow=glow)
def membrane(pts, color):
    """A wing: a thin sheet seen from both sides."""
    P = np.array(pts, float); tri = []
    for k in range(1, len(P) - 1): tri += [0, k, k + 1]
    n = np.cross(P[1] - P[0], P[2] - P[0]); n /= np.linalg.norm(n); N = np.tile(n, (len(P), 1)); t = np.array(tri)
    return dict(pos=np.vstack([P, P]), nrm=np.vstack([N, -N]), col=np.tile(np.array([int(color[k:k + 2], 16) for k in (1, 3, 5)], float), (len(P) * 2, 1)), idx=np.concatenate([t, t.reshape(-1, 3)[:, ::-1].ravel() + len(P)]), glow=0)


# ------------------------------------------------------------------ colour
def tint(rules):
    """rules: list of (hue from, hue to, new hue or None, saturation x, value x). First match wins. Hues 0 to 1."""
    def f(c):
        out = []
        for r, g, b in c / 255:
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            for lo, hi, nh, ks, kv, *lim in rules:   # lim: lowest saturation, highest value
                if lo <= h <= hi and s >= (lim[0] if lim else 0) and v <= (lim[1] if len(lim) > 1 else 1): h = h if nh is None else nh; s = min(1, s * ks); v = min(1, v * kv); break
            out.append(colorsys.hsv_to_rgb(h, s, v))
        return np.array(out) * 255
    return f


# ------------------------------------------------------------------ one character
SKIP = ('IK', 'control')
# Less toy-like than the originals: smaller head, longer legs, slightly longer arms.
REAL = dict(head=0.62, leg=1.85, arm=1.22, torso=1.1, wide=0.9)

def build(name, file, parts, clips, body=REAL, props=(), extra=(), color=None, height=1.7, face='z', bones=None):
    g = Gltf(file); J = g.j['nodes']; skin = g.j['skins'][0]; joints = skin['joints']; ib = g.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    parent = {c: i for i, n in enumerate(J) for c in n.get('children', [])}
    names = [J[k]['name'] for k in joints]; keep = [i for i, n in enumerate(names) if not any(s in n for s in SKIP)]; slot = {names[i]: k for k, i in enumerate(keep)}; bi = {n: i for i, n in enumerate(names)}
    by_name = {n['name']: i for i, n in enumerate(J)}
    meshes = []
    def add(m, bone=None, local=None, glow=0, recolor=True):
        pos, nrm = m['pos'], m['nrm']
        if bone is not None:
            M = np.linalg.inv(ib[bi[bone]]) @ (np.eye(4) if local is None else local); pos = pos @ M[:3, :3].T + M[:3, 3]; nrm = nrm @ np.linalg.inv(M[:3, :3]); nrm = nrm / (np.linalg.norm(nrm, axis=1)[:, None] + 1e-9)
            jt = np.tile([slot[bone], 0], (len(pos), 1)); wt = np.zeros(len(pos))
        else:
            o = np.argsort(-m['w'], axis=1)[:, :2]; w = np.take_along_axis(m['w'], o, 1); jt = np.take_along_axis(m['j'], o, 1); wt = w[:, 1] / (w.sum(1) + 1e-9)
            jt = np.array([[slot.get(names[a], 0), slot.get(names[b], 0)] for a, b in jt])
        meshes.append(dict(pos=pos, nrm=nrm, col=color(m['col']) if color and recolor else m['col'], idx=m['idx'], j=jt, w=wt, glow=np.full(len(pos), max(glow, m.get('glow', 0)))))
    for p in parts:
        n = J[by_name[p]]; bone = None if 'skin' in n else J[parent[by_name[p]]]['name']
        for m in g.geometry(n['mesh']): add(m, bone, None if bone is None else trs(n.get('translation', [0, 0, 0]), n.get('rotation', [0, 0, 0, 1]), n.get('scale', [1, 1, 1])), glow=255 if 'Eyes' in p else 0)
    for path, node, bone, local in props:
        h = Gltf(path); n = next(q for q in h.j['nodes'] if 'mesh' in q and (node is None or q['name'] == node))
        for m in h.geometry(n['mesh']): add(m, bone, local @ trs([0, 0, 0], n.get('rotation', [0, 0, 0, 1]), n.get('scale', [1, 1, 1])) if node else local)
    extra_bones = bones or {}
    for k, b in enumerate(extra_bones): slot[b] = len(keep) + k
    for bone, m in extra:
        if bone in extra_bones: meshes.append(dict(pos=m['pos'], nrm=m['nrm'], col=m['col'], idx=m['idx'], j=np.tile([slot[bone], 0], (len(m['pos']), 1)), w=np.zeros(len(m['pos'])), glow=np.full(len(m['pos']), m['glow'])))
        else: add(m, bone, recolor=False)

    stretch = {'upperleg': body['leg'], 'lowerleg': body['leg'], 'upperarm': body['arm'], 'lowerarm': body['arm'], 'spine': body['torso'], 'hips': body['torso']}
    def pose(clip, t):
        L = {i: [np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float)] for i, n in enumerate(J)}
        for ch in clip['channels']:
            s = clip['samplers'][ch['sampler']]; ti = g.cache.setdefault(s['input'], g.acc(s['input']).ravel()); v = g.cache.setdefault(s['output'], g.acc(s['output'])); k = {'translation': 0, 'rotation': 1, 'scale': 2}[ch['target']['path']]
            i = min(max(int(np.searchsorted(ti, t, 'right')) - 1, 0), len(ti) - 1); n = min(i + 1, len(ti) - 1); f = 0 if n == i or s.get('interpolation') == 'STEP' else min(max((t - ti[i]) / (ti[n] - ti[i]), 0), 1); a, b = v[i], v[n]
            if k == 1: b = -b if a @ b < 0 else b
            r = a * (1 - f) + b * f; L[ch['target']['node']][k] = r / np.linalg.norm(r) if k == 1 else r
        G = {}
        def world(i):
            if i in G: return G[i]
            t_, q_, s_ = L[i]; pn = J[parent[i]]['name'].split('.')[0] if i in parent else ''
            G[i] = (world(parent[i]) if i in parent else np.eye(4)) @ trs(t_ * stretch.get(pn, 1), q_, s_); return G[i]
        out = []
        for i in keep:
            b = names[i].split('.')[0]; k = stretch.get(b, 1); w = body['wide']
            S = scale(body['head']) if b == 'head' else scale(w, k, w) if b in ('upperleg', 'lowerleg', 'upperarm', 'lowerarm', 'spine', 'hips', 'chest') else scale(w if b in ('hand', 'foot', 'toes', 'wrist') else 1)
            out.append(world(joints[i]) @ S @ ib[i])
        for b, fn in extra_bones.items(): out.append(fn(world(joints[bi['chest']]), t))
        return np.array(out)
    g.cache = {}
    frames, table = [], {}
    for key, (clip, loop, *rng) in clips.items():
        c = next(a for a in g.j['animations'] if a['name'] == clip); T = max(g.acc(s['input']).max() for s in c['samplers']); a, b = rng if rng else (0, T); n = max(2, round((b - a) * FPS))
        table[key] = [len(frames), n, round(b - a, 3), 1 if loop else 0]
        frames += [pose(c, a + (b - a) * k / (n if loop else n - 1)) for k in range(n)]
    return finish(name, meshes, np.array(frames), table, height, face)


def finish(name, meshes, F, table, height, face):
    o, P = 0, {k: [] for k in ('pos', 'nrm', 'col', 'j', 'w', 'glow')}; idx = []
    for m in meshes:
        for k in P: P[k].append(m[k])
        idx.append(m['idx'] + o); o += len(m['pos'])
    P = {k: np.concatenate(v) for k, v in P.items()}; idx = np.concatenate(idx)
    def low(f): h = np.c_[P['pos'], np.ones(len(P['pos']))]; q = np.einsum('nij,nj->ni', f[P['j'][:, 0]], h); return q[:, 1]
    first = F[table['move'][0]:table['move'][0] + table['move'][1]]; ys = [low(f) for f in first[::3]]; floor = min(y.min() for y in ys); top = np.percentile(np.concatenate(ys), 99.7)
    M = scale(height / (top - floor)) @ move(0, -floor, 0)
    if face == 'x': M = rot('y', math.pi / 2) @ M
    F = M @ F
    for k, (s, n, d, l) in table.items():     # no clip may sink into the ground
        for f in F[s:s + n]: lo = low(f).min(); f[:, 1, 3] -= min(0, lo)
    # Merge identical corners and store compactly: 16 bytes each.
    R = np.abs(P['pos']).max(); rec = np.zeros(len(P['pos']), np.dtype([('p', '<i2', 3), ('n', 'i1', 3), ('c', 'u1', 3), ('g', 'u1'), ('j', 'u1', 2), ('w', 'u1')]))
    rec['p'] = np.round(P['pos'] / R * 32767); rec['n'] = np.round(P['nrm'] * 127); rec['c'] = np.clip(P['col'], 0, 255); rec['g'] = P['glow']; rec['j'] = P['j']; rec['w'] = np.round(P['w'] * 255)
    u, inv = np.unique(rec.view('V16').ravel(), return_inverse=True); idx = inv.ravel()[idx]
    print(f'{name:8} {len(u):5} corners {len(idx)//3:5} triangles {len(F):3} frames {F.shape[1]} bones')
    return name, dict(r=float(R), verts=len(u), tris=len(idx), bones=F.shape[1], frames=len(F), clips=table), u.tobytes(), idx.astype('<u2').tobytes(), F[:, :, :3, :].astype('<f2').tobytes()


# ------------------------------------------------------------------ the cast
S = lambda n: f'{SKE}/Characters/gltf/Skeleton_{n}.glb'
A = lambda n: f'{ADV}/Characters/gltf/{n}.glb'
W = lambda n: f'{SKE}/Assets/gltf/Skeleton_{n}.gltf'
def limbs(p, *more): return [f'{p}_{x}' for x in ('ArmLeft', 'ArmRight', 'Body', 'LegLeft', 'LegRight', *more)]
walk = lambda c, die='Death_A': dict(move=(c, True), die=(die, False))
HAND = np.eye(4); I = np.eye(4)
gold, bone_c = '#d9a33a', '#d8ccaa'
def crown(r=0.5, y=0.76): return [('head', shape(lathe([(r, 0), (r * 1.06, 0.2), (r * 0.94, 0.2), (r * 0.9, 0)], 12), move(0, y, 0), gold))] + [('head', shape(horn(5), move(math.cos(a) * r, y + 0.18, math.sin(a) * r) @ scale(0.17, 0.34, 0.17), gold)) for a in np.arange(6) * math.pi / 3] + [('head', shape(ball(6, 4), move(0, y + 0.14, r) @ scale(0.17), '#5ff0d0', 255))]
def horns(c, y, x, lean, size): return [('head', shape(horn(7), move(s * x, y, 0.05) @ rot('z', -s * lean) @ rot('x', -0.25) @ scale(size * 0.3, size, size * 0.3), c)) for s in (1, -1)]
def bell_piece():
    """A tall crook with a bronze bell hanging from it."""
    p = [(0.02, 1.0), (0.16, 0.98), (0.28, 0.84), (0.34, 0.5), (0.42, 0.18), (0.56, 0.02), (0.56, -0.04), (0.44, 0.0)]; o = []
    def put(g, m, c): o.append(('handslot.l', shape(g, rot('z', -1.35) @ m, c)))
    put(tube(7), move(0, -0.9, 0) @ scale(0.13, 2.9, 0.13), '#5b3a22'); put(tube(6), stick((0, 1.95, 0), (-0.75, 2.0, 0), 0.11), '#5b3a22'); put(tube(5), stick((0, 1.4, 0), (-0.45, 1.95, 0), 0.08), '#5b3a22')
    b = move(-0.68, 1.0, 0) @ scale(0.9); put(lathe(p[::-1], 14), b, gold); put(ball(8, 5), b @ move(0, -0.06, 0) @ scale(0.24), '#7a5518'); put(tube(5), b @ move(0, 0.95, 0) @ scale(0.08, 0.16, 0.08), '#39302a'); return o

def wing(side):
    def f(chest, t):
        a = math.sin(t * 2 * math.pi / 0.667) * 0.75 + 0.15
        return chest @ move(side * 0.28, 0.45, -0.28) @ rot('z', side * a) @ rot('y', side * 0.25)
    return f
def wing_mesh(s):
    pts = [(0, 0, 0), (s * 0.55, 0.5, 0), (s * 1.5, 0.42, -0.05), (s * 2.35, -0.25, -0.1), (s * 1.75, -0.45, -0.05), (s * 1.3, -1.0, 0), (s * 0.85, -0.6, 0.02), (s * 0.4, -0.95, 0.03)]
    return [membrane(pts, '#5d686f'), *[shape(tube(5, 0.5, 0.25), stick(a, b, 0.11), '#39444b') for a, b in ((pts[0], pts[1]), (pts[1], pts[2]), (pts[2], pts[3]), (pts[1], pts[5]), (pts[1], pts[7]))]]
def stick(a, b, r):
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); y = d / L; x = np.cross(y, [0.3, 0.1, 1]); x /= np.linalg.norm(x); m = np.eye(4); m[:3, 0] = x * r; m[:3, 1] = y * L; m[:3, 2] = np.cross(x, y) * r; m[:3, 3] = a; return m

def spider(name, body_c, belly_c, mark, legs, height, fat):
    B = ['body', 'rear'] + [f'{a}{i}' for i in range(8) for a in 'ut']; slot = {b: k for k, b in enumerate(B)}; M = []
    def put(b, m): M.append(dict(**{k: m[k] for k in ('pos', 'nrm', 'col', 'idx')}, j=np.tile([slot[b], 0], (len(m['pos']), 1)), w=np.zeros(len(m['pos'])), glow=np.full(len(m['pos']), m['glow'])))
    put('body', shape(ball(12, 8), scale(0.62, 0.42, 0.72), body_c)); put('body', shape(ball(10, 7), move(0, 0.02, 0.42) @ scale(0.42, 0.36, 0.38), belly_c))
    for s in (1, -1):
        put('body', shape(horn(6), move(s * 0.1, -0.06, 0.58) @ rot('x', 2.5) @ scale(0.1, 0.26, 0.1), '#e8dcc0'))
        for x, y, r in ((0.07, 0.12, 0.085), (0.15, 0.09, 0.06), (0.05, 0.03, 0.05)): put('body', shape(ball(6, 4), move(s * x, y, 0.59) @ scale(r), '#ff5a3a', 255))
    put('rear', shape(ball(14, 10), move(0, 0.16, -0.62 * fat) @ scale(1.0 * fat, 0.86 * fat, 1.18 * fat), body_c))
    for i in range(5): put('rear', shape(ball(7, 5), move(math.sin(i * 2.4) * 0.3 * fat, 0.16 + (0.36 - 0.03 * i) * fat, (-0.35 - i * 0.14) * fat) @ scale(0.24 * fat, 0.16, 0.24 * fat), mark))
    L1, L2 = 0.72, 1.0
    for i in range(8): put(f'u{i}', shape(tube(6, 0.5, 0.4), scale(0.13, L1, 0.13), legs)); put(f't{i}', shape(tube(6, 0.5, 0.1), scale(0.1, L2, 0.1), legs)); put(f't{i}', shape(ball(6, 4), scale(0.15), body_c))
    def pose(p, dead=0):
        out = []; bob = math.sin(p * 4 * math.pi) * 0.03; base = move(0, 0.55 + bob - dead * 0.28, 0) @ rot('z', dead * 0.25); out.append(base); out.append(base @ rot('x', math.sin(p * 4 * math.pi) * 0.06))
        for i in range(8):
            s = 1 if i % 2 else -1; k = i // 2; ph = p * 2 * math.pi + (math.pi if (k + i % 2) % 2 else 0); yaw = (k - 1.5) * 0.5 + math.sin(ph) * 0.24 * (1 - dead); lift = max(0, math.cos(ph)) * 0.3 * (1 - dead)
            u = base @ move(s * 0.24, 0, 0.26 - k * 0.17) @ rot('y', s * yaw) @ rot('z', -s * (0.75 - lift - dead * 0.4)); out.append(u); out.append(u @ move(0, L1, 0) @ rot('z', -s * (1.5 + lift * 0.5 + dead * 1.1)))
        return np.array(out)
    F = [pose(k / 10) for k in range(10)] + [pose(0, k / 7) for k in range(8)]
    return finish(name, M, np.array(F), dict(move=[0, 10, 0.55, 1], die=[10, 8, 0.45, 0]), height, 'x')

UP = rot('z', 1.35)      # the hand points forward when it rests; this stands a staff upright
rot_green = tint([(0.05, 0.2, 0.2, 0.85, 0.72), (0, 1, 0.09, 0.6, 0.5)])
out = [
    build('husk', S('Minion'), limbs('Skeleton_Minion', 'Cloak', 'Eyes', 'Head', 'Jaw'), walk('Walking_D_Skeletons', 'Death_C_Skeletons'), color=rot_green, height=1.6, face='x'),
    build('imp', S('Rogue'), limbs('Skeleton_Rogue', 'Eyes', 'Head', 'Jaw'), walk('Running_C', 'Death_C_Skeletons'), body={**REAL, 'head': 0.86, 'leg': 1.35, 'wide': 0.86}, props=[(W('Blade'), None, 'handslot.r', scale(0.8))], extra=horns('#2a1414', 0.72, 0.3, 0.5, 0.62), color=tint([(0, 1, 0.025, 2.4, 0.95)]), height=1.45, face='x'),
    build('bone', S('Warrior'), limbs('Skeleton_Warrior', 'Eyes', 'Head', 'Jaw', 'Helmet'), walk('Walking_A', 'Death_C_Skeletons'), props=[(W('Blade'), None, 'handslot.r', I), (W('Shield_Large_A'), None, 'handslot.l', I)], color=tint([(0, 1, None, 0.85, 1.0)]), height=1.7, face='x'),
    build('hex', S('Mage'), limbs('Skeleton_Mage', 'Eyes', 'Skull', 'Jaw', 'Hat'), walk('Walking_A', 'Death_C_Skeletons'), props=[(W('Staff'), None, 'handslot.r', UP)], extra=[('handslot.r', shape(ball(8, 6), UP @ move(0, 1.25, 0) @ scale(0.34), '#a23cff', 150))], color=tint([(0.05, 0.2, None, 0.7, 0.95, 0.0), (0, 1, 0.77, 1.5, 0.95)]), height=1.8, face='x'),
    build('shaman', S('Mage'), limbs('Skeleton_Mage', 'Eyes', 'Skull', 'Jaw'), walk('Walking_A', 'Death_C_Skeletons'), props=[(W('Staff'), None, 'handslot.r', UP)], extra=horns(bone_c, 0.75, 0.3, 0.35, 0.95) + horns(bone_c, 1.0, 0.44, 1.2, 0.5) + [('handslot.r', shape(ball(8, 6), UP @ move(0, 1.25, 0) @ scale(0.38), '#1fe070', 150))], color=tint([(0.05, 0.2, None, 1.1, 0.85), (0, 1, 0.4, 1.3, 0.8)]), height=1.85, face='x'),
    build('ogre', A('Barbarian'), limbs('Barbarian', 'Head') + ['2H_Axe'], walk('Walking_B'), body=dict(head=0.56, leg=1.3, arm=1.4, torso=1.18, wide=1.28), extra=[('head', shape(horn(6), move(s * 0.2, 0.2, 0.5) @ rot('x', 0.2) @ scale(0.13, 0.34, 0.13), bone_c)) for s in (1, -1)], color=tint([(0.0, 0.11, 0.24, 0.75, 0.72)]), height=1.5, face='x'),
    build('bell', A('Knight'), limbs('Knight', 'Head', 'Helmet', 'Cape') + ['1H_Sword'], {**walk('Walking_B'), 'act': ('Spellcast_Raise', False)}, body=dict(head=0.6, leg=1.75, arm=1.2, torso=1.12, wide=1.08), extra=bell_piece(), color=tint([(0.5, 0.72, 0.6, 0.45, 0.62), (0, 1, 0.58, 0.35, 0.6)]), height=2.3, face='x'),
    build('king', S('Warrior'), limbs('Skeleton_Warrior', 'Eyes', 'Head', 'Jaw', 'Cloak'), {**walk('Walking_A', 'Death_C_Skeletons'), 'act': ('Spellcast_Raise', False)}, body=dict(head=0.66, leg=1.9, arm=1.25, torso=1.14, wide=1.05), props=[(A('Knight'), '2H_Sword', 'handslot.r', scale(1.1))], extra=crown(), color=tint([(0.05, 0.2, None, 0.8, 0.95), (0, 1, 0.97, 1.6, 0.75)]), height=1.75, face='x'),
    build('garg', S('Rogue'), limbs('Skeleton_Rogue', 'Eyes', 'Head', 'Jaw'), dict(move=('Jump_Idle', True, 0, 0.667), die=('Death_A', False)), body={**REAL, 'head': 0.8, 'leg': 1.3}, extra=horns('#2f393f', 0.72, 0.28, 0.45, 0.6) + [('wl', m) for m in wing_mesh(1)] + [('wr', m) for m in wing_mesh(-1)], bones=dict(wl=wing(1), wr=wing(-1)), color=tint([(0, 1, 0.55, 0.35, 0.72)]), height=1.35, face='x'),
    spider('brood', '#5e2440', '#8a3a5c', '#f0a8b8', '#36131f', 1.15, 1.0), spider('spawn', '#a04a6c', '#c8708e', '#f4c0cc', '#5a2338', 1.0, 0.62),
]
hero = lambda idle, act, ult: dict(idle=(idle, True), move=('Running_A', True), act=(act, False), ult=(ult, False))
STAFF = (A('Mage'), '2H_Staff', 'handslot.r', UP)
H = {**REAL, 'head': 0.66}
out += [
    build('witch', A('Mage'), limbs('Mage', 'Head', 'Hat', 'Cape'), hero('Idle', 'Spellcast_Shoot', 'Spellcast_Raise'), body=H, props=[STAFF], extra=[('handslot.r', shape(ball(8, 6), UP @ move(0, 1.3, 0) @ scale(0.3), '#ff6a12', 170))], color=tint([(0.6, 0.95, 0.99, 1.35, 1.05), (0.45, 0.6, 0.08, 1.3, 1.1)]), height=1.85),
    build('storm', A('Barbarian'), limbs('Barbarian', 'Head', 'Cape'), hero('Idle', 'Spellcast_Shoot', 'Spellcast_Raise'), body={**H, 'wide': 0.94}, props=[STAFF], extra=[('handslot.r', shape(ball(8, 6), UP @ move(0, 1.3, 0) @ scale(0.3), '#4f86ff', 170)), ('head', shape(ball(12, 8), move(0, 0.72, -0.07) @ scale(1.14, 0.84, 1.16), '#e6e9f0')), ('head', shape(ball(10, 7), move(0, 0.2, -0.3) @ scale(0.95, 1.0, 0.6), '#dfe3ec'))], color=tint([(0.02, 0.14, 0.6, 0.12, 1.75, 0.1, 0.5), (0.5, 0.65, 0.62, 1.5, 0.95), (0.0, 0.07, 0.61, 0.9, 0.7, 0.62)]), height=1.8),
    build('frost', A('Rogue_Hooded'), limbs('Rogue', 'Head_Hooded', 'Cape'), hero('Idle', 'Spellcast_Shoot', 'Spellcast_Raise'), body=H, props=[STAFF], extra=[('handslot.r', shape(horn(6), UP @ move(0, 1.2, 0) @ scale(0.24, 0.5, 0.24), '#6fdcf0', 90)), ('handslot.r', shape(horn(6), UP @ move(0.02, 1.2, 0) @ rot('z', 0.7) @ scale(0.16, 0.45, 0.16), '#8fe8f8', 90)), ('handslot.r', shape(horn(6), UP @ move(-0.02, 1.2, 0) @ rot('z', -0.7) @ scale(0.16, 0.45, 0.16), '#8fe8f8', 90))], color=tint([(0.15, 0.5, 0.5, 1.0, 1.15)]), height=1.8),
    build('knight', A('Knight'), limbs('Knight', 'Head', 'Helmet', 'Cape') + ['1H_Sword', 'Badge_Shield'], hero('Idle', '1H_Melee_Attack_Slice_Diagonal', '2H_Melee_Attack_Chop'), body=H, color=None, height=1.8),
]
STONE = tint([(0, 1, 0.5, 0.1, 0.8)]); still = dict(move=('Idle', True, 0, 0.1))
out += [  # the two giant statues beside the battlefield
    build('guardian', A('Knight'), limbs('Knight', 'Head', 'Helmet', 'Cape') + ['1H_Sword', 'Badge_Shield'], still, body=H, color=STONE, height=1.8),
    build('oracle', A('Rogue_Hooded'), limbs('Rogue', 'Head_Hooded', 'Cape'), still, body=H, props=[STAFF], color=STONE, height=1.8),
]
blob, meta = b'', {}
for name, m, v, i, f in out:
    for k, d in (('v', v), ('i', i), ('f', f)):
        blob += b'\0' * (-len(blob) % 4); m[k] = [len(blob), len(d)]; blob += d
    meta[name] = m
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'render')
open(f'{here}/characters.bin', 'wb').write(blob); json.dump(meta, open(f'{here}/characters.json', 'w'), separators=(',', ':'))
print('total', len(blob) // 1024, 'KB')
