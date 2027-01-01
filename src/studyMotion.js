import {pressureField} from './chestPressure.js'
import {riseField} from './riseField.js'

// Evaluate bulk motion in the final, scaled torso coordinates. A shared
// displacement field is smooth across the surface, even when a single node
// controls several small triangles around its original target.
export function createStudyMotion(body){
  const {rest,anchorRest,anchorMap,tip}=body
  const wall=10.6+2*Math.max(0,body.form.growth||0)
  const depth=(x,i)=>x[i+2]+.28*Math.abs(x[i])-wall-.28*Math.max(0,1-x[i+1])
  const extent=Math.max(4,depth(rest,tip))
  function at(x,i){
    const t=Math.min(1,Math.max(0,depth(x,i)/extent))
    return t*t*(3-2*t)
  }
  const weight=new Float64Array(rest.length)
  for(let i=0;i<rest.length;i+=3)weight[i]=at(rest,i)
  const anchorCorrection=new Float64Array(rest.length)
  const {starts,influence,coeff}=anchorMap
  for(let i=0;i<rest.length;i+=3){
    let w=at(anchorRest,i)
    for(let j=starts[i/3];j<starts[i/3+1];j++)w-=coeff[j]*weight[influence[j]]
    anchorCorrection[i]=w
  }
  // The spatial weight gradient is bounded by 1.5*hypot(1,.28,.28)/extent.
  // A displacement below .56*extent keeps the smooth bulk map orientation-
  // preserving. Local contact deformations still use the triangle guard.
  const offset=new Float64Array(3)
  function sample(slide){
    const ratio=Math.hypot(...slide)/(.56*extent)
    const scale=1/Math.sqrt(Math.sqrt(1+ratio**4))
    for(let j=0;j<3;j++)offset[j]=slide[j]*scale
    return offset
  }
  return {weight,anchorCorrection,sample,at}
}

// Sample the chest wall from the same Genesis seam for each saved shape.
// Away from the wall a medial fold can slide over the sternum. Its lateral
// mobility depends on the material depth, never the sign of the moving X.
const lateralCache=new WeakMap()
function lateralWeights(asset,base){
  if(lateralCache.has(asset))return lateralCache.get(asset)
  const {rest,ids,attach,adjacent,radius}=asset
  const movable=id=>attach[id]>.01&&asset.freedom[id]>0
  const seam=[10560,10562,10571,10820,10821,10822,10823,10825,10824,7217,2593,2595,2599,2060,2588,2420]
    .map(id=>id*3).sort((a,b)=>rest[a+1]-rest[b+1])
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
  const w=base.slice(),tmp=w.slice()
  for(const id of ids)if(movable(id)){
    const i=id*3,y=rest[i+1]
    let k=1
    while(k<seam.length-1&&rest[seam[k]+1]<y)k++
    const a=seam[k-1],b=seam[k],t=Math.max(0,Math.min(1,(y-rest[a+1])/Math.max(.01,rest[b+1]-rest[a+1])))
    const depth=rest[i+2]-rest[a+2]-t*(rest[b+2]-rest[a+2])
    const free=smooth(depth/(.78*radius))*smooth(attach[id]/.38)
    w[id]=Math.max(base[id],free)
  }
  for(let pass=0;pass<2;pass++){
    for(const id of ids)if(movable(id)){
      let sum=0
      for(const j of adjacent[id])sum+=w[j]
      tmp[id]=.60*w[id]+.40*sum/adjacent[id].length
    }
    w.set(tmp)
  }
  // A scalar lateral field has a linear projected-area derivative. Limit
  // that derivative on adjacent triangles before simulation, redistributing
  // shear over neighbouring rings instead of shortening the entire stroke.
  const faces=[],tri=asset.indices
  for(let h=0;h<tri.length;h+=3){
    const a=tri[h],b=tri[h+1],c=tri[h+2],i=3*a,j=3*b,k=3*c
    if(!w[a]&&!w[b]&&!w[c])continue
    const x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
    const u=rest[k]-rest[i],v=rest[k+1]-rest[i+1],s=rest[k+2]-rest[i+2]
    const nx=y*s-z*v,ny=z*u-x*s,nz=x*v-y*u
    const inv=1/Math.max(1e-10,nx*nx+ny*ny+nz*nz)
    const B=(v*nz-s*ny)*inv,C=(z*ny-y*nz)*inv,A=-B-C
    const l=movable(a)?A:0,m=movable(b)?B:0,n=movable(c)?C:0
    const d=l*l+m*m+n*n
    if(d>1e-8)faces.push({a,b,c,A,B,C,l:l/d,m:m/d,n:n/d})
  }
  for(let pass=0;pass<12;pass++)for(const {a,b,c,A,B,C,l,m,n} of faces){
    const q=A*w[a]+B*w[b]+C*w[c],e=q-Math.min(.12,Math.max(-.12,q))
    if(!e)continue
    w[a]=Math.min(1,Math.max(0,w[a]-l*e))
    w[b]=Math.min(1,Math.max(0,w[b]-m*e))
    w[c]=Math.min(1,Math.max(0,w[c]-n*e))
  }
  // The armhole and shoulder track use the original pectoral field.
  // Blend out the extra medial shear before the axillary attachment.
  for(const id of ids){
    const t=smooth((Math.abs(rest[3*id])-1.6*radius)/radius)
    w[id]+=t*(base[id]-w[id])
  }
  lateralCache.set(asset,w)
  return w
}

// On the native rig use material weights, independent of the posed Z plane.
// Filter the scalar motion field along the original polygon edges only.
export function createNativeMotion(body,asset){
  const {attach,rest,adjacent,ids,radius}=asset
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
  const w=attach.slice(),tmp=w.slice()
  for(let pass=0;pass<3;pass++){
    for(const id of ids)if(attach[id]){
      let sum=0
      for(const k of adjacent[id])sum+=w[k]
      tmp[id]=.5*w[id]+.5*sum/adjacent[id].length
    }
    w.set(tmp)
  }
  for(const id of ids)w[id]*=smooth(Math.abs(rest[3*id])/4.5)*asset.freedom[id]
  const weight=new Float64Array(body.rest.length),anchorCorrection=weight.slice()
  const side=body.joint?lateralWeights(asset,w):w
  const lateral=weight.slice(),lateralAnchor=weight.slice()
  const {starts,influence,coeff}=body.anchorMap
  body.sets.forEach((s,n)=>{weight[n*3]=w[s.target];lateral[n*3]=side[s.target]})
  body.sets.forEach((s,n)=>{
    let v=w[s.anchor]
    for(let j=starts[n];j<starts[n+1];j++)v-=coeff[j]*weight[influence[j]]
    anchorCorrection[n*3]=v
    let u=side[s.anchor]
    for(let j=starts[n];j<starts[n+1];j++)u-=coeff[j]*lateral[influence[j]]
    lateralAnchor[n*3]=u
  })
  const lever=weight.slice(),anchorLever=weight.slice()
  if(body.joint){
    for(let i=0;i<weight.length;i+=3)for(let axis=0;axis<3;axis++){
      lever[i+axis]=weight[i]*(body.rest[i+axis]-body.rest[body.tip+axis])
    }
    body.sets.forEach((s,n)=>{
      for(let axis=0;axis<3;axis++){
        let a=w[s.anchor]*(body.anchorRest[3*n+axis]-body.rest[body.tip+axis])
        for(let j=starts[n];j<starts[n+1];j++)a-=coeff[j]*lever[influence[j]+axis]
        anchorLever[n*3+axis]=a
      }
    })
  }
  const offset=new Float64Array(3)
  function sample(slide){
    if(body.joint)return slide
    const ratio=Math.hypot(...slide)/(.82*radius)
    const scale=1/Math.sqrt(Math.sqrt(1+ratio**4))
    for(let j=0;j<3;j++)offset[j]=slide[j]*scale
    return offset
  }
  const pressure=body.joint?pressureField(asset,body):null
  const rise=body.joint?riseField(asset,body,w):null
  return {weight,anchorCorrection,lever,anchorLever,sample,at:(x,i)=>w[i/3],lateral,lateralAnchor,side,pressure,rise}
}

export function rotationOffset(matrix,lever,i,axis){
  const k=3*axis
  return matrix[k]*lever[i]+matrix[k+1]*lever[i+1]+matrix[k+2]*lever[i+2]
}

// The regular skinning pass already transferred the complete nodal motion.
// Replace only its bulk component. Local spring motion, contact and strain
// remain on the original binding. The same offset works in JS and WASM.
export function motionResiduals(rest,body,binding){
    const {ids,starts,influence,coeff}=binding
    const {at,weight,lever}=body.motion
    const shifts=new Float32Array(ids.length)
    const {side,lateral}=body.motion
    const lateralShifts=side?shifts.slice():shifts
    const arms=body.joint?new Float32Array(ids.length*3):null
    const {pressure,rise}=body.motion,shape=pressure?new Float32Array(ids.length*3):null
    const lift=rise?new Float32Array(ids.length*3):null
    const targets=new Set(body.sets.map(s=>3*s.target))
    for(let k=0;k<ids.length;k++){
      if(targets.has(ids[k]))continue
      if(shape)for(let j=0;j<3;j++){
        let d=pressure.field[ids[k]+j]
        for(let q=starts[k];q<starts[k+1];q++)d-=coeff[q]*pressure.target[influence[q]+j]
        shape[3*k+j]=d
        let u=rise.field[ids[k]+j]
        for(let q=starts[k];q<starts[k+1];q++)u-=coeff[q]*rise.target[influence[q]+j]
        lift[3*k+j]=u
      }
      let w=at(rest,ids[k])
      if(arms)for(let axis=0;axis<3;axis++){
        let offset=w*(rest[ids[k]+axis]-body.rest[body.tip+axis])
        for(let j=starts[k];j<starts[k+1];j++)offset-=coeff[j]*lever[influence[j]+axis]
        arms[3*k+axis]=offset
      }
      for(let j=starts[k];j<starts[k+1];j++)w-=coeff[j]*weight[influence[j]]
      shifts[k]=w
      if(side){
        let u=side[ids[k]/3]
        for(let j=starts[k];j<starts[k+1];j++)u-=coeff[j]*lateral[influence[j]]
        lateralShifts[k]=u
      }
    }
    return {body,ids,shifts,lateralShifts,arms,shape,lift}
}
export function studyCorrection(rest,bodies,bindings){
  const parts=bodies.map((body,side)=>motionResiduals(rest,body,bindings[side]))
  return positions=>{
    for(const {body,ids,shifts,lateralShifts,arms,shape,lift} of parts){
      const d=body.motion.sample(body.slide)
      const m=body.joint?.transform(d)
      for(let k=0;k<ids.length;k++){
        const i=ids[k],w=shifts[k]
        positions[i]+=lateralShifts[k]*d[0]
        positions[i+1]+=w*d[1]
        positions[i+2]+=w*d[2]
        if(m)for(let j=0;j<3;j++)positions[i+j]+=rotationOffset(m,arms,3*k,j)
        if(body.flatten)for(let j=0;j<3;j++)positions[i+j]+=body.flatten*shape[3*k+j]
        if(lift&&d[1]>0)for(let j=0;j<3;j++)positions[i+j]+=d[1]*lift[3*k+j]
      }
    }
  }
}
