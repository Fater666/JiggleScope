"""Reproduce the three morphed Sam reference bones used in personAxes.js.
Reads an installed local sample. Requires UnityPy, scipy and numpy.
"""
from argparse import ArgumentParser
import json
from pathlib import Path
import runpy
from zipfile import ZipFile
import UnityPy
import numpy as np
from scipy.spatial.transform import Rotation

root=Path(__file__).resolve().parents[1]
milk=runpy.run_path(str(root/'tools/import-milk.py'))
parser=ArgumentParser(description=__doc__)
parser.add_argument('--vam',required=True,type=Path)
parser.add_argument('--out',type=Path)
args=parser.parse_args()
d=args.vam/'VaM_Data/StreamingAssets'
with ZipFile(args.vam/'AddonPackages'/(milk['MILK']+'.var')) as z:
    scene=milk['read'](z,milk['SCENE'])
    items=milk['fields'](next(a for a in scene['atoms'] if a['id']=='Sam'))
with ZipFile(args.vam/'AddonPackages'/(milk['SAM']+'.var')) as z:
    external=milk['read'](z,'Custom/Atom/Person/Morphs/female/Sam-c78263ab.vmi')
objects={o.path_id:o for o in UnityPy.load(str(d/'a_per')).objects}
weights={x['name']:float(x['value']) for x in items['geometry']['morphs'] if float(x.get('value',0)) and ':/' not in x['uid']}
bank=milk['reader']['morph_bank'](d/'f_mb',set(weights),ui_names=True)
order='BoneCenterX BoneCenterY BoneCenterZ OrientationX OrientationY OrientationZ'.split()
result={}
for name,key in [('chest',1547310183492565079),('rPectoral',-7664197743330439869),('lPectoral',4032417370939693295)]:
    bone=objects[key].read_typetree()
    assert bone['_id']==name
    position=np.array([bone['_worldPosition'][i] for i in 'xyz'])
    angles=np.array([bone['_worldOrientation'][i] for i in 'xyz'])
    for control,(_,_,_,_,rules) in bank.items():
        for rule in rules:
            if rule['target']!=name:continue
            n=rule['targetType']
            if 1<=n<=3:position[n-1]+=rule['multiplier']*weights[control]
            if 4<=n<=6:angles[n-4]+=rule['multiplier']*weights[control]
    for rule in external['formulas']:
        if rule['target']!=name:continue
        n=order.index(rule['targetType'])
        (position if n<3 else angles)[n%3]+=float(rule['multiplier'])
    r=Rotation.from_euler('xyz',angles,degrees=True)
    row=result[name]=dict(position=position.tolist(),angle=angles.tolist(),quat=r.as_quat().tolist())
    if name=='chest':
        centre=position
        chest=r
    else:
        local=chest.inv()*r
        row.update(anchor=chest.inv().apply(position-centre).tolist(),localQuat=local.as_quat().tolist(),
                   forward=local.apply([0,0,1]).tolist(),center=local.apply([0,.02,.186]).tolist())
reference=json.loads((root/'src/personAxes.js').read_text(encoding='utf8').split('export const axes=')[1])
for key,row in result.items():
    for k,v in row.items():
        np.testing.assert_allclose(v,reference[key][k],atol=1e-9)
if args.out:args.out.write_text(json.dumps(result,indent=2),encoding='utf8')
print('Three morphed bones verified')
