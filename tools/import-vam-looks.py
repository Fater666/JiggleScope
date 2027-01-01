"""Import two VaM appearance presets into JiggleLab's upper-body control space.

python -B tools/import-vam-looks.py --vam /path/to/VaM
Requires local VaM assets, both VARs, UnityPy, NumPy and Node. Reads only
metadata, appearance JSON and numeric morphs from each VAR. The result is
an unposed mesh with morphed joint centers, without VaM's runtime posing.
"""
from argparse import ArgumentParser
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import runpy
from zipfile import ZipFile
import zlib

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
milk = runpy.run_path(str(ROOT / 'tools/import-milk.py'))
reader, joints = milk['reader'], milk['JOINTS']
LUNA = 'Mango.Moon_Priestess.1.var'
SAM = 'PetaZwega.Sam.10.var'
CHARACTERS = {'Candy': 'f_rcn', 'Tina': 'f_rti'}
PRESETS = {
    'luna': (LUNA, 'Moon Priestess', 'CC BY-NC-SA', 1.,
             'ffdd4b47acdcc1ae957d34ecc02aabeb27d2f32be0f93965fde037a7970dde3e'),
    'redux': (SAM, 'Sam REDUX', 'CC BY', .94,
              'ce4d7515d3469f0e89a9d5b398db3746adc7fc54bdda12f9b803d86c7988be7a'),
}


def read_preset(archive, key):
    package, name, license_type, scale, digest = PRESETS[key]
    meta = milk['read'](archive, 'meta.json')
    path = 'Custom/Atom/Person/Appearance/Preset_' + name + '.vap'
    if (meta['licenseType'] != license_type or
            [meta['creatorName'], meta['packageName']] != package.split('.')[:2] or
            sha256(archive.read(path)).hexdigest() != digest):
        raise ValueError('Unexpected source for ' + name)
    fields = milk['fields'](milk['read'](archive, path))
    if float(fields['rescaleObject']['scale']) != scale:
        raise ValueError('Unexpected Person scale')
    geo = fields['geometry']
    physics = {k: {field: value for field, value in fields.get(k, {}).items() if field != 'id'}
               for k in ('BreastControl', 'BreastPhysicsMesh')}
    physics['geometry'] = {k: geo[k] for k in ('useAuxBreastColliders',) if k in geo}
    profile = dict(name=name, source=package, creator=meta['creatorName'], license=license_type,
                   preset=path, vapSHA256=digest, character=geo['character'], scale=scale, physics=physics)
    # The separate graft has its own vertex IDs and must never index Genesis2Female.
    controls = [m for m in geo['morphs'] if float(m.get('value', 0))
                and not m['uid'].startswith('SELF:/Custom/Atom/Person/Morphs/female_genitalia/')]
    return profile, controls


def pack(archive, preset, bank, base, pivots, ids):
    profile, controls = preset
    points, bones = base.copy(), pivots.copy()
    shapes = {}
    for control in controls:
        uid, name, weight = control['uid'], control['name'], float(control['value'])
        if uid.startswith('SELF:/Custom/Atom/Person/Morphs/female/') and uid.endswith('.vmi'):
            entry = milk['external'](archive, uid.removeprefix('SELF:/'))
            if entry[0] != name:
                raise ValueError('Unexpected external morph ' + name)
        else:
            entry = bank[name]
        internal, _, rows, delta, rules = entry
        shifts = np.zeros_like(bones)
        for rule in rules:
            bone, axis = rule['target'], rule['targetType']
            if axis == 0:
                raise ValueError('Unresolved child morph for ' + name)
            if bone in joints and axis in (1, 2, 3):
                shifts[joints.index(bone), axis - 1] += rule['multiplier']
        overlap = np.intersect1d(rows, ids, assume_unique=True).size
        if not overlap and not shifts.any():
            continue
        shapes[name] = dict(id=internal, source=uid, weight=weight, vertices=overlap)
        points[rows] += delta * weight
        bones += shifts * weight
    # VaM source coordinates are in metres. Preserve the same multiplication
    # order as import-milk.py and apply the preset's Person scale exactly once.
    xyz = points[ids] * milk['CM'] * profile['scale']
    bones = bones * milk['CM'] * profile['scale']
    if (xyz.shape != (4398, 3) or bones.shape != (8, 3) or not np.isfinite(xyz).all()
            or not np.isfinite(bones).all() or not bones[1, 0] < bones[0, 0] < 0 < bones[2, 0] < bones[3, 0]):
        raise ValueError('Invalid figure or joint centers')
    raw = xyz.astype('<f4').tobytes()
    stream = zlib.compress(raw, 9, wbits=-15)
    decoded = np.frombuffer(zlib.decompress(stream, -15), dtype='<f4').reshape(-1, 3)
    error = np.linalg.norm(decoded - xyz, axis=1).max()
    if error > .00002:
        raise ValueError('Coordinate packing error')
    profile.update(joints=bones.ravel().tolist(), shapes=shapes, verticesSHA256=sha256(raw).hexdigest())
    print(profile['name'], list(shapes), 'max error (cm)', error, 'sha256', profile['verticesSHA256'])
    return profile, b64encode(stream).decode('ascii')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--vam', type=Path, required=True)
    parser.add_argument('--luna', type=Path, default=ROOT / '.research' / LUNA)
    args = parser.parse_args()
    directory = args.vam / 'VaM_Data/StreamingAssets'
    base, faces = reader['base_mesh'](directory / 'f_c')
    ids = milk['verify_topology'](directory, faces)
    if len(ids) != 4398 or not np.array_equal(ids, np.unique(ids)):
        raise ValueError('Expected 4398 unique sorted native vertex IDs')
    pivots = milk['native']['read_pivots'](directory, joints)
    looks, streams = {}, {}
    with ZipFile(args.luna) as luna, ZipFile(args.vam / 'AddonPackages' / SAM) as redux:
        archives = dict(luna=luna, redux=redux)
        presets = {k: read_preset(z, k) for k, z in archives.items()}
        names = {m['name'] for _, controls in presets.values() for m in controls if ':/' not in m['uid']}
        bank = reader['morph_bank'](directory / 'f_mb', names, ui_names=True)
        for key, archive in archives.items():
            # Match the selected VaM figure before applying common control IDs.
            profile, _ = presets[key]
            bundle = CHARACTERS[profile['character']]
            vertices, polygons = reader['base_mesh'](directory / bundle)
            if polygons != faces or not np.array_equal(vertices, base):
                raise ValueError('Incompatible Genesis2Female base in ' + bundle)
            looks[key], streams[key] = pack(archive, presets[key], bank, base, pivots, ids)
    header = ('// Generated by tools/import-vam-looks.py from local VaM 1.22.0.3 and appearance presets.\n'
              '// Mango / Moon Priestess (Luna), CC BY-NC-SA. PetaZwega / Sam REDUX, CC BY.\n'
              '// Upper-body adaptation in reflected-X cm, scaled once. Raw DEFLATE, little-endian\n'
              "// float32 XYZ in nativeArray('ids') order. Joint centers in import-milk.py JOINTS order.\n")
    code = header + 'export const looks=' + json.dumps(looks, allow_nan=False, indent=2) + '\n'
    code += 'export const lookStreams=' + json.dumps(streams, indent=2) + '\n'
    (ROOT / 'src/vamLooksData.js').write_text(code, encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
