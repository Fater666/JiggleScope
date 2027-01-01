import {Quaternion,Vector3} from 'three'
import {nativeArray} from './nativeTorsoData.js'

// The imported clip tracks continue to rotate the same two shoulder pivots.
// Leave a little extra abduction in the starting pose for the inward sweep
// of the horizontal clip. Never displace the anchors of the soft solver.
const angle=28*Math.PI/180
const direction=[-1,1].map(side=>new Vector3(side*Math.sin(angle),-Math.cos(angle),.07).normalize())
const weightCache=new WeakMap()

function armWeights(count,ids,direct){
  const left=nativeArray('lShldr'),right=nativeArray('rShldr')
  const original=new Float32Array(count)
  const rows=[],active=[]
  for(const i of ids){
    if(direct.has(i))continue
    const w=Math.max(left[3*i+2],right[3*i+2])
    original[i]=w
  }
  const flat=nativeArray('poly_flat')
  let first=0
  for(const n of nativeArray('poly_sizes')){
    for(let k=0;k<n;k++){
      const i=flat[first+k],j=flat[first+(k+1)%n]
      const a=rows[i]??=[],b=rows[j]??=[]
      if(!a.includes(j))a.push(j)
      if(!b.includes(i))b.push(i)
    }
    first+=n
  }
  // Diffuse the rotation weights over the actual polygon edges. Smoothing
  // the positions would change the reference shape. The final cap keeps the
  // shoulder's original support and fades the very small weights at its rim.
  for(const i of ids)if(!direct.has(i))active.push(i)
  const w=original.slice(),next=w.slice()
  for(let pass=0;pass<36;pass++){
    for(const i of active){
      let sum=0
      for(const j of rows[i])sum+=w[j]
      next[i]=.5*(w[i]+sum/rows[i].length)
    }
    w.set(next)
  }
  for(const i of active){
    const t=Math.min(1,original[i]/.018)
    w[i]=Math.min(w[i],1.6*original[i])*t*t*(3-2*t)
  }
  return w
}

export function createNativeArm(figure,base,pivots,joints,ids,direct){
  let shoulder=weightCache.get(direct)
  if(!shoulder){
    shoulder=armWeights(base.length/3,ids,direct)
    weightCache.set(direct,shoulder)
  }
  const turns=direction.map((target,k)=>{
    const vector=new Vector3().fromArray(joints,6*k+3).sub(new Vector3().fromArray(joints,6*k))
    if(vector.lengthSq()<1e-8)throw Error('Missing shoulder joint for '+figure)
    return new Quaternion().setFromUnitVectors(vector.normalize(),target)
  })
  const point=new Vector3(),rotation=new Quaternion()
  function turn(x,id){
    const w=shoulder[id]
    if(!w)return
    const i=id*3,k=+(base[i]>0),[a,b,c]=pivots[k]
    rotation.identity().slerp(turns[k],w)
    point.set(x[i]-a,x[i+1]-b,x[i+2]-c).applyQuaternion(rotation)
    x[i]=a+point.x;x[i+1]=b+point.y;x[i+2]=c+point.z
  }
  return {shoulder,turn}
}
