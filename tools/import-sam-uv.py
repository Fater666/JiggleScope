"""Export only the UVs used by JiggleLab's retained Genesis2Female triangles.

Usage from the project root:
python -B tools/import-sam-uv.py --vam /path/to/VaM --out src/samUvData.js

Requires Python 3.11+ and UnityPy. No texture decoding, rendering or changes to
the source installation. Coordinates remain bottom-origin for three.js textures
uploaded with flipY=true. A seam has multiple texture corners but just one source
vertex. Scene Sam selects Tina (RenTina / UV: Base Female).
"""
from argparse import ArgumentParser
from base64 import b64decode, b64encode
from collections import Counter, defaultdict
from pathlib import Path
from struct import pack, iter_unpack
import hashlib
import json
import math
import zlib

import UnityPy


def require(condition, message):
    if not condition:
        raise ValueError(message)


def project_topology():
    for root in (*Path(__file__).resolve().parents, Path.cwd()):
        path = root/'src/nativeTorsoData.js'
        if path.is_file():
            break
    else:
        raise FileNotFoundError('Run from the JiggleLab source root')
    js = path.read_text(encoding='utf-8-sig')
    data = json.JSONDecoder().raw_decode(js.split('const data=', 1)[1])[0]
    result = {}
    for k in ('poly_ids', 'poly_flat', 'poly_sizes', 'faces', 'ids'):
        raw = zlib.decompress(b64decode(data[k], validate=True), -15)
        result[k] = [i for i, in iter_unpack('<H', raw)]
    return result


def tina_identity(source):
    # Explicitly check the stock character selector's registered UV name.
    bundle = UnityPy.load(str(source/'a_per'))
    for obj in bundle.objects:
        if obj.type.name!='MonoBehaviour':
            continue
        keys = {k.m_Name for k in obj.serialized_type.nodes.m_Children}
        if not {'displayName', 'assetBundleName', 'assetName', 'UVname'} <= keys:
            continue
        v = obj.read_typetree()
        if v['displayName']=='Tina':
            require(v['assetName']=='RenTina' and v['assetBundleName']=='f_rti'
                    and v['UVname']=='UV: Base Female', 'Unexpected Tina metadata')
            print('Selector', obj.path_id, v['displayName'], v['assetName'], v['UVname'])
            return
    raise ValueError('Tina selector missing')


def meshes(source):
    env = UnityPy.load(str(source/'f_rti'))
    parts = {}
    for obj in env.objects:
        if obj.type.name!='MonoBehaviour':
            continue
        keys = {k.m_Name for k in obj.serialized_type.nodes.m_Children}
        if not {'_OrigUV', '_UVPolyList', '_basePolyList'} <= keys:
            continue
        mesh = obj.read_typetree()
        if mesh.get('sceneNodeId')=='Genesis2Female':
            key='base'
        elif mesh.get('numTargetBaseVertices')==21556:
            key='merged'
        else:
            continue
        require(not mesh['numUVPatches'], 'Unexpected UV patch')
        print('Mesh', key, obj.path_id, mesh['_numBaseVertices'], mesh['_numUVVertices'])
        parts[key] = mesh
    return parts['base'], parts['merged']


def material_zones(source, mesh):
    # Only Material records and their texture reference IDs are examined.
    obj = {o.path_id:o for o in UnityPy.load(str(source/'f_rti_mat')).objects
           if o.type.name=='Material'}
    refs = {}
    for slot in (0, 11, 17, 18, 19, 20, 21, 22):
        material = obj[mesh['materials'][slot]['m_PathID']].read_typetree()
        by_name = dict(material['m_SavedProperties']['m_TexEnvs'])
        require(by_name['_MainTex']['m_Scale']==dict(x=1,y=1)
                and by_name['_MainTex']['m_Offset']==dict(x=0,y=0), 'Unexpected UV transform')
        refs[slot] = tuple(by_name[k]['m_Texture']['m_PathID']
                           for k in ('_MainTex','_BumpMap','_SpecTex'))
    zone_by_ref = {refs[20]:0, refs[0]:1, refs[11]:2}
    require(len(zone_by_ref)==3, 'Ambiguous atlas references')
    zones={i:zone_by_ref[r] for i,r in refs.items()}
    require([zones[i] for i in range(17,23)]==[1,0,0,0,0,1], 'Unexpected atlas selection')
    print('Atlas references (torso, limbs, face)', list(zone_by_ref))
    return zones


def verify_and_pack(mesh, merged, topo, zones):
    n = mesh['_numBaseVertices']
    polygons = mesh['_basePolyList']
    uv_faces = mesh['_UVPolyList']
    uv = [(q['x'], q['y']) for q in mesh['_OrigUV']]
    require((n,len(polygons),len(uv_faces),len(uv))==(21556,21098,21098,23223),
            'Unexpected Genesis2Female topology')
    base_id = list(range(n))+[None]*(len(uv)-n)
    for pair in mesh['_baseVerticesToUVVertices']:
        src, dst, face = (pair[k] for k in ('fromvert','tovert','polyindex'))
        require(0<=src<n<=dst<len(uv) and base_id[dst] is None, 'Invalid split reference')
        require(src in polygons[face]['vertices'] and dst in uv_faces[face]['vertices'],
                'Invalid split polygon '+str(face))
        base_id[dst]=src
    require(None not in base_id, 'Missing split vertex')
    for i,idx in enumerate(base_id):
        require(mesh['_UVVertices'][i]==mesh['_baseVertices'][idx],
                'Incorrect UV position '+str(i))
    for i,(poly,face) in enumerate(zip(polygons,uv_faces,strict=True)):
        require(poly['materialNum']==face['materialNum']
                and poly['vertices']==[base_id[k] for k in face['vertices']],
                'UV face does not match base polygon '+str(i))

    # Some source faces are removed by the merged geometry. Identify retained
    # ones by their exact ordered vertex tuple and material, never by position.
    merged_lookup=defaultdict(list)
    for i,p in enumerate(merged['_basePolyList']):
        merged_lookup[(p['materialNum'],tuple(p['vertices']))].append(i)
    merged_uv=merged['_OrigUV']
    merged_split={p['tovert']:p['fromvert'] for p in merged['_baseVerticesToUVVertices']}
    source_ids=topo['poly_ids']
    require(len(source_ids)==len(set(source_ids))==4308, 'Unexpected polygon selection')
    used=defaultdict(set)
    slots=Counter()
    tris=Counter()
    indices=[]
    stream=bytearray()
    cursor=0
    for face_id,num in zip(source_ids,topo['poly_sizes'],strict=True):
        poly=polygons[face_id]
        ids=poly['vertices']
        split=uv_faces[face_id]['vertices']
        slot=poly['materialNum']
        zone=zones[slot]
        require(len(ids)==len(split)==num and num in (3,4)
                and ids==topo['poly_flat'][cursor:cursor+num],
                'Polygon selection mismatch '+str(face_id))
        cursor+=num
        matches=merged_lookup[(slot,tuple(ids))]
        require(len(matches)==1, 'Missing or ambiguous merged polygon '+str(face_id))
        m=merged['_UVPolyList'][matches[0]]
        require(m['materialNum']==slot and merged['_materialNames'][slot]==mesh['_materialNames'][slot],
                'Merged slot mismatch')
        for src,k,u in zip(ids,split,m['vertices'],strict=True):
            require(merged_split.get(u,u)==src==base_id[k], 'Seam mapping mismatch')
            require(uv[k]==(merged_uv[u]['x'],merged_uv[u]['y']), 'Merged UV mismatch')
            require(all(math.isfinite(s) and 0<=s<=1 for s in uv[k]), 'UV outside atlas')
            used[src].add((k,zone))
        slots[slot]+=1
        # Reflected X. Match the existing upper-body fan split and its
        # winding. Store one triplet per corner instead of per vertex.
        for j in range(1,num-1):
            tris[slot]+=1
            for k in (0,j,j+1):
                indices.append(ids[k])
                stream.extend(pack('<fff', *uv[split[k]], zone))
    require(cursor==len(topo['poly_flat']) and sorted(used)==topo['ids'], 'Retained ID mismatch')
    require(indices==topo['faces'] and len(indices)==8610*3, 'Triangle mismatch')
    print('Full table',len(uv_faces),'UV polygons and',len(uv)-n,'splits checked')
    print('Retained',len(source_ids),'polygons,',cursor,'polygon corners,',len(indices),'triangle corners')
    for i in sorted(slots):
        print('Slot',i,mesh['_materialNames'][i],'zone',zones[i],'polygons',slots[i],'triangles',tris[i])
    print('Retained base IDs',len(used),'distinct UV indices',len({k for v in used.values() for k,_ in v}),
          'multi-UV IDs',sum(len({k for k,_ in v})>1 for v in used.values()),
          'multi-zone IDs',sum(len({z for _,z in v})>1 for v in used.values()))
    print('Raw UV triplets SHA-256',hashlib.sha256(stream).hexdigest())
    return bytes(stream)


def main():
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('--vam',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    args=ap.parse_args()
    source=args.vam/'VaM_Data/StreamingAssets'
    tina_identity(source)
    mesh,merged=meshes(source)
    data=verify_and_pack(mesh,merged,project_topology(),material_zones(source,mesh))
    payload=b64encode(zlib.compress(data,9,wbits=-15)).decode('ascii')
    code="""// Generated by tools/import-sam-uv.py. Local VaM RenTina, UV: Base Female.
// One (u,v,zone) per nativeArray('faces') corner. Use flipY=true on upload.
// Zone 0: torso (including neck). Zone 1: limbs (including shoulders).
import {inflateSync} from 'three/addons/libs/fflate.module.js'
const uvData='PAYLOAD'
let decoded
export function samUv(){
  if(!decoded){
    const bytes=inflateSync(Uint8Array.from(atob(uvData),c=>c.charCodeAt(0)))
    if(bytes.byteLength!==8610*3*3*4)throw Error('Invalid Sam UV table')
    decoded=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
  }
  return decoded
}
""".replace('PAYLOAD',payload)
    args.out.write_text(code,encoding='utf-8',newline='\n')
    print('Wrote',args.out,len(code),'bytes')


if __name__=='__main__':
    main()
