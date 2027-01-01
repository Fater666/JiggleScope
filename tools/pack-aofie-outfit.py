"""Prepare the two local garments selected by AofieScene. No plugin code is loaded."""
import argparse
import base64
import colorsys
import json
from pathlib import Path
import re
import runpy
from zipfile import ZipFile
import zlib

import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

from vam_garment import read_mesh

ROOT = Path(__file__).resolve().parents[1]


def encode(data):
    return base64.b64encode(data).decode('ascii')


def stream(a, dtype):
    return encode(zlib.compress(np.asarray(a, dtype=dtype).tobytes(), 9, wbits=-15))


def normals(v):
    a, b, c = v.transpose(1, 0, 2)
    n = np.cross(b-a, c-a)
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1)[:, None])


def body(vam):
    meshes = runpy.run_path(str(ROOT/'tools/import-sam-uv.py'))['meshes']
    mesh, merged = meshes(vam/'VaM_Data/StreamingAssets')
    original = np.array([[v[k] for k in 'xyz'] for v in merged['_baseVertices']])*[-100, 100, 100]
    triangles = np.array([[f[0], f[j], f[j+1]]
                          for p in sorted(merged['_basePolyList'], key=lambda item: item['materialNum'])
                          for f in [p['vertices']] for j in range(1, len(f)-1)])
    # Recover the exact control IDs of the local PMX body through its UV chart.
    source = (ROOT/'src/aofieFullData.js').read_text(encoding='utf8')
    info = json.loads(re.search(r'export const fullInfo=(.*)', source)[1])
    n = info['vertices']
    binary = zlib.decompress(base64.b64decode(re.search(r'export const fullPacked="(.*?)"', source)[1]), -15)
    pos = np.frombuffer(binary, '<i2', count=3*n).reshape(3, n).T / 175
    norm = np.frombuffer(binary, 'i1', offset=6*n, count=3*n).reshape(3, n).T / 127
    chart = np.frombuffer(binary, '<u2', offset=9*n, count=2*n).reshape(2, n).T / 65535
    uv = np.array([[v['x'], 1-v['y']] for v in mesh['_OrigUV']])
    control = np.arange(len(uv))
    for seam in mesh['_baseVerticesToUVVertices']:
        control[seam['tovert']] = seam['fromvert']
    dist, ids = cKDTree(uv).query(chart, k=2)
    if dist[:, 0].max() > 1.12e-5 or dist[:, 1].min() < 1.12e-5:
        raise ValueError('Incompatible full-body UV charts')
    ids = control[ids[:, 0]]
    # The full rig omits some of the merged mesh. Extend the displacement
    # field onto those control points from their nearest retained neighbours.
    fitted = np.zeros_like(original)
    fitted[ids] = pos
    missing = np.setdiff1d(np.arange(len(original)), ids)
    d, rows = cKDTree(original[ids]).query(original[missing], k=8)
    w = 1/(.04+d**2)
    shift = (pos-original[ids])[rows]
    fitted[missing] = original[missing] + (shift*w[:, :, None]).sum(1)/w.sum(1)[:, None]
    return original, triangles, fitted, pos, norm


def project_body(v, tri, w, offset=0., thickness=0.):
    a, b, c = v[w[:, 1:4].astype(int)].transpose(1, 0, 2)
    normal = normals(v[tri])
    t = (a+b+c)/3-a
    # Reflected X also changes the handedness of the second tangent.
    return (a + normal*(w[:, 4:5]+offset+w[:, 7:8]*thickness)*100
            + t*(w[:, 5:6]+w[:, 8:9]*thickness)
            - np.cross(t, normal)*(w[:, 6:7]+w[:, 9:10]*thickness))


def full_fit(base, wrap, tri, mesh, config, body_data, top):
    original, _, fitted, pos, norm = body_data
    check = project_body(original, tri, wrap)
    if np.median(np.linalg.norm(check-base, axis=1)) > .002:
        raise ValueError('Wrap does not match garment rest coordinates')
    target = project_body(fitted, tri, wrap, float(config['surfaceOffset']),
                          float(config['additionalThicknessMultiplier']))
    # Smooth the morph displacements on the welded garment, preserving folds
    # and hems in its source pattern. Keep a margin above the moving skin.
    t = np.array([f[1] for f in mesh['faces']])
    edges = csr_matrix((np.ones(t.size), (t.ravel(), np.roll(t, 1, axis=1).ravel())),
                       shape=(len(base), len(base)))
    edges = edges.maximum(edges.T)
    edges = edges.multiply(1/edges.sum(axis=1)).tocsr()
    tree = cKDTree(pos)
    delta = target-base
    for _ in range(18 if top else 7):
        delta += .48*(edges@delta-delta)
    target = base+delta
    for step in range(6):
        d, ids = tree.query(target, k=8)
        weights = 1/(.25+d*d)**2
        weights /= weights.sum(1)[:, None]
        normal = (norm[ids]*weights[:, :, None]).sum(1)
        normal /= np.maximum(.01, np.linalg.norm(normal, axis=1))[:, None]
        # A weighted mean can cut across a convex tip between two coarse
        # triangles. Keep the outermost sample on the local normal instead.
        height = ((target[:, None, :]-pos[ids])*normal[:, None, :]).sum(2)
        if top:
            # Reserve more room where the coarse cloth spans the rounded
            # front. The full-body rig has no per-frame contact projection.
            front = np.clip((target[:, 2]-8)/8, 0, 1)
            margin = .58+.58*front*np.exp(-((target[:, 1]-3)/7)**2)
            gap = np.maximum(0, margin-height.min(1))
        else:
            # Around the leg openings, neighbours on the opposite thigh
            # must not displace a hem bound to this side.
            gap = np.maximum(0, .46-(height*weights).sum(1))
        target += normal*gap[:, None]
        if step < 5:
            delta = target-base
            target += .44*(edges@delta-delta)
    # Blend the four nearest body samples for bone and tissue weights.
    d, ids = tree.query(target, k=4)
    weights = 1/(.16+d*d)
    weights /= weights.sum(1)[:, None]
    return dict(full=stream(target, '<f4'), anchors=stream(ids, '<u2'), weights=stream(weights, '<f4'))


def material_slot(m):
    def rgb(key):
        return colorsys.hsv_to_rgb(*(float(m[key][k]) for k in 'hsv'))

    def transform(index):
        return [float(m[f'customTexture{index}{name}'])
                for name in ('TileX', 'TileY', 'OffsetX', 'OffsetY')]

    # These three materials have opaque alpha. Each of the other texture
    # properties has its own UV transform, including the trim's normal tile.
    if m.get('customTexture_AlphaTex') or float(m['Alpha Adjust']) != 0:
        raise ValueError('Expected an opaque AofieScene garment')
    slot = dict(color='#'+''.join(f'{round(x*255):02x}' for x in rgb('Diffuse Color')),
                specColor=rgb('Specular Color'), subColor=rgb('Subsurface Color'),
                offset=float(m['Diffuse Texture Offset']), bump=float(m['Diffuse Bumpiness']),
                specBump=float(m['Specular Bumpiness']), spec=float(m['Specular Intensity']),
                specOffset=float(m['Specular Texture Offset']), gloss=float(m['Gloss']),
                glossOffset=float(m['Gloss Texture Offset']), fresnel=float(m['Specular Fresnel']),
                iblFilter=float(m['Global Illumination Filter']))
    for index, key in [(1, 'MainTex'), (2, 'SpecTex'), (3, 'GlossTex'), (5, 'BumpMap')]:
        if m.get('customTexture_'+key):
            slot[key] = m['customTexture_'+key]
            slot[key+'ST'] = transform(index)
    return slot


def garment(folder, profile, record, body_data, top):
    name, path = record['id'].split(':/')
    candidates = list(folder.rglob(name.removesuffix('.latest')+'.*.var'))
    package = max(candidates, key=lambda f: int(f.stem.rsplit('.', 1)[1]))
    with ZipFile(package) as z:
        meta = json.loads(z.read('meta.json'))
        item = json.loads(z.read(path))['uid']
        if item != record['internalId']:
            raise ValueError('Unexpected clothing ID')
        mesh = read_mesh(z.read(path[:-1]+'b'))
        fields = {s['id'][len(item):]: {**s, **profile.get(s['id'], {})}
                  for s in json.loads(z.read(path[:-1]+'j'))['storables']}
        # Mesh draw groups follow the VAB material table, not JSON field order.
        names = ['Combined'] if top else mesh['materials']
        material = [fields['Material'+name] for name in names]
        maps = {}
        slots = []
        for m in material:
            slot = material_slot(m)
            for key in ['MainTex', 'BumpMap', 'SpecTex', 'GlossTex']:
                filename = slot.get(key)
                if not filename:
                    continue
                maps[filename] = encode(z.read(path.rsplit('/', 1)[0]+'/'+filename))
            slots.append(slot)
    base = np.array(mesh['positions'])*[-100, 100, 100]
    wrap = np.array(mesh['wrap'])
    ids = wrap[:, 1:4].astype(int)
    tri = body_data[1][wrap[:, 0].astype(int)]
    if not np.array_equal(np.sort(tri), np.sort(ids)):
        raise ValueError('The VAR targets a different Genesis topology')
    full = full_fit(base, wrap, tri, mesh, fields['WrapControl'], body_data, top)
    # Split UVs only on the rendering side. Reverse Unity winding for -X.
    faces = sorted(mesh['faces'], key=lambda f: f[0])
    groups = [sum(f[0] == i for f in faces)*3 for i in range(len(slots))]
    result = dict(package=package.name, license=meta['licenseType'], uid=item, slots=slots,
                  maps=maps, groups=groups, sim=fields['Sim'], wrap=fields['WrapControl'],
                  uv=stream(mesh['uv'], '<f4'), seam=stream(mesh['uv_to_vertex'], '<u2'),
                  index=stream([f[2][::-1] for f in faces], '<u2'), **full)
    if top:
        # Store triangle orientation separately since the wrap orders by distance.
        positive = (np.roll(tri, -1, axis=1)[tri == ids[:, :1]] == ids[:, 1])
        projections = wrap[:, 4:7]*[100, 1, -1]
        projections[:, [0, 2]] *= np.where(positive, 1, -1)[:, None]
        result.update(raw=stream(base, '<f4'), body=stream(ids, '<u2'), projection=stream(projections, '<f4'))
    print(item, package.name, len(base), 'vertices,', len(faces), 'triangles,', slots[0]['color'])
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--vam', type=Path, required=True)
    parser.add_argument('--out', type=Path, default=ROOT/'.research/aofie-outfit.json')
    args = parser.parse_args()
    folder = args.vam/'AddonPackages'
    with ZipFile(next(folder.rglob('Lox.Aofie_V2.2.var'))) as z:
        scene = json.loads(z.read('Saves/scene/Player/AofieScene.json'))
        person = next(a for a in scene['atoms'] if a['id']=='Aofie' and a['type']=='Person')
        profile = {s['id']: s for s in person['storables']}
        clothes = {c['internalId']: c for c in profile['geometry']['clothing'] if c['enabled']=='true'}
    data = body(args.vam)
    result = dict(scene='Lox.Aofie_V2.2.var', license='CC BY-NC-SA',
                  top=garment(folder, profile, clothes['xxxa:LooseCropTop'], data, True),
                  bottom=garment(folder, profile, clothes['maru01:panty014'], data, False))
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_text(json.dumps(result, separators=(',', ':'), allow_nan=False), encoding='utf8')


if __name__ == '__main__':
    main()
