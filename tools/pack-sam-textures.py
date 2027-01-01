"""Prepare the local Sam study's original image streams without re-encoding.
Run with Python 3.11+, UnityPy. Never loads a game, plugin or assembly.
"""
from argparse import ArgumentParser
from base64 import b64encode
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
import json, zlib, colorsys
from read_tina_maps import read_maps

def digest(data):
    return sha256(data).hexdigest()

def hsv(rgb):
    return list(colorsys.hsv_to_rgb(*(float(rgb[k]) for k in 'hsv')))

def pack(data):
    return b64encode(data).decode('ascii')

def run(vam, plugin, out, veins=None):
    info,blocks=read_maps(vam/'VaM_Data/StreamingAssets')
    result={'images':{},'compressed':{}}
    package=vam/'AddonPackages'
    with ZipFile(package/'PetaZwega.Milk_Truck_Arrival.4.var') as z:
        path='Saves/scene/Milk Truck Arrival/Milk Truck Arrival.json'
        atoms=json.loads(z.read(path).decode('utf-8-sig'))['atoms']
    sam=next(a for a in atoms if a['id']=='Sam')
    params={v['id']:v for v in sam['storables']}
    assert params['geometry']['character']=='Tina'
    skins=params['skin']
    values={k:hsv(v) if isinstance(v,dict) else float(v) for k,v in skins.items() if k!='id'}
    actions=next(s for a in atoms if a['id']=='UISlider' for s in a['storables'] if s['id']=='Trigger')
    t=float(actions['value'])
    linked={}
    for a in actions['trigger']['transitionActions']:
        if a['receiverAtom']=='Sam' and a['receiver']=='skin':
            field=a['receiverTargetName']
            start,stop=float(a['startValue']),float(a['endValue'])
            assert abs(values[field]-((1-t)*start+t*stop))<.000002
            linked[field]=[start,stop]
    assert len(linked)==4
    result['profile']=dict(params=values,linked=linked,glossControl=t,shirt=hsv(params['LittleFlirtTankTopMaterial']['Diffuse Color']))
    sources={}
    def add(key,archive,path,linear):
        raw=archive.read(path)
        assert raw[:2]==b'\xff\xd8' or raw[:8]==b'\x89PNG\r\n\x1a\n'
        sources[key]=dict(path=path,sha256=digest(raw),length=len(raw),linear=linear)
        result['images'][key]=dict(data=pack(raw),mime='image/png' if path.endswith('.png') else 'image/jpeg',linear=linear)
    with ZipFile(package/'PetaZwega.Sam.10.var') as z:
        for key,field,file,linear in [
                ('torsoD','torsoDiffuseUrl','SamTorsoD.jpg',False),
                ('limbsD','limbsDiffuseUrl','SamLimbsD.jpg',False),
                ('decal','torsoDecalUrl','SamTorsoDecal.png',False),
                ('limbsS','limbsSpecularUrl','Blank.jpg',True)]:
            ref=params['textures'][field].split(':/',1)
            assert ref[0]=='PetaZwega.Sam.latest' and ref[1].endswith('/'+file)
            add(key,z,ref[1],linear)
    assert digest(plugin.read_bytes())=='cf2835be6552402d5da78c8d3c806ecd30ac97252ec28877f0a59c6a349ec694'
    with ZipFile(plugin) as z:
        for key,file in [('mask','DefaultSSSTex.png'),('torsoCompare','CompareSkin.png'),('limbsCompare','CompareLimbsSkin.png')]:
            add(key,z,'Custom/Scripts/Hunting-Succubus/'+file,True)
    # Preserve SCAMP's original PNGs. 60% of Transp25 corresponds to the
    # author's Transp15, within a single 8-bit alpha step.
    veins=veins or package/'Scamp.SCAMPs_Breast_Veins.2.var'
    assert digest(veins.read_bytes())=='9a9fa1e2dc22fc8f7923c16f33eada5d55a732ee33f75e7db4bbee1c4dfa401c'
    result['defaultVeinStyle']=8
    result['veinStyles']={}
    with ZipFile(veins) as z:
        for style in range(1,13):
            key='veins' if style==result['defaultVeinStyle'] else f'veins{style:02d}'
            add(key,z,f'Custom/Atom/Person/Textures/SCAMPs Breast Veins/Style{style:02d}Transp25.png',False)
            if key!='veins':
                result['veinStyles'][str(style)]=result['images'].pop(key)
        sources['veins'].update(package=veins.name,creator='SCAMP',license='CC BY',
                               url='https://hub.virtamate.com/resources/scamps-breast-veins.10428/')
    for key,raw in blocks.items():
        meta=info['maps'][key]
        assert digest(raw)==meta['sha256']
        chunks=[]
        for item in meta['mips']:
            part=raw[item['offset']:item['offset']+item['length']]
            assert digest(part)==item['sha256']
            chunks.append(pack(zlib.compress(part,4,wbits=-15)))
        result['compressed'][key]=dict(format=meta['fmt'],size=4096,levels=chunks)
    out.parent.mkdir(exist_ok=True,parents=True)
    out.write_text(json.dumps(result,separators=(',',':'),allow_nan=False),encoding='utf8')
    audit=dict(scene='PetaZwega.Milk_Truck_Arrival.4',character='Tina',appearance='PetaZwega.Sam.10',plugin=plugin.name,
               pluginSHA256=digest(plugin.read_bytes()),metadata=result['profile'],overrides=sources,inherited=info,packSHA256=digest(out.read_bytes()))
    out.with_suffix('.manifest.json').write_text(json.dumps(audit,indent=2),encoding='utf8')
    print(len(sources),'original images,',len(blocks),'BC surfaces,',sum(len(b['levels']) for b in result['compressed'].values()),'mips')
    print(out,out.stat().st_size,audit['packSHA256'])

if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--vam',required=True,type=Path)
    parser.add_argument('--plugin',required=True,type=Path)
    parser.add_argument('--veins',type=Path,help='SCAMP Breast Veins v1.1 VAR, if outside AddonPackages')
    parser.add_argument('--out',type=Path,default=Path('.research/hs-skin/textures/maps.json'))
    args=parser.parse_args()
    run(args.vam,args.plugin,args.out,args.veins)
