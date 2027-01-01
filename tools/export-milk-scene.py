"""Write only a dressed single-person scene and the unchanged author preset.
Uses the existing local Victoria - VaM Jump.json as a camera/light/animation template.
No process is started. No installation file is changed.
"""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile
import runpy

src = runpy.run_path(str(Path(__file__).with_name('import-milk.py')))
MILK, SAM, VAP = src['MILK'], src['SAM'], src['VAP']
read, fields = src['read'], src['fields']


def make_scene(template, z, sam):
    original = read(z, src['SCENE'])
    model = fields(next(a for a in original['atoms'] if a['id']=='Sam'))
    preset = fields(read(z,VAP))
    data = Path(__file__).resolve().parents[1]/'src/milkData.js'
    profile = json.JSONDecoder().raw_decode(data.read_text(encoding='utf8').split('export const milk=',1)[1])[0]
    assert profile['vap']==read(z,VAP)
    page = json.loads(template.read_text(encoding='utf-8-sig'))
    page['atoms'] = [a for a in page['atoms'] if a['type'] in
                     ('WindowCamera', 'CoreControl', 'PlayerNavigationPanel', 'VRController', 'InvisibleLight', 'Person')]
    for a in page['atoms']:
        if a['type']=='InvisibleLight':
            a.pop('parentAtom',None)
            a['id']=a['id'].split('/')[-1]
            a['position']=a['containerPosition']
            a['rotation']=a['containerRotation']
    actor, = [a for a in page['atoms'] if a['type']=='Person']
    actor['id']='Sam'
    safe = fields(actor)
    keep = {'control','hipControl','pelvisControl','chestControl','abdomenControl','abdomen2Control',
            'lHandControl','rHandControl','lFootControl','rFootControl','headControl','neckControl',
            'lElbowControl','rElbowControl','lKneeControl','rKneeControl','lToeControl','rToeControl',
            'lThighControl','rThighControl','lArmControl','rArmControl','lShoulderControl','rShoulderControl',
            'geometry','FemaleAnatomy','TankTopMaterial','ShortsMaterial','AnimationControl'}
    current = {k:v for k,v in safe.items() if k in keep or k.startswith(('SweetTank','SweetShorts'))}
    current['rescaleObject']=model['rescaleObject']
    current['SoftBodyPhysicsEnabler']={'id':'SoftBodyPhysicsEnabler','enabled':'true'}
    current['BreastControl']=preset['BreastControl']
    current['BreastPhysicsMesh']=preset['BreastPhysicsMesh']
    g=current['geometry']
    outfit=[c for c in g['clothing'] if c.get('enabled')=='true']
    assert [c['id'] for c in outfit]==['Tank Top','Shorts']
    g.update(preset['geometry'])
    g.update(character=model['geometry']['character'],morphs=[],hair=[],clothing=outfit,disableAnatomy='true')
    # Use the matching body/upper-body channels and omit facial posing and
    # lower-body scene effects. Pin both package IDs, including the legacy Sam.
    for item in model['geometry']['morphs']:
        name=item['name']
        if name not in profile['weights'] or name in ('Mouth Open Wide','Smile Full Face','deepbulge_bot'):
            continue
        uid=item['uid'].replace('SELF:/',MILK+':/').replace('PetaZwega.Sam.latest:/',SAM+':/')
        if ':/' in uid:
            package, path=uid.split(':/')
            archive={MILK:z,SAM:sam}[package]
            assert path in archive.namelist() and path[:-1]+'b' in archive.namelist()
        g['morphs'].append(dict(name=name,uid=uid,value=item['value']))
    assert len(g['morphs'])==35
    assert current['AnimationControl']['animationSelection']=='Exercise - Jumping Jacks'
    current['FemaleAnatomy']['enabled']='false'
    for name in ('SweetTankItemControl','SweetShortsItemControl'):
        current[name].update(enableJointSpringAndDamperAdjust='false',enableBreastJointAdjust='false',
                             enableGluteJointAdjust='false',breastJointSpringAndDamperMultiplier='1')
    for name in ('TankTopMaterial','ShortsMaterial'):
        current[name]['Alpha Adjust']='0'
    current['PluginManager']={'id':'PluginManager','plugins':{}}
    actor['storables']=list(current.values())
    for a in page['atoms']:
        for s in a['storables']:
            assert not s.get('plugins') and not s['id'].startswith('plugin#')
            assert not any(s.get('trigger',{}).values())
    raw=json.dumps(page,indent=2,ensure_ascii=False)
    assert raw.count(':/')==2 and 'Sam-c78263ab.vmi' in raw
    assert all(x not in raw.lower() for x in ('sound','audio','://','plugin#','.cslist','.mp3','self:/','textures'))
    return raw.encode('utf8')


def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('--vam',type=Path,required=True)
    args.add_argument('--out',type=Path,required=True)
    args.add_argument('--template',type=Path)
    opt=args.parse_args()
    template=opt.template or opt.vam/'Saves/scene/Victoria - VaM Jump.json'
    opt.out.mkdir(exist_ok=True,parents=True)
    with ZipFile(opt.vam/'AddonPackages'/(MILK+'.var')) as z, ZipFile(opt.vam/'AddonPackages'/(SAM+'.var')) as sam:
        files={'Sam - Milk Truck 2.1 - Clothed Jump.json':make_scene(template,z,sam),Path(VAP).name:z.read(VAP)}
        for name,raw in files.items():
            path=opt.out/name
            if path.exists() and path.read_bytes()!=raw:
                raise FileExistsError(path)
            path.write_bytes(raw)
            print(path,len(raw))


if __name__=='__main__':
    main()
