"""Extract only the nonzero pectoral bulge weights and eight signed factors from f_c."""
from pathlib import Path
from argparse import ArgumentParser
import json, hashlib
import UnityPy

def extract(source):
    bundle=UnityPy.load(str(source))
    byid={o.path_id:o for o in bundle.objects}
    base=byid[1342827716501883636].read_typetree()
    merged=byid[2948317570578243905].read_typetree()
    assert base['sceneGeometryId']=='GenesisFemale'
    assert not any(s['_useGeneralWeights'] or s['_hasGeneralWeights'] for s in [base,merged])
    result={}
    for index,key in [(69,'rPectoral'),(70,'lPectoral')]:
        n=base['nodes'][index]
        assert n['id']==key and n['rotationOrder']==0
        for p,q in zip(n['weights'],merged['nodes'][index]['weights'],strict=True):
            assert p['vertex']==q['vertex'] or min(p['vertex'],q['vertex'])>=21556
            assert all(p[k]==q[k] for k in p if k!='vertex')
        assert not n['generalWeights'] and not n['fullyWeightedVertices']
        signs=['left','left' if index==69 else 'right']
        props=[a+b+'bulge' for a,b in zip('xy',signs)]
        coefficients=[n['bulgeFactors'][a+direction+b] for a,b in zip('xy',signs) for direction in ['pos','neg']]
        sparse=[]
        for p in n['weights']:
            assert not all(p[a+'weight']>.99999 for a in 'xyz')
            assert not any(p[m] for m in p if m.endswith('bulge') and m not in props)
            if p['vertex']>=21556: continue
            x,y=(float(p[m]) for m in props)
            if x or y:sparse.extend((p['vertex'],x,y))
        assert len(set(sparse[::3]))==len(sparse)//3
        result[key]=dict(factors=coefficients,sparse=sparse)
        print(key,'nonzero bulge entries',len(sparse)//3,'factors',coefficients)
    return base['bulgeScale'],result

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--vam',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=Path(__file__).with_name('pectoralBulgeData.js'))
    args=parser.parse_args()
    src=args.vam/'VaM_Data/StreamingAssets/f_c'
    scale,weights=extract(src)
    digest=hashlib.sha256(src.read_bytes()).hexdigest()
    text='// Local VaM f_c, GenesisFemale, SHA-256 '+digest+'\n'
    text+='// Each sparse triplet is a source vertex index, X bulge, Y bulge. Factors are X+, X-, Y+, Y- in source axes.\n'
    text+='export const bulgeScale='+str(scale)+'\n'
    text+='export const pectoralBulges='+json.dumps(weights,separators=(',',':'))+'\n'
    args.out.write_text(text,encoding='utf8',newline='\n')
if __name__=='__main__':main()
