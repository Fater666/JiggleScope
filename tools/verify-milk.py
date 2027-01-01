"""Compare web controls with a fresh direct evaluation from both licensed VARs.
Usage: python -B tools/verify-milk.py --vam /path/to/VaM [--out path/to/exports]
"""
import argparse
import json
from pathlib import Path
import runpy
import struct
import subprocess
from zipfile import ZipFile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
source = runpy.run_path(str(ROOT/'tools/import-milk.py'))


def node(code):
    return subprocess.check_output(['node', '--input-type=module', '-e', code], cwd=ROOT)


def compare(directory, scene, sam, out):
    atoms = {a['id']:a for a in source['read'](scene, source['SCENE'])['atoms']}
    src = source['fields'](atoms['Sam'])
    controls = {o['name']:o for o in src['geometry']['morphs'] if float(o.get('value', 0))}
    profile = json.loads(node("import {milk} from './src/milk.js';console.log(JSON.stringify(milk))"))
    keys = set(profile['weights'])
    bank = source['reader']['morph_bank'](directory/'f_mb',
        keys.difference(['Breast diameter','deepbulge_bot','Sam']), ui_names=True)
    base, _ = source['reader']['base_mesh'](directory/'f_c')
    ids = np.array(json.loads(node("import {nativeArray} from './src/nativeTorsoData.js';"
                                   "console.log(JSON.stringify([...nativeArray('ids')]))")))
    assert len(ids)==4398
    changes = {}
    for key in keys:
        if key in bank:
            changes[key] = bank[key][2:4]
            continue
        var = sam if key=='Sam' else scene
        data = var.read(controls[key]['uid'].split(':/')[1][:-1]+'b')
        count, = struct.unpack_from('<I',data)
        rows = list(struct.iter_unpack('<i3f',data[4:]))
        assert len(rows)==count
        changes[key] = [row[0] for row in rows], np.array([row[1:] for row in rows])
    for param in [{'samImprint':True},{},{'samShape':0},{'samShape':1},{'samFat':0},{'samFat':1},{'samShape':.79,'samFat':.12}]:
        values = {k:float(m['value']) for k,m in controls.items()}
        if not param.get('samImprint'):
            values['Breast Impact Front1 Left']=values['Breast Impact Front1 Right']=0.
        for key,t in param.items():
            if key=='samImprint':
                continue
            slider = atoms['UISlider#2' if key=='samShape' else 'UISlider#3']
            trigger = source['fields'](slider)['Trigger']['trigger']
            for action in trigger['transitionActions']:
                name = action['receiverTargetName'].removeprefix('morph: ')
                values[name] = float(action['startValue'])*(1-t)+float(action['endValue'])*t
        ref = base.copy()
        for key in sorted(keys):
            index, morph = changes[key]
            ref[index] += values[key]*morph
        ref = ref[ids]*np.array([-1,1,1])*100*float(src['rescaleObject']['scale'])
        coded = node("import {nativeShape} from './src/nativeTorso.js';"
                     "process.stdout.write(Buffer.from(nativeShape('sam',100,"+json.dumps(param)+").buffer))")
        web = np.frombuffer(coded,dtype='<f4').reshape(-1,3)[ids]
        error = np.linalg.norm(web-ref,axis=1)
        print(param, 'max(cm)',error.max(),'rms(cm)',np.sqrt(np.mean(error**2)))
        assert error.max()<.00002
    vap = source['VAP']
    assert profile['vap']==source['read'](scene,vap)
    if out:
        assert (out/Path(vap).name).read_bytes()==scene.read(vap)
        native=json.loads((out/'Sam - Milk Truck 2.1 - Clothed Jump.json').read_bytes())
        who, = [t for t in native['atoms'] if t['type']=='Person']
        blocks = source['fields'](who)
        for block in source['read'](scene,vap)['storables']:
            for key,value in block.items():
                assert value==blocks[block['id']][key]
        assert not blocks['PluginManager']['plugins']
        assert blocks['SweetTankItemControl']['enableBreastJointAdjust']=='false'
        assert [o['id'] for o in blocks['geometry']['clothing'] if o['enabled']=='true']==['Tank Top','Shorts']
        print('Native scene checked. Exported .vap is byte-identical.')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--vam',type=Path,required=True)
    parser.add_argument('--out',type=Path)
    opt=parser.parse_args()
    folder=opt.vam/'AddonPackages'
    with ZipFile(folder/(source['MILK']+'.var')) as z, ZipFile(folder/(source['SAM']+'.var')) as sam:
        compare(opt.vam/'VaM_Data/StreamingAssets',z,sam,opt.out)
