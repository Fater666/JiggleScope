"""Pack SupaRioAmateur's Oily preset and original normal map for local use.

The shell uses a single Combo atlas. Match its split UVs to the same corners
as samUv() through the VAB's Genesis wrap, leaving the skin mesh unchanged.
"""
from argparse import ArgumentParser
from base64 import b64encode
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import runpy
from struct import unpack_from
from zipfile import ZipFile

import numpy as np

from vam_garment import read_mesh

ROOT = Path(__file__).resolve().parents[1]
VAR = 'SupaRioAmateur.Geoshell_For_Wet_Texture.8.var'
FOLDER = 'Custom/Clothing/Female/SupaRioAmateur/G2F Geoshell One/'
BASE = FOLDER + 'G2F Geoshell One Oily Skin'
PRESET = 'Oily'


def encode(data):
    return b64encode(data).decode('ascii')


def corner_uv(mesh, topology):
    faces = np.asarray(topology['faces']).reshape(-1, 3)
    retained = set(topology['ids'])
    if (mesh['materials'] != ['Combo'] or faces.shape != (8610, 3)
            or set(faces.flat) != retained or len(retained) != 4398):
        raise ValueError('Unexpected shell material or Sam topology')

    # The first vertex in each distance-ordered wrap triple anchors the
    # shell to the body. This correspondence is bijective on the cut mesh.
    body = [w[1] for w in mesh['wrap']]
    if Counter(i for i in body if i in retained) != Counter(retained):
        raise ValueError('Missing or ambiguous Genesis wrap anchors')

    # JiggleLab reflects X. Reverse the VAB winding and allow only cyclic
    # changes to the starting corner, carrying each face's own UV indices.
    charts = {}
    for _, vertices, indices in mesh['faces']:
        tri = tuple(body[i] for i in reversed(vertices))
        if not retained.issuperset(tri):
            continue
        chart = indices[::-1]
        for i in range(3):
            key = tri[i:] + tri[:i]
            if key in charts:
                raise ValueError(f'Duplicate shell triangle {key}')
            charts[key] = chart[i:] + chart[:i]
    indices = np.asarray([charts[tuple(tri)] for tri in faces])
    anchors = np.asarray(body)[mesh['uv_to_vertex']]
    if not np.array_equal(anchors[indices], faces):
        raise ValueError('Shell seam changed the order of Sam corners')

    # Count split vertices and edges on the retained region only.
    splits, edges = defaultdict(set), defaultdict(set)
    for tri, chart in zip(faces, indices):
        for i in range(3):
            a, b = tri[i-1], tri[i]
            u, v = chart[i-1], chart[i]
            splits[b].add(v)
            edges[min(a, b), max(a, b)].add((u, v) if a < b else (v, u))
    if (Counter(map(len, splits.values())) != {1: 4222, 2: 172, 3: 4}
            or Counter(map(len, edges.values())) != {1: 12835, 2: 175}):
        raise ValueError('Unexpected geoshell UV seams')
    uv = np.asarray(mesh['uv'])[indices]
    a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    if (np.any(uv < 0) or np.any(uv > 1)
            or np.any(a[:, 0] * b[:, 1] <= a[:, 1] * b[:, 0])):
        raise ValueError('Invalid, reversed or degenerate shell UV triangle')
    data = uv.astype('<f4').tobytes()
    print(len(faces)*3, 'corners,', len(np.unique(indices)), 'UVs, 175 seam edges')
    print('UV SHA-256', sha256(data).hexdigest())
    return encode(data)


def typed(value):
    if isinstance(value, dict):
        return {k: typed(v) for k, v in value.items()}
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            pass  # Material ID, texture path or unassigned texture.
    return value


def pack(z, topology):
    meta = json.loads(z.read('meta.json'))
    if (meta['creatorName'], meta['packageName'], meta['licenseType']) != (
            'SupaRioAmateur', 'Geoshell_For_Wet_Texture', 'CC BY-NC-SA'):
        raise ValueError(f'Expected {VAR}')
    uid = json.loads(z.read(BASE+'.vam'))['uid']
    preset = json.loads(z.read(BASE+'_'+PRESET+'.vap'))
    params = typed(next(s for s in preset['storables'] if s['id'] == uid+'MaterialCombo'))
    maps = {k: v for k, v in params.items() if k.startswith('customTexture_') and v}
    if maps != {'customTexture_BumpMap': 'G2F Geoshell RainGen_Combo_Normal.png'}:
        raise ValueError('Unexpected Oily texture slots')
    name = maps['customTexture_BumpMap']
    raw = z.read(FOLDER+name)
    if (raw[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR'
            or unpack_from('>IIBB', raw, 16) != (8192, 8192, 8, 2)):
        raise ValueError('Expected original 8192x8192 RGB normal map')
    print(name, 'SHA-256', sha256(raw).hexdigest())
    uv = corner_uv(read_mesh(z.read(BASE+'.vab')), topology)
    return dict(package=VAR, license=meta['licenseType'], author=meta['creatorName'],
                preset=PRESET, params=params, uv=uv,
                normal=dict(name=name, mime='image/png', size=8192, linear=True, data=encode(raw)))


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--vam', type=Path, required=True)
    parser.add_argument('--var', type=Path, help='Override the installed VAR location')
    parser.add_argument('--out', type=Path, default=ROOT/'.research/geoshell-oil.json')
    args = parser.parse_args()
    topology = runpy.run_path(str(ROOT/'tools/import-sam-uv.py'))['project_topology']()
    with ZipFile(args.var or args.vam/'AddonPackages'/VAR) as z:
        data = pack(z, topology)
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_text(json.dumps(data, separators=(',', ':'), allow_nan=False), encoding='utf8')
    print(args.out, args.out.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
