"""Rebuild the local upper-body reference and test motion, using only numeric data.
python -B tools/import-milk.py --vam /path/to/VaM
Requires numpy, UnityPy, node and the two licensed packages in AddonPackages.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
from zipfile import ZipFile
import zlib

import numpy as np
import UnityPy

ROOT = Path(__file__).resolve().parents[1]
reader = runpy.run_path(str(ROOT/'tools/read-vam-figures.py'))
native = runpy.run_path(str(ROOT/'tools/import-native-torso.py'))
nodes = runpy.run_path(str(ROOT/'tools/import-vam-nodes.py'))
N = 21556
CM = np.array([-100., 100., 100.])
JOINTS = (*native['JOINTS'], 'rPectoral', 'lPectoral', 'chest')
MILK = 'PetaZwega.Milk_Truck_Arrival.4'
SAM = 'PetaZwega.Sam.10'
VAP = 'Custom/Atom/Person/BreastPhysics/Preset_Milk Truck Arrival Default Physics.vap'
SCENE = 'Saves/scene/Milk Truck Arrival/Milk Truck Arrival.json'


def read(z, key):
    return json.loads(z.read(key).decode('utf-8-sig'))


def fields(atom):
    return {s['id']: s for s in atom['storables']}


def external(z, path):
    meta = read(z, path)
    raw = z.read(path[:-1]+'b')
    count = int.from_bytes(raw[:4], 'little')
    data = np.frombuffer(raw, offset=4, dtype=[('id', '<i4'), ('xyz', '<f4', 3)])
    ids = data['id']
    if (len(data) != count or count != int(meta['numDeltas']) or ids.min() < 0 or ids.max() >= N
            or len(set(ids)) != count or not np.isfinite(data['xyz']).all()):
        raise ValueError(path)
    rules = [dict(targetType=1+'XYZ'.index(r['targetType'][-1]), target=r['target'], multiplier=float(r['multiplier']))
             for r in meta['formulas'] if r['targetType'].startswith('BoneCenter')]
    return meta['id'], meta['region'], ids, data['xyz'].astype(float), rules


def verify_topology(directory, polygons):
    # Compare the current bundle with every retained polygon corner, target, anchor,
    # link and influence, plus all slot assignments and local multipliers.
    js = """
import {nativeArray as a} from './src/nativeTorsoData.js'
import {vamNodes as v} from './src/vamNodesData.js'
console.log(JSON.stringify({sets:v.sets,poly:[...a('poly_ids')],flat:[...a('poly_flat')],ids:[...a('ids')]}))
"""
    ref = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=ROOT))
    assert [i for p in ref['poly'] for i in polygons[p]] == ref['flat']
    mesh = nodes['native_mesh'](directory)
    records = [(i, slot, s) for i, g in enumerate('ABCD') for slot in mesh['group'+g+'Slots']
               for s in mesh['_softVerticesGroups'][slot]['_softVerticesSets']]
    order = {s['_uid']: j for j, (_, _, s) in enumerate(records)}
    assert len(order) == len(ref['sets']) == 222
    for (i, slot, s), old in zip(records, ref['sets'], strict=True):
        assert (old['group'], old['slot'], old['sourceTarget'], old['sourceAnchor'], old['sourceInfluence'],
                old['links']) == (i, slot, s['targetVertex'], s['anchorVertex'], s['influenceVertices'],
                                  [order[k] for k in s['_links']])
        assert np.allclose([old['localSpring'], old['size'], old['limit']],
                           [s['springMultiplier'], s['sizeMultiplier'], s['limitMultiplier']])
    print('Verified', len(ref['poly']), 'polygons and', len(order), 'sets against f_c and a_per')
    return np.array(ref['ids'])


def impact_drivers(directory, src, weights):
    # BreastInOut measures each pectoral transform relative to its starting Z.
    person = UnityPy.load(str(directory/'a_per'))
    objects = {v.path_id:v for v in person.objects}
    def linked(row, key):
        return objects[row[key]['m_PathID']].read_typetree()
    drivers = {}
    for obj in objects.values():
        if obj.type.name != 'MonoBehaviour' or not any(n.m_Name=='morph1Name'
                for n in obj.serialized_type.nodes.m_Children):
            continue
        row = obj.read_typetree()
        if row['morph1Name'] not in ('!L Impact Front1', '!R Impact Front1'):
            continue
        if linked(row, 'm_GameObject')['m_Name'] != 'BreastInOut':
            continue
        t = linked(row, 'movingTransform')
        bone = linked(t, 'm_GameObject')['m_Name']
        assert row['m_Enabled'] and row['updateEnabled'] and row['distanceAxis']==2
        assert row['morph1Low']==-1 and row['morph1High']==1 and row['_multiplier']==1
        assert np.allclose([row['distanceLow'],row['distanceHigh']],[.03,-.03])
        start = t['m_LocalPosition']['z']
        name = 'Breast Impact Front1 '+('Left' if bone=='lPectoral' else 'Right')
        saved = float(src[bone]['position']['z'])
        assert abs((saved-start)/row['distanceHigh']-weights[name])<1.e-6
        drivers[bone] = dict(startZ=start, savedZ=saved, fullTravelCm=round(-100*row['distanceHigh'],6))
    assert sorted(drivers)==['lPectoral','rPectoral']
    return drivers


def generate(vam, z, sam):
    directory = vam/'VaM_Data/StreamingAssets'
    scene = read(z, SCENE)
    atoms = {a['id']: a for a in scene['atoms']}
    src = fields(atoms['Sam'])
    scale = float(src['rescaleObject']['scale'])
    assert scale == .92
    saved = fields(read(z, VAP))
    for key, obj in saved.items():
        assert all(src[key].get(k, v) == v for k, v in obj.items())
    assert sum(len(o)-1 for o in saved.values()) == 34
    controls = {m['name']: m for m in src['geometry']['morphs'] if float(m.get('value', 0))}
    assert controls['Sam']['uid'].endswith('/Sam-c78263ab.vmi')
    pts, polys = reader['base_mesh'](directory/'f_c')
    ids = verify_topology(directory, polys)
    joints = native['read_pivots'](directory, JOINTS)
    names = {name for name, m in controls.items() if ':/' not in m['uid']}
    bank = reader['morph_bank'](directory/'f_mb', names, ui_names=True)
    assert not names - bank.keys()
    for key, var in [('Sam', sam), ('Breast diameter', z)]:
        bank[key] = external(var, controls[key]['uid'].split(':/')[1])
    assert len(bank['Sam'][2]) == N and len(bank['Breast diameter'][2]) == 1146
    # Only the 13 lower boundary rows of this scene morph belong to the torso.
    waist = 'deepbulge_bot'
    label, region, rows, xyz, rules = external(z, controls[waist]['uid'].split(':/')[1])
    mask = np.isin(rows, ids)
    assert mask.sum() == 13
    bank[waist] = label, region, rows[mask], xyz[mask], rules
    streams, weights, joint_controls = {}, {}, {}
    for name, m in controls.items():
        if name not in bank or 'genital' in m['uid'].lower() or 'Labia' in name:
            continue
        internal, region, rows, change, rules = bank[name]
        bones = np.zeros_like(joints)
        for rule in rules:
            axis, bone = rule['targetType'], rule['target']
            if axis in (1, 2, 3) and bone in JOINTS:
                bones[JOINTS.index(bone), axis-1] += rule['multiplier']
        if not np.any(bones) and not len(np.intersect1d(ids, rows)):
            continue
        value = float(m['value'])
        weights[name] = value
        points = np.zeros_like(pts)
        points[rows] = change
        streams[name] = points
        joint_controls[name] = bones
        pts += points*value
        joints += bones*value
    # Match the scene exactly at reset. Away from reset, use exact endpoint
    # interpolation for each channel. The packed linear combination is equivalent
    # to summing the individual sources, including their tiny rounding offsets.
    drivers = impact_drivers(directory, src, weights)
    left, right = ('Breast Impact Front1 '+side for side in ('Left','Right'))
    neutral = pts - streams[left]*weights[left] - streams[right]*weights[right]
    data = {'sam': pts, 'joints': joints, 'unloaded':neutral,
            'impactLeft':streams[left], 'impactRight':streams[right]}
    sliders = {}
    for key, atom, count in [('samShape', 'UISlider#2', 9), ('samFat', 'UISlider#3', 5)]:
        t = fields(atoms[atom])['Trigger']
        value = float(t['value'])
        actions = t['trigger']['transitionActions']
        assert len(actions) == count
        mapping = []
        delta, bias = np.zeros_like(pts), np.zeros_like(pts)
        for a in actions:
            assert a['receiverAtom'] == 'Sam' and a['receiver'] == 'geometry'
            name = a['receiverTargetName'].removeprefix('morph: ')
            start, end = float(a['startValue']), float(a['endValue'])
            err = start + value*(end-start) - weights[name]
            assert abs(err) < 1.e-6 and not np.any(joint_controls[name])
            mapping.append([name, start, end, weights[name]])
            delta += streams[name]*(end-start)
            bias += streams[name]*err
        data[key], data[key+'Bias'] = delta, bias
        sliders[key] = dict(value=value, mapping=mapping)
        print(key, 'max default weight difference', max(abs(a+value*(b-a)-v) for _, a,b,v in mapping))
    anim = fields(atoms['Penetration'])['AnimationPattern']
    steps = [fields(atoms[k]) for k in anim['steps']]
    times = [float(step['Step']['transitionToTime'])/float(anim['speed']) for step in steps]
    v = np.diff([[float(s['control']['position'][axis])*100 for axis in 'xyz'] for s in steps], axis=0)[0]
    motion = dict(duration=sum(times), first=times[0], height=v[1], stroke=np.hypot(v[0],v[2]))
    # Positions are packed at the saved Person scale. Do not reapply worldScale.
    final = {key: np.ascontiguousarray(arr*CM*scale, dtype='<f4') for key, arr in data.items()}
    assert final['joints'][0, 0] < 0 < final['joints'][2, 0]
    assert np.isfinite(final['sam']).all()
    profile = dict(scale=scale, drivers=drivers, sliders=sliders, motion=motion, weights=weights, joints=JOINTS,
                   vap=read(z, VAP), vapSHA256=hashlib.sha256(z.read(VAP)).hexdigest())
    pack = {k: base64.b64encode(zlib.compress(x.tobytes(), 9, wbits=-15)).decode() for k,x in final.items()}
    print(len(weights), 'active sources', 'joints', final['joints'].tolist(), 'motion', motion)
    return profile, pack


def main():
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--vam', type=Path, required=True)
    args = arg.parse_args()
    with ZipFile(args.vam/'AddonPackages'/(MILK+'.var')) as z, ZipFile(args.vam/'AddonPackages'/(SAM+'.var')) as sam:
        assert read(z, 'meta.json')['licenseType']=='CC BY-NC' and read(sam, 'meta.json')['licenseType']=='CC BY'
        profile, pack = generate(args.vam, z, sam)
    comment = ('// Generated by tools/import-milk.py. PetaZwega • Milk Truck Arrival 2.1 (CC BY-NC) / Sam (CC BY).\n'
               '// Local numerical adaptation, X reflected, centimetres. No textures or scene scripts.\n')
    (ROOT/'src/milkData.js').write_text(comment+'export const milk='+json.dumps(profile, indent=2)+
        '\nexport const streams='+json.dumps(pack, indent=2)+'\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
