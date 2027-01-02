#!/usr/bin/env python3
"""Packs the building pieces that src/render/models.js assembles into towers.

The pieces come from two CC0 packs by Kay Lousberg. The result is committed. Needs numpy and Pillow:

  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0
  python3 tools/bake_towers.py <folder that holds both packs>
"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake_lib import *
from bake_lib import np

PIECES = dict(keep='building_tower_base_blue', watch='building_tower_A_blue', lodge='building_tower_B_blue', well='building_well_blue', flag='flag_blue', obelisk='shrine', altar='shrine_candles',
              pillar='pillar', arch='arch', lantern='lantern_standing', skull='skull_candle', ribs='ribcage', tree='tree_dead_large', plaque='plaque_candles', post='post_skull')
files = {os.path.basename(f)[:-5]: f for p in ('KayKit-Medieval-Hexagon-Pack-1.0', 'KayKit-Halloween-Bits-1.0') for f in glob.glob(f'{sys.argv[1]}/{p}/**/*.gltf', recursive=True)}
blob, meta = b'', {}
for name, file in PIECES.items():
    g = Gltf(files[file]); P, C, I, n = [], [], [], 0
    for nd in g.j['nodes']:
        if 'mesh' not in nd: continue
        M = trs(nd.get('translation', [0, 0, 0]), nd.get('rotation', [0, 0, 0, 1]), nd.get('scale', [1, 1, 1]))
        for m in g.geometry(nd['mesh']): P.append(m['pos'] @ M[:3, :3].T + M[:3, 3]); C.append(m['col']); I.append(m['idx'] + n); n += len(m['pos'])
    P, C, I = np.concatenate(P), np.concatenate(C), np.concatenate(I)
    # Every piece stands on the ground, centred, one unit tall. models.js sets its real size.
    lo, hi = P.min(0), P.max(0); P = (P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) / (hi[1] - lo[1]); R = np.abs(P).max()
    rec = np.zeros(len(P), np.dtype([('p', '<i2', 3), ('c', 'u1', 3), ('_', 'u1')])); rec['p'] = np.round(P / R * 32767); rec['c'] = C
    u, inv = np.unique(rec.view('V10').ravel(), return_inverse=True); I = inv.ravel()[I]
    meta[name] = dict(r=float(R), v=[len(blob), len(u)], i=[0, len(I)]); blob += u.tobytes(); blob += b'\0' * (-len(blob) % 2); meta[name]['i'][0] = len(blob); blob += I.astype('<u2').tobytes()
    print(f'{name:8} {len(u):5} corners {len(I) // 3:5} triangles, {(hi - lo)[0] / (hi - lo)[1]:.2f} wide for its height')
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'render')
open(f'{here}/pieces.bin', 'wb').write(blob); json.dump(meta, open(f'{here}/pieces.json', 'w'), separators=(',', ':')); print('total', len(blob) // 1024, 'KB')
