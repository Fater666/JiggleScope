// Genesis2Female control space. Keep the source arrays immutable. No nearest
// point remap, geometric smoothing, remeshing or fitted garment data here.
import {BufferAttribute,BufferGeometry,Vector3} from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {nativeArray} from './nativeTorsoData.js'
import {samArray,samShape,samControls,milk} from './milk.js'
import {looks,lookStreams} from './vamLooksData.js'
import {figureInfo} from './figureData.js'
import {vamNodes} from './vamNodesData.js'
import {resolveNativeContact} from './nativeContact.js'
import {createNativeArm} from './nativeArm.js'
import {AOFIE_Y} from './aofieBinding.js'

export const nativeSets=vamNodes.sets.map(s=>({...s,
  target:s.sourceTarget,anchor:s.sourceAnchor,influence:s.sourceInfluence}))
const ring=nativeSets.filter(s=>s.group===1)
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const bySide=[-1,1].map(sign=>nativeSets.filter(s=>s.side===sign))
const direct=new Set(nativeSets.flatMap(s=>[s.target,s.anchor,...s.influence]))

// Keep the historical dial range as a UI scale. The extra size channel is
// evaluated exactly once, on top of the untouched saved appearance.
export function morphControl(figure,percent){
  if(percent>=100)return {key:'size',name:'Breasts Size',value:(percent-100)/650}
  // Danika already has PBMBreastsSmall at its positive limit.
  const alt=figure==='danika'
  return {key:alt?'altSmall':'small',name:alt?'Breast Small':'Breasts Small',value:1-percent/100}
}
const lookCache=new Map()
function baseFor(figure,imprint){
  if(figure==='sam')return samArray(imprint?'sam':'unloaded')
  if(!Object.hasOwn(looks,figure))return nativeArray(figure)
  if(!lookCache.has(figure)){
    // The packed stream is sparse. Restore Genesis IDs before addressing
    // soft sets, skinning weights, cloth wraps and UV corners.
    const ids=nativeArray('ids')
    const bytes=inflateSync(Uint8Array.from(atob(lookStreams[figure]),s=>s.charCodeAt(0)))
    if(bytes.length!==ids.length*12)throw Error('Invalid VaM look '+figure)
    const packed=new Float32Array(bytes.buffer,bytes.byteOffset,ids.length*3)
    const xyz=new Float32Array(nativeArray('size').length)
    for(let i=0;i<ids.length;i++)xyz.set(packed.subarray(i*3,i*3+3),3*ids[i])
    lookCache.set(figure,xyz)
  }
  return lookCache.get(figure)
}
const personScale=figure=>figure==='sam'?milk.scale:looks[figure]?.scale??1
export function nativeShape(figure,percent=100,profile){
  const {key,value}=morphControl(figure,percent)
  const xyz=figure==='sam'?samShape(profile):baseFor(figure).slice()
  if(value){
    const delta=nativeArray(key),weight=personScale(figure)*value
    const driver=key==='small'&&['olympia','stephanie'].includes(figure)?nativeArray('small_'+figure):null
    for(let i=0;i<xyz.length;i++)xyz[i]+=weight*(delta[i]+(driver?.[i]??0))
  }
  return xyz
}

function topology(){
  const ids=nativeArray('ids'),indices=nativeArray('faces')
  const corners=nativeArray('poly_flat'),sizes=nativeArray('poly_sizes')
  const edges=new Map(),adjacent=[]
  let i=0
  for(const n of sizes){
    for(let k=0;k<n;k++){
      const a=corners[i+k],b=corners[i+(k+1)%n]
      const key=Math.min(a,b)*65536+Math.max(a,b)
      if(edges.has(key)){edges.get(key).count++;continue}
      edges.set(key,{a,b,count:1})
      ;(adjacent[a]??=[]).push(b)
      ;(adjacent[b]??=[]).push(a)
    }
    i+=n
  }
  const lines=[],boundary=new Map()
  for(const {a,b,count} of edges.values()){
    lines.push(a,b)
    if(count===1)boundary.set(a,b)
  }
  const rings=[]
  while(boundary.size){
    let id=boundary.keys().next().value
    const loop=[]
    while(boundary.has(id)){
      loop.push(id)
      const next=boundary.get(id)
      boundary.delete(id)
      id=next
    }
    if(id!==loop[0])throw Error('Open torso boundary')
    rings.push(loop)
  }
  return {ids,indices,adjacent,lines:Uint16Array.from(lines),rings}
}
let shared
function poseReference(figure,imprint){
  const base=baseFor(figure,imprint),{ids}=shared
  // A rigid translation registers the original outer ring to the clip origin.
  const dy=6.48736-ring.reduce((sum,s)=>sum+base[3*s.target+1],0)/ring.length
  const joints=figure==='sam'?samArray('joints'):looks[figure]?.joints??nativeArray('joints_'+figure)
  const pivots=[0,2,4].map(i=>[joints[3*i],joints[3*i+1]+dy-AOFIE_Y,joints[3*i+2]-1.7])
  const {turn,shoulder}=createNativeArm(figure,base,pivots,joints,ids,direct)
  function pose(x){
    for(const id of ids){
      x[id*3+1]+=dy-AOFIE_Y
      x[id*3+2]-=1.7
      turn(x,id)
    }
    return x
  }
  const bones=joints.length===24?[5,6,7].map(i=>[joints[3*i],joints[3*i+1]+dy,joints[3*i+2]-1.7]):null
  return {pose,pivots,shoulder,neutral:pose(base.slice()),bones}
}

// Pectoral skin weights are a prior for the soft solver, never a mask on
// the shape morph. Restrict secondary motion to connected rings around sets.
function support({ids,adjacent}){
  const left=nativeArray('lPectoral'),right=nativeArray('rPectoral')
  const n=left.length/3,depth=new Uint8Array(n).fill(255),queue=[...direct]
  for(const i of queue)depth[i]=0
  for(const i of queue)if(depth[i]<4)for(const j of adjacent[i]){
    if(depth[j]<=depth[i]+1)continue
    depth[j]=depth[i]+1
    queue.push(j)
  }
  const attach=new Float32Array(n)
  for(const id of ids){
    if(depth[id]>=4)continue
    const k=id*3
    const prior=Math.max(left[k]+left[k+1]+left[k+2],right[k]+right[k+1]+right[k+2])/3
    attach[id]=Math.min(1,prior*1.23)*smooth(1-depth[id]/4)
    if(direct.has(id)&&!attach[id])throw Error('Missing pectoral weight')
  }
  return attach
}
// At a fold the opposite wall can be much closer in space than along the
// mesh. Limit relative travel there, without gating the static size morph.
function clearance({ids,attach},x,closedFolds){
  const fixed=ids.filter(i=>attach[i]<.012)
  const free=new Float32Array(attach.length)
  for(const id of ids)if(attach[id]){
    const j=id*3
    let best=36
    for(let k=0;k<fixed.length;k++){
      const i=fixed[k]*3
      const dx=x[j]-x[i],dy=x[j+1]-x[i+1],dz=x[j+2]-x[i+2]
      const d=dx*dx+dy*dy+dz*dz
      if(d<best)best=d
    }
    free[id]=smooth((Math.sqrt(best)-.8)/4.6)*smooth(Math.abs(x[j])/3)
    // Blend nearly closed folds down to the stationary wall before
    // projecting pressure, to avoid a shear hinge on short edges.
    if(closedFolds)free[id]*=smooth((free[id]-.065)/.25)
  }
  return free
}
const frames=new Map()
export function nativeTorso(figure,percent=100,profile){
  if(!shared){shared=topology();shared.attach=support(shared)}
  const samImprint=figure==='sam'&&!!profile?.samImprint
  const frameKey=samImprint?'sam-saved':figure
  let frame=frames.get(frameKey)
  if(!frame){frame=poseReference(figure,samImprint);frames.set(frameKey,frame)}
  const {samShape,samFat}=figure==='sam'?samControls(profile):{}
  if(frame.latest?.percent===percent&&frame.latest.samShape===samShape&&frame.latest.samFat===samFat)return frame.latest
  const vertices=nativeShape(figure,percent,{samShape,samFat,samImprint})
  const [a,b]=nativeArray('collider')
  const {autoColliderRadiusMultiplier:m,autoColliderRadiusOffset:o,autoColliderMinRadius:lo,autoColliderMaxRadius:hi}=vamNodes.native
  const collider=x=>{
    const distance=new Vector3().fromArray(x,3*a).distanceTo(new Vector3().fromArray(x,3*b))
    return Math.min(hi,Math.max(lo,m*distance+o))
  }
  const radius=collider(vertices),referenceRadius=collider(baseFor(figure,samImprint))
  const original=frame.pose(vertices)
  const closedFolds=figure==='sam'||figure==='redux'
  // REDUX already crosses the sternum at rest. Determine side from the
  // same Genesis IDs on a symmetric, open reference before contact fitting.
  const sides=figure==='redux'?nativeArray('victoria'):frame.neutral
  const rest=resolveNativeContact(original,shared.indices,sides,closedFolds)
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(rest,3))
  geo.setIndex(new BufferAttribute(shared.indices,1))
  geo.computeVertexNormals()
  const normals=geo.attributes.normal.array
  geo.dispose()
  frame.latest={...shared,original,rest,normals,figure,percent,samShape,samFat,samImprint,bones:frame.bones,tpose:baseFor(figure,samImprint),radius,referenceRadius,native:true,
    // Keep the imported geometry available for the original-mesh overlay.
    // Resolve overlaps before seeding either solver on the two new looks.
    physxRest:Object.hasOwn(looks,figure)?rest:original,scale:personScale(figure),
    smoothPasses:figure==='luna'?1:figure==='lorraine'?4:2,
    freedom:clearance(shared,rest,closedFolds),
    neutral:frame.neutral,pivots:frame.pivots,shoulder:frame.shoulder,
    sets:nativeSets,bySide,physics:figureInfo[figure]?.physics}
  return frame.latest
}
