// Resolve the two native patches once per fixed step, in torso centimetres.
// A triangle keeps its material owner even after crossing the sagittal plane.
import {stepPerson} from './personRig.js'
import {vamNodes} from './vamNodesData.js'
import {clamp} from './physics.js'
import {rotationOffset} from './studyMotion.js'
import {AOFIE_Y} from './aofieBinding.js'

function patch(body){
  const {native:asset,sets}=body
  const ids=new Set(),spheres=[]
  for(const [n,s] of sets.entries()){
    for(const id of [s.target,s.anchor,...s.influence])ids.add(3*id)
    const slot=vamNodes.slots[s.slot],allowed=slot.otherGroupNumsCollisionAllowed
    if(!slot.enabled||!allowed.length)continue
    const r=body.colliderRadius[3*n]
    const add=(radius,offset)=>spheres.push({i:3*n,anchor:3*s.anchor,center:s.center,slot:s.slot,
      allowed,radius,offset,x:0,y:0,z:0})
    add(r,body.colliderOffset?.[3*n]??(slot.useParentColliderSettings?r:s.size*(slot.colliderNormalOffset+slot.colliderAdditionalNormalOffset)))
    if(slot.useSecondCollider)add(s.size*slot.secondColliderRadius,s.size*(slot.secondColliderNormalOffset+slot.secondColliderAdditionalNormalOffset))
  }
  const triangles=[],indices=asset.indices
  for(let f=0;f<indices.length;f+=3){
    const a=indices[f]*3,b=indices[f+1]*3,c=indices[f+2]*3
    if(ids.has(a)&&ids.has(b)&&ids.has(c))triangles.push(a,b,c)
  }
  return {body,ids:Uint32Array.from(ids),faces:Uint32Array.from(triangles),active:[],spheres}
}

// Sphere centres are inside the material. A centred set is moved by the
// actual target and anchor, including the anchor's interpolated correction.
function refit(patch,x){
  const {body,spheres}=patch,{normal,joint,slide,sets}=body
  const rot=joint.transform(slide)
  for(const s of spheres){
    const i=s.i,a=3*sets[i/3].target,b=s.anchor
    s.x=(s.center ? .5*(x[a]+x[b]):x[a])-s.offset*(normal[i]+rotationOffset(rot,normal,i,0))
    s.y=(s.center ? .5*(x[a+1]+x[b+1]):x[a+1])-s.offset*(normal[i+1]+rotationOffset(rot,normal,i,1))
    s.z=(s.center ? .5*(x[a+2]+x[b+2]):x[a+2])-s.offset*(normal[i+2]+rotationOffset(rot,normal,i,2))
  }
}
function sphereContact(left,right,x,hit){
  refit(left,x);refit(right,x)
  let deepest=0
  for(const a of left.spheres)for(const b of right.spheres){
    const dx=b.x-a.x,r=a.radius+b.radius
    if(dx>=r||dx<=0)continue
    const dy=b.y-a.y,dz=b.z-a.z,d2=dx*dx+dy*dy+dz*dz
    if(d2>=r*r||!a.allowed.includes(b.slot)||!b.allowed.includes(a.slot))continue
    const d=Math.sqrt(d2)
    if(r-d<=deepest)continue
    deepest=r-d
    hit.ny=dy/d;hit.nz=dz/d
  }
  return deepest
}

// The native outer ring has no soft-sphere whitelist. Add a thin surface
// constraint to cover it and the gaps between spheres. Intersect the two
// triangles in the YZ projection. Signed separation is affine on the common
// polygon, so its minimum lies at a projected vertex or an edge crossing.
function candidates(side,x,bound,sign){
  const {faces:f,active}=side
  active.length=0
  for(let h=0;h<f.length;h+=3){
    if(sign*x[f[h]]<=bound||sign*x[f[h+1]]<=bound||sign*x[f[h+2]]<=bound)active.push(h)
  }
}
function contacts(left,right){
  const {rest}=left.body.native,w=left.body.motion.side,x=rest.slice()
  const hit={gap:0,wa:0,wb:0,y:0,z:0,ny:0,nz:0,across:0}
  function sample(gap,wa,wb,y,z){
    if(gap>=hit.gap)return
    hit.gap=gap;hit.wa=wa;hit.wb=wb;hit.y=y;hit.z=z
  }
  function point(i,a,b,c,sign){
    const y=x[i+1],z=x[i+2],u=y-x[a+1],v=z-x[a+2]
    const by=x[b+1]-x[a+1],bz=x[b+2]-x[a+2],cy=x[c+1]-x[a+1],cz=x[c+2]-x[a+2]
    const det=by*cz-bz*cy
    if(Math.abs(det)<1e-10)return
    const t=(u*cz-v*cy)/det,s=(by*v-bz*u)/det
    if(t< -1e-7||s< -1e-7||t+s>1.0000001)return
    const gap=sign*(x[i]-(x[a]+t*(x[b]-x[a])+s*(x[c]-x[a])))
    const p=w[i/3],q=(1-t-s)*w[a/3]+t*w[b/3]+s*w[c/3]
    sample(gap,sign<0?p:q,sign<0?q:p,y,z)
  }
  function edges(i,j,a,b){
    const y=x[a+1]-x[i+1],z=x[a+2]-x[i+2]
    const u=x[j+1]-x[i+1],v=x[j+2]-x[i+2],l=x[b+1]-x[a+1],m=x[b+2]-x[a+2]
    const det=u*m-v*l
    if(Math.abs(det)<1e-10)return
    const t=(y*m-z*l)/det,s=(y*v-z*u)/det
    if(t<0||t>1||s<0||s>1)return
    sample(x[a]+s*(x[b]-x[a])-x[i]-t*(x[j]-x[i]),
      w[i/3]*(1-t)+t*w[j/3],w[a/3]*(1-s)+s*w[b/3],x[i+1]+t*u,x[i+2]+t*v)
  }
  function update(patch,sign){
    const o=patch.body.protect.offsets
    let min=Infinity
    for(const i of patch.ids){
      x[i]=rest[i]+o[i];x[i+1]=rest[i+1]+o[i+1];x[i+2]=rest[i+2]+o[i+2]
      min=Math.min(min,sign*x[i])
    }
    return min
  }
  return ()=>{
    const a=update(left,-1),b=update(right,1)
    hit.across=Math.max(0,-a,-b)
    hit.gap=.35;hit.ny=hit.nz=hit.sphere=0
    if(a+b>=hit.gap)return hit
    candidates(left,x,hit.gap-b,-1)
    candidates(right,x,hit.gap-a,1)
    const A=left.faces,B=right.faces
    for(const i of left.active){
      const l=A[i],m=A[i+1],n=A[i+2]
      const ymax=Math.max(x[l+1],x[m+1],x[n+1]),ymin=Math.min(x[l+1],x[m+1],x[n+1])
      const zmax=Math.max(x[l+2],x[m+2],x[n+2]),zmin=Math.min(x[l+2],x[m+2],x[n+2])
      for(const j of right.active){
        const r=B[j],s=B[j+1],t=B[j+2]
        if(ymax<Math.min(x[r+1],x[s+1],x[t+1])||ymin>Math.max(x[r+1],x[s+1],x[t+1])||
           zmax<Math.min(x[r+2],x[s+2],x[t+2])||zmin>Math.max(x[r+2],x[s+2],x[t+2]))continue
        point(l,r,s,t,-1);point(m,r,s,t,-1);point(n,r,s,t,-1)
        point(r,l,m,n,1);point(s,l,m,n,1);point(t,l,m,n,1)
        edges(l,m,r,s);edges(l,m,s,t);edges(l,m,t,r)
        edges(m,n,r,s);edges(m,n,s,t);edges(m,n,t,r)
        edges(n,l,r,s);edges(n,l,s,t);edges(n,l,t,r)
      }
    }
    if(hit.gap<.35)hit.sphere=sphereContact(left,right,x,hit)
    return hit
  }
}

// Apply a positional impulse to yaw, and carry all targets, their moving
// origins and recorded slide together. The nearby compliant patch also
// yields, within its original skin travel. The two share one correction.
function shift(b,dx,p,dt,hit){
  const {joint:j,x,prev,slide,aim,delta,vel,speed}=b
  const local=clamp(.16*j.surfaceTravel,0,.24)
  const r=(j.lever+j.state[2])*Math.cos(j.state[1])
  const angle=Math.asin(clamp((slide[0]+dx*(1-local))/Math.max(.1,r),-1,1))
  const yaw=clamp(angle,-j.travel[0],j.travel[0])
  const impulse=yaw-j.state[0]
  j.state[0]=yaw
  j.velocity[0]+=clamp(.82*impulse/dt,-4,4)
  slide[0]=r*Math.sin(yaw)
  slide[2]=r*Math.cos(yaw)-j.lever
  b.driveSurface(p,b.lastSupport)
  for(let i=0;i<x.length;i++)x[i]=aim[i]+delta[i]
  if(local){
    for(let i=0;i<x.length;i+=3){
      const y=x[i+1]-AOFIE_Y-hit.y,z=x[i+2]-hit.z
      const t=1-(y*y+z*z)/(j.radius*j.radius)
      if(t<=0||b.form.side*b.normal[i]>=0)continue
      const free=b.limit[i]*j.surfaceTravel
      const cap=Math.sqrt(Math.max(0,free*free-delta[i+1]**2-delta[i+2]**2))
      x[i]=aim[i]+clamp(delta[i]+dx*local*t*t*b.motion.lateral[i],-cap,cap)
    }
    b.limitShear()
  }
  b.protect()
  for(let i=0;i<x.length;i++){
    const d=x[i]-aim[i]
    speed[i]=clamp(speed[i]+(d-delta[i])/dt,-180,180)
    delta[i]=d
    vel[i]=clamp((x[i]-prev[i])/dt,-350,350)
  }
  const acc=clamp(dx/(dt*dt),-320,320)
  j.feedback[1]+=acc*hit.ny
  j.feedback[2]+=acc*hit.nz
}

function solver(a,b){
  const detect=contacts(patch(a),patch(b))
  const result={depth:0,across:0,sphere:false}
  return (p,dt)=>{
    let hit=detect()
    result.depth=0;result.sphere=false
    for(let iteration=0;iteration<5;iteration++){
      const overlap=.075+Math.min(.045,hit.sphere)-hit.gap
      if(overlap<.0005)break
      result.depth=Math.max(result.depth,overlap)
      result.sphere||=hit.sphere>0
      const u=hit.wa/a.joint.massKg,v=hit.wb/b.joint.massKg
      const d=overlap/Math.max(.01,hit.wa*u+hit.wb*v)
      shift(a,-u*d,p,dt,hit)
      shift(b,v*d,p,dt,hit)
      hit=detect()
    }
    result.across=hit.across
    return result
  }
}

const pairs=new WeakMap()
// Repeat the same one-sided grab used in the numerical check. Release
// without snapping the driven side back and let the pair settle freely.
export function probeContacts(bodies,mode,seconds){
  if(seconds<0||!bodies[0]?.native)return []
  const loop=Math.floor(seconds/3.5),t=seconds-3.5*loop
  if(t>1.5)return []
  const s=Math.min(t,1),travel=16*s*s*(3-2*s)
  const list=[]
  for(const b of bodies){
    const side=b.form.side
    if(mode==='onePush'&&side!==(loop%2?-1:1))continue
    const anchor=b.rest.subarray(b.tip,b.tip+3)
    list.push({side,anchor,radius:8,target:[anchor[0]-side*travel,anchor[1],anchor[2]]})
  }
  return list
}
// Symmetric, torso-local test with a fixed reference per cycle. The balls
// follow the initial normals, not the moving targets, to avoid feedback.
const probes=new WeakMap()
export function frontPress(bodies,phase,radius,depth){
  const t=phase/(2*Math.PI)
  if(t<.18||t>=.64||depth<=0){
    probes.delete(bodies)
    return []
  }
  let reference=probes.get(bodies)
  if(!reference){
    reference=bodies.map(b=>({
      side:b.form.side,point:b.marker().toArray(),
      normal:b.native?Array.from(b.normal.slice(b.tip,b.tip+3)):[0,0,1]
    }))
    probes.set(bodies,reference)
  }
  const u=Math.min(1,(t-.18)/.14,(.64-t)/.14)
  const d=radius-depth*u*u*(3-2*u)
  return reference.map(({side,point,normal})=>({side,radius,ball:point.map((v,k)=>v+d*normal[k])}))
}

export function stepBreasts(bodies,dt,p,acc,external=[],rotation=null,supportScale=1){
  if(bodies[0]?.px)return stepPerson(bodies,dt,p,acc,external,rotation)
  for(const b of bodies)b.step(dt,p,acc,external,rotation,supportScale)
  if(!bodies[0]?.joint||!bodies[1]?.joint)return null
  const mesh=bodies[0].meshControls
  if(mesh&&!mesh.allowSelfCollision)return null
  const a=bodies[0].form.side<0?bodies[0]:bodies[1],b=bodies[0]===a?bodies[1]:bodies[0]
  let pair=pairs.get(a)
  if(pair?.other!==b||pair.mesh!==mesh){
    pair={other:b,mesh,solve:solver(a,b)}
    pairs.set(a,pair)
  }
  return pair.solve(p,dt)
}
