import * as T from 'three'
import {samUv} from './samUvData.js'

// Each original corner owns its UV. Neither simulation indices nor picking
// positions are split. Intersection vertices interpolate within *their* chart.
export function samSurface(view,oilUV){
  const {source,sections}=view,{neutral,indices,sets,adjacent}=source
  const uv=samUv(),n=neutral.length/3
  if(uv.length!==3*indices.length)throw Error('Unexpected Sam topology')
  if(oilUV&&oilUV.length!==2*indices.length)throw Error('Unexpected Geoshell topology')
  const covered=new Set(sets.flatMap(s=>[s.target,s.anchor,...s.influence]))
  const patch=new Set(covered)
  // Include both diagonals of triangulated quads adjacent to the patch.
  for(let j=0;j<indices.length;j+=3){
    if(patch.has(indices[j])||patch.has(indices[j+1])||patch.has(indices[j+2]))
      for(let k=0;k<3;k++)covered.add(indices[j+k])
  }
  const cut=new Float32Array(sections.count*3)
  for(const i of source.ids){
    const x=Math.abs(neutral[3*i]),y=neutral[3*i+1],z=neutral[3*i+2]
    // Signed distances stay attached to the reference pose. The opaque sports
    // top is no longer drawn by the shader; the cut remains a stable corner
    // attribute covering every face touching the active patch, including in
    // the undeformed source view, independently of the tracked positions.
    const back=1/(1+Math.exp((z+3)*.83))
    const front=1/(1+Math.exp(1.5-z))
    cut[3*i]=y+10.8
    cut[3*i+1]=9.55+3*back+.119*x*x-y
    cut[3*i+2]=10.4+3.4/(1+Math.exp((y-4)*.95))+2.7*front-x
  }
  // Relax only the two upper binding lines across the reference mesh.
  // A collar or a strap never moves between triangles as the user poses.
  const scratch=cut.slice()
  for(let pass=0;pass<5;pass++){
    for(const i of source.ids)for(let k=1;k<=2;k++){
      let sum=0
      for(const j of adjacent[i])sum+=cut[3*j+k]
      scratch[3*i+k]=.46*cut[3*i+k]+.54*sum/adjacent[i].length
      if(covered.has(i))scratch[3*i+k]=Math.max(.92,scratch[3*i+k])
    }
    cut.set(scratch)
  }
  for(const i of covered)cut[3*i]=Math.max(.92,cut[3*i])
  sections.extend(cut)
  const memo=new Map(),ids=[],atlas=[],coat=[],seams=[],faces=[]
  function corner(start,id){
    for(let j=start;j<start+3;j++)if(indices[j]===id)return j*3
    throw Error('Sam UV triangle mismatch')
  }
  for(let j=0;j<sections.tri.length;j++){
    const id=sections.tri[j],start=sections.sourceFaces[Math.floor(j/3)]
    const split=sections.cuts[id-n]
    const a=corner(start,split?split.a/3:id),b=split?corner(start,split.b/3):a,t=split?.t||0
    const u=uv[a]+(uv[b]-uv[a])*t,v=uv[a+1]+(uv[b+1]-uv[a+1])*t,zone=uv[a+2]
    // The shell has its own chart. Interpolate in the original triangle
    // before welding so neither a skin seam nor an oil seam gets averaged.
    let key=[id,u,v,zone].join('/'),s,r
    if(oilUV){
      const i=a/3*2,k=b/3*2
      s=oilUV[i]+(oilUV[k]-oilUV[i])*t
      r=oilUV[i+1]+(oilUV[k+1]-oilUV[i+1])*t
      key+='/'+s+'/'+r
    }
    if(!memo.has(key)){
      memo.set(key,ids.length);ids.push(id)
      atlas.push(u,v,zone)
      if(oilUV)coat.push(s,r)
      seams.push(cut[3*id],cut[3*id+1],cut[3*id+2])
    }
    faces.push(memo.get(key))
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(faces)
  geometry.setAttribute('atlas',new T.Float32BufferAttribute(atlas,3))
  if(oilUV)geometry.setAttribute('uv',new T.Float32BufferAttribute(coat,2))
  geometry.setAttribute('tailoring',new T.Float32BufferAttribute(seams,3))
  geometry.boundingSphere=view.geometry.boundingSphere
  const attribute=()=>new T.BufferAttribute(new Float32Array(ids.length*3),3).setUsage(T.DynamicDrawUsage)
  const pos=attribute(),normal=attribute()
  geometry.setAttribute('position',pos);geometry.setAttribute('normal',normal)
  function follow(){
    const p=view.positions,q=view.normals
    for(let j=0;j<ids.length;j++){
      const i=3*ids[j],k=3*j
      pos.array[k]=p[i];pos.array[k+1]=p[i+1];pos.array[k+2]=p[i+2]
      normal.array[k]=q[i];normal.array[k+1]=q[i+1];normal.array[k+2]=q[i+2]
    }
    pos.needsUpdate=normal.needsUpdate=true
    return geometry
  }
  return {geometry,ids,follow,dispose(){geometry.dispose()}}
}
