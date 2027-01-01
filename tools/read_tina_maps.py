"""Read five existing linear map streams for the Sam study, no image conversion.

Run from any working directory. The default operation verifies the installed
bundles in memory and writes only numeric metadata beside this script.
--raw additionally copies the exact BC payloads, including all native mips,
into a private raw/ directory beside the script. No raster files are made.
This tool never imports the image converter or calls Texture2D.image.
"""
import argparse
import hashlib
import json
from pathlib import Path

import UnityPy
from UnityPy.enums import TextureFormat

HERE = Path(__file__).resolve().parent
MATERIAL = "CAB-231962f23f56d855d9ced0afbfa9c821"
SLOTS = {17:"limbs",18:"torso",19:"torso",20:"torso",21:"torso",22:"limbs"}
CHANNELS = {"_BumpMap":"N","_GlossTex":"G","_SpecTex":"S"}
TINA = {
    "torsoN": -9027505476326985919,
    "torsoG": -3634236675485392755,
    "torsoS": -1019162998101203026,
    "limbsN": -4921013794516062000,
    "limbsG": 8623269658758509489,
}
REPLACED = {"limbsS": 5743353224410057837}
BUNDLE_HASHES = {
    "f_rti":"74f9e179596558af11583ffaaba812fe54f5f9adf1518633c91acd578cbf4a9f",
    "f_rti_mat":"09e6c7caefbde5a0c784590b016a2b8a95b72c5be34627ae8c7754c6a01d4fa5",
}
def sha(data):
    return hashlib.sha256(data).hexdigest()

def validate(base):
    for bundle, expected in BUNDLE_HASHES.items():
        with (base/bundle).open('rb') as src:
            if hashlib.file_digest(src,'sha256').hexdigest() != expected:
                raise ValueError("Unexpected local bundle: "+bundle)

def read_maps(base):
    """Return a JSON-compatible metadata object and the existing byte strings."""
    validate(base)
    e = UnityPy.load(str(base/'f_rti'))
    m = UnityPy.load(str(base/'f_rti_mat'))
    objects = {o.path_id:o for o in e.objects}
    mats = {o.path_id:o for o in m.objects}
    character = objects[1364072128148760253].read_typetree()
    control = objects[-899848304690615819].read_typetree()
    mesh = objects[-1524998911547368961].read_typetree()
    skin = objects[-7131059811978612029].read_typetree()
    assert character['m_Name']=='RenTina' and control['uvSetName']=='Base Female'
    assert objects[-1524998911547368961].assets_file.externals[0].path.lower().endswith('/'+MATERIAL.lower())
    info = dict(bundles=BUNDLE_HASHES,controller="-899848304690615819",uvSet=control['uvSetName'],
                sourceResource=MATERIAL+'.resS',byteOrder="unchanged Unity BC blocks, original UV order",
                replaced={"limbsS":"Blank.jpg"},slots={},maps={})
    for i,part in SLOTS.items():
        assert i in control['torsoMaterialNums' if part=='torso' else 'limbMaterialNums']
        p = mesh['materials'][i]
        assert p==skin['GPUmaterials'][i] and p['m_FileID']==1
        mat = mats[p['m_PathID']].read_typetree()
        tex = dict(mat['m_SavedProperties']['m_TexEnvs'])
        rec = dict(name=mat['m_Name'],material=str(p['m_PathID']),shader=str(mat['m_Shader']['m_PathID']),refs={})
        for prop,letter in CHANNELS.items():
            expected = (TINA|REPLACED)[part+letter]
            t = tex[prop]
            assert t['m_Texture']=={'m_FileID':0,'m_PathID':expected}
            assert t['m_Scale']==dict(x=1,y=1) and t['m_Offset']==dict(x=0,y=0)
            rec['refs'][prop] = str(expected)
        info['slots'][str(i)] = rec
    readers = {k:v for b in m.files.values() for k,v in b.files.items()}
    stream = readers[MATERIAL+'.resS']
    payloads = {}
    for label, id_ in TINA.items():
        obj = mats[id_]
        assert obj.type.name=='Texture2D' and obj.assets_file.name==MATERIAL
        meta = obj.read_typetree()
        source = meta['m_StreamData']
        assert source['path'].endswith('/'+MATERIAL+'.resS') and meta['m_ColorSpace']==0
        fmt = TextureFormat(meta['m_TextureFormat']).name
        assert fmt==('DXT5' if label.endswith('N') else 'DXT1')
        w,h = meta['m_Width'],meta['m_Height']
        assert (w,h,meta['m_MipCount'])==(4096,4096,13)
        begin,size = source['offset'],source['size']
        assert begin>=0 and size==meta['m_CompleteImageSize'] and begin+size<=stream.Length
        stream.Position=begin
        data=bytes(stream.read_bytes(size))
        assert len(data)==size
        mips=[]
        idx=0
        for level in range(meta['m_MipCount']):
            length=((w+3)//4)*((h+3)//4)*(16 if fmt=='DXT5' else 8)
            mips.append(dict(level=level,w=w,h=h,offset=idx,length=length,sha256=sha(data[idx:idx+length])))
            idx+=length
            w=max(1,w//2);h=max(1,h//2)
        assert idx==len(data)
        info['maps'][label]=dict(name=meta['m_Name'],texture=str(id_),fmt=fmt,
            formatCode=meta['m_TextureFormat'],linear=True,settings=meta['m_TextureSettings'],
            resourceOffset=begin,length=size,sha256=sha(data),mips=mips)
        payloads[label]=data
    return info,payloads

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--assets',type=Path,required=True)
    ap.add_argument('--raw',action='store_true')
    args=ap.parse_args()
    info,payloads=read_maps(args.assets)
    for key,data in payloads.items():
        print(key,len(data),sha(data))
        if args.raw:
            dst=HERE/'raw'/(key+'.bin')
            dst.parent.mkdir(exist_ok=True)
            if dst.is_file():
                if sha(dst.read_bytes())!=sha(data): raise FileExistsError(dst)
                continue
            with dst.open('xb') as out:
                out.write(data)
    (HERE/'tina-maps.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf-8')

if __name__=='__main__':
    main()
