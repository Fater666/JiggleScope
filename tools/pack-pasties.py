"""Pack Korisaki's local Pasties VAR (CC BY) for JiggleLab's native Genesis skin."""
import argparse
import json
from pathlib import Path
import runpy
from zipfile import ZipFile

import numpy as np

from vam_garment import read_mesh

ROOT = Path(__file__).resolve().parents[1]
VAR = 'Korisaki.Pasties.2.var'
FOLDER = 'Custom/Clothing/Female/Korisaki/Pasties/'
PRESETS = {
    'PastiesBasic': [
        'White Full', 'ToneFullSize', 'White Small', 'ToneSmallSize',
        'Black Heart', 'Blue Heart', 'Pink Heart', 'Red Heart', 'White Heart',
        'ToneHeart', 'Star', 'Hard X', 'Soft X',
    ],
    'PastieThickEdge': ['Black', 'Blue', 'Red', 'White'],
}
outfit = runpy.run_path(str(ROOT/'tools/pack-aofie-outfit.py'))
stream = outfit['stream']


def genesis(vam):
    source = runpy.run_path(str(ROOT/'tools/import-sam-uv.py'))
    _, mesh = source['meshes'](vam/'VaM_Data/StreamingAssets')
    positions = np.array([[v[k] for k in 'xyz'] for v in mesh['_baseVertices']]) * [-100, 100, 100]
    triangles = np.array([[f[0], f[j], f[j+1]]
                          for p in sorted(mesh['_basePolyList'], key=lambda p: p['materialNum'])
                          for f in [p['vertices']] for j in range(1, len(f)-1)])
    return positions, triangles, source['project_topology']()['ids']


def reference(body, centers):
    # Resizing is done in the same Genesis rest frame as the authored wrap,
    # independent of any current character morph or animation.
    xyz, _, retained = body
    keep = np.zeros(len(retained), dtype=bool)
    for center in centers:
        keep |= np.linalg.norm(xyz[retained]-center, axis=1) <= 7
    ids = np.array(retained)[keep]
    return dict(ids=stream(ids, '<u2'), xyz=stream(xyz[ids], '<f4'))


def geometry(mesh, raw, uid, config, body):
    xyz, triangles, retained = body
    wrap = np.array(mesh['wrap'])
    ids = wrap[:, 1:4].astype(int)
    tri = triangles[wrap[:, 0].astype(int)]
    if not np.array_equal(np.sort(tri), np.sort(ids)) or np.setdiff1d(ids, retained).size:
        raise ValueError(f'{uid} needs a different Genesis topology')
    check = outfit['project_body'](xyz, tri, wrap)
    error = np.linalg.norm(check-raw, axis=1)
    if np.median(error) > .002:
        raise ValueError(f'{uid} does not match its skin wrap')

    # VaM orders each triangle by distance from the wrapped vertex. Convert its
    # frame to the renderer's reflected X axis and fold in the authored offsets.
    positive = np.roll(tri, -1, axis=1)[tri == ids[:, :1]] == ids[:, 1]
    thickness = float(config['additionalThicknessMultiplier'])
    projection = wrap[:, 4:7] + wrap[:, 7:10] * thickness
    projection[:, 0] += float(config['surfaceOffset'])
    projection *= [100, 1, -1]
    projection[:, [0, 2]] *= np.where(positive, 1, -1)[:, None]
    faces = sorted(mesh['faces'], key=lambda f: f[0])
    groups = [sum(f[0] == i for f in faces)*3 for i in range(len(mesh['materials']))]
    print(uid, len(raw), 'vertices,', len(faces), 'triangles, median wrap error', round(np.median(error), 6), 'cm')
    return dict(uid=uid, groups=groups, wrap=config, raw=stream(raw, '<f4'),
                body=stream(ids, '<u2'), projection=stream(projection, '<f4'),
                uv=stream(mesh['uv'], '<f4'), seam=stream(mesh['uv_to_vertex'], '<u2'),
                index=stream([f[2][::-1] for f in faces], '<u2'))


def material(z, source, maps):
    # The base cloth reader handles the four opaque maps. Shape masks use
    # texture 4's own UV transform and grayscale RGB, including the RGBA heart.
    slot = outfit['material_slot']({**source, 'customTexture_AlphaTex': '', 'Alpha Adjust': '0'})
    slot['alphaAdjust'] = float(source['Alpha Adjust'])
    if source['customTexture_AlphaTex']:
        slot['AlphaTex'] = source['customTexture_AlphaTex']
        slot['AlphaTexST'] = [float(source['customTexture4'+key])
                              for key in ('TileX', 'TileY', 'OffsetX', 'OffsetY')]
    for key in ('MainTex', 'BumpMap', 'SpecTex', 'GlossTex', 'AlphaTex'):
        if key not in slot:
            continue
        filename = slot[key] = slot[key].removeprefix('./')
        if filename not in maps:
            maps[filename] = outfit['encode'](z.read(FOLDER+filename))
    return slot


def pack(z, body):
    meta = json.loads(z.read('meta.json'))
    if (meta['creatorName'], meta['packageName'], meta['licenseType']) != ('Korisaki', 'Pasties', 'CC BY'):
        raise ValueError(f'Expected {VAR}')
    maps, parts, presets, centers = {}, [], [], []
    for part, (model, names) in enumerate(PRESETS.items()):
        base = FOLDER+model
        uid = json.loads(z.read(base+'.vam'))['uid']
        mesh = read_mesh(z.read(base+'.vab'))
        fields = {s['id']: s for s in json.loads(z.read(base+'.vaj'))['storables']}
        control = fields[uid+'WrapControl']
        raw = np.array(mesh['positions']) * [-100, 100, 100]
        centers.extend(raw[raw[:, 0]*side > 0].mean(axis=0) for side in (-1, 1))
        parts.append(geometry(mesh, raw, uid, control, body))
        for name in names:
            # Each VAP is self-contained. In particular, White Full explicitly
            # clears the star mask assigned in the Basic VAJ.
            preset = json.loads(z.read(base+'_'+name+'.vap'))
            params = {s['id']: s for s in preset['storables']}
            wrap = params[uid+'WrapControl']
            if any(wrap[k] != control[k] for k in ('surfaceOffset', 'additionalThicknessMultiplier')):
                raise ValueError(f'{name} requires a separate skin projection')
            slot = material(z, params[uid+'MaterialCombined'], maps)
            key = 'k'+('Edge' if model == 'PastieThickEdge' else '')+name.replace(' ', '').removesuffix('Size')
            presets.append(dict(key=key, name=name, part=part, slots=[slot],
                                wrapToSmoothedVerts=wrap['wrapToSmoothedVerts'] == 'true'))
    return dict(package=VAR, license=meta['licenseType'], author=meta['creatorName'],
                maps=maps, parts=parts, presets=presets, reference=reference(body, centers))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--vam', type=Path, required=True)
    parser.add_argument('--var', type=Path, default=ROOT/'.research'/VAR)
    parser.add_argument('--out', type=Path, default=ROOT/'.research/pasties.json')
    args = parser.parse_args()
    with ZipFile(args.var) as z:
        data = pack(z, genesis(args.vam))
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_text(json.dumps(data, separators=(',', ':'), allow_nan=False), encoding='utf8')
    print(len(data['presets']), 'presets,', len(data['maps']), 'textures,', args.out.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
