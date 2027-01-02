"""Shared by bake_characters.py and bake_towers.py: reads glTF files, makes simple shapes, recolours."""
import colorsys, io, json, math, os, struct
import numpy as np
from PIL import Image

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
