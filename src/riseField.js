import {nativeArray} from './nativeTorsoData.js'
import {bindMotionField} from './chestPressure.js'
import {clamp} from './physics.js'

// Redistribute headward travel over the original connected material.
// Store only the difference from the normal binding so that downward
// movement, pronation, normal pressure and the contact solver stay intact.
const cache=new WeakMap()
export function riseField(asset,body,base){
  if(cache.has(asset))return bindMotionField(body,cache.get(asset))
  const {ids,rest,neutral,indices,attach,freedom,shoulder}=asset
  const w=base.slice(),field=new Float32Array(rest.length)
  const left=nativeArray('moveUpL'),right=nativeArray('moveUpR')
  const movable=new Uint8Array(base.length)
  for(const id of ids){
    const i=id*3
    if(!freedom[id]||attach[id]<.012||shoulder[id]||base[id]>.99)continue
    movable[id]=1
    const source=neutral[i]>0?left:right
    const up=clamp(source[i+1]/5.44,0,1)*Math.sqrt(freedom[id])
    w[id]+=.06*(up-base[id])
  }
  // For a unit translation along Y the ratio of projected areas is
  // 1 + (A wa + B wb + C wc) * distance. Distribute the steep changes
  // across adjacent faces before stepping, preserving fixed attachments.
  const constraints=[]
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],b=indices[k+1],c=indices[k+2]
    if(!(movable[a]||movable[b]||movable[c]))continue
    const i=a*3,j=b*3,l=c*3
    const x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
    const u=rest[l]-rest[i],v=rest[l+1]-rest[i+1],s=rest[l+2]-rest[i+2]
    const nx=y*s-z*v,ny=z*u-x*s,nz=x*v-y*u
    const inv=1/Math.max(1e-10,nx*nx+ny*ny+nz*nz)
    const B=(s*nx-u*nz)*inv,C=(x*nz-z*nx)*inv,A=-B-C
    const da=A*movable[a],db=B*movable[b],dc=C*movable[c]
    const q=da*da+db*db+dc*dc
    if(q>1e-8)constraints.push(a,b,c,A,B,C,da/q,db/q,dc/q)
  }
  for(let pass=0;pass<30;pass++)for(let i=0;i<constraints.length;i+=9){
    const t=constraints,a=t[i],b=t[i+1],c=t[i+2]
    const d=t[i+3]*w[a]+t[i+4]*w[b]+t[i+5]*w[c]
    const e=d-clamp(d,-.08,.09)
    if(!e)continue
    w[a]=clamp(w[a]-e*t[i+6],0,1)
    w[b]=clamp(w[b]-e*t[i+7],0,1)
    w[c]=clamp(w[c]-e*t[i+8],0,1)
  }
  for(const id of ids)field[3*id+1]=w[id]-base[id]
  cache.set(asset,field)
  return bindMotionField(body,field)
}
