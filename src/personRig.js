// Reconstruction of the breast portion of the Person prefab.
// Three uses reflected X and centimetres. The physics scene uses metres.
import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {axes} from './personAxes.js'
import {milk,samArray} from './milk.js'
import {vamNodes} from './vamNodesData.js'
import {nativeArray} from './nativeTorsoData.js'
import {createVamWriteback} from './vamWriteback.js'
import {skinPectoral} from './skinPectoral.js'
import {AOFIE_Y} from './aofieBinding.js'
import {observeVolume} from './volumeReadout.js'
import {PxSpace} from './physxBridge.js'

const rad=Math.PI/180,origin=new V(),idQ=new Q()
const v=new V(),w=new V(),rot=new Q(),euler=new Euler(),mat=new Matrix4()
const forward=new V(),up=new V(),right=new V()
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const reflected=([x,y,z,w])=>new Q(x,-y,-z,w).normalize()
const allowed=slot=>slot.otherGroupNumsCollisionAllowed.reduce((m,n)=>m|(1<<n),0)
const contact=1<<8,primary=1<<9
const unit=x=>Math.round(x*1000)*.001

export function jointSettings(control,scale,side){
  const s=1.7**(scale-1)
  return {mass:control.mass,com:[0,.02,.11+.19*control.centerOfGravityPercent],
    spring:control.spring*s,damper:control.damper*s,max:500*s,
    limitSpring:1.5*control.spring*s,
    target:[control.targetRotationX,side*control.targetRotationY,-(control.targetRotationZ??0)],
    linearSpring:control.positionSpringZ,linearDamper:control.positionDamperZ}
}
export function softSettings(s,m,scale,autoRadius){
  const group='group'+'ABCD'[s.group],slot=vamNodes.slots[s.slot]
  const r=m.softVerticesUseAutoColliderRadius?unit(clamp(autoRadius/100/scale,.03,.05)):m.softVerticesColliderRadius
  const size=scale*s.size
  const parent=slot.useParentColliderSettings
  return {mass:m.softVerticesMass*(slot.multiplyMassByLimitMultiplier?s.limit:1),
    spring:m.softVerticesCombinedSpring*m[group+'SpringMultiplier']*s.localSpring,
    damper:m.softVerticesCombinedDamper*m[group+'DamperMultiplier'],
    limit:scale*m.softVerticesDistanceLimit*s.limit,
    radius:size*(parent?r:slot.colliderRadius*.01),
    offset:size*(parent?r+(m.softVerticesColliderAdditionalNormalOffset??0):
      (slot.colliderNormalOffset+slot.colliderAdditionalNormalOffset)*.01),
    second:slot.useSecondCollider?{radius:slot.secondColliderRadius*.01*size,
      offset:(slot.secondColliderNormalOffset+slot.secondColliderAdditionalNormalOffset)*.01*size}:null,
    linkK:slot.tieLinkJointSpringAndDamperToNormalSpringAndDamper?
      m.softVerticesCombinedSpring*m[group+'SpringMultiplier']:slot.linkSpring,
    linkD:slot.tieLinkJointSpringAndDamperToNormalSpringAndDamper?
      m.softVerticesCombinedDamper*m[group+'DamperMultiplier']:slot.linkDamper}
}
export function deadZone(x,d){return Math.sign(x)*Math.max(0,Math.abs(x)-d)}
export function slotForce(sum,previous,m,scale,dt,response=1){
  sum.multiplyScalar(m.softVerticesBackForce).clampLength(0,m.softVerticesBackForceMaxForce*scale)
  return previous.lerp(sum,Math.min(1,response*90*dt))
}
function identityPose(b){
  const data=b.native,side=b.form.side,left=side>0
  const bone=left?'lPectoral':'rPectoral',sam=data.figure==='sam'
  // The other presets lack their full DAZ world orientation streams.
  const pivot=data.bones?.[+left]??[side*3.078442,6.48736,-9.08723]
  const bind=reflected(axes[bone].quat)
  const index=left?'impactLeft':'impactRight'
  return {bone,pivot,bind,inv:bind.clone().invert(),anchor:new V().fromArray(pivot).multiplyScalar(.01),
    weights:nativeArray(bone),impact:sam&&!data.samImprint?samArray(index):null,
    angles:[0,0,0],shift:[0,0,0],position:new V(),q:new Q(),impactValue:0,
    write:createVamWriteback(data,b,vamNodes.slots)}
}
export function initPersonBody(b){
  b.px=identityPose(b)
  const current=b.native.physxRest
  for(const [n,s] of b.sets.entries()){
    for(let k=0;k<3;k++){
      b.rest[3*n+k]=current[3*s.target+k]+(k===1?AOFIE_Y:0)
      b.anchorRest[3*n+k]=current[3*s.anchor+k]+(k===1?AOFIE_Y:0)
    }
  }
  b.x.set(b.rest);b.prev.set(b.rest);b.aim.set(b.rest)
}
function skin(rig){
  const {mesh,base,asset:{ids},bodies}=rig
  mesh.set(base)
  for(const b of bodies){
    const a=b.px
    if(a.impactValue&&a.impact)for(const id of ids){
      const i=id*3
      for(let j=i;j<i+3;j++)mesh[j]+=a.impactValue*a.impact[j]
    }
  }
  for(const b of bodies){
    const a=b.px
    skinPectoral(mesh,ids,a.weights,a.pivot,a.bind,a.angles,a.shift,b.form.side)
  }
}
function normals(rig){
  const {mesh:x,normals:n,asset:{indices:t,ids}}=rig
  n.fill(0)
  for(let h=0;h<t.length;h+=3){
    const a=3*t[h],b=3*t[h+1],c=3*t[h+2]
    const dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2]
    const ux=x[c]-x[a],uy=x[c+1]-x[a+1],uz=x[c+2]-x[a+2]
    const nx=dy*uz-dz*uy,ny=dz*ux-dx*uz,nz=dx*uy-dy*ux
    for(let j=h;j<h+3;j++){
      const i=3*t[j];n[i]+=nx;n[i+1]+=ny;n[i+2]+=nz
    }
  }
  for(const id of ids){
    const i=id*3
    const s=1/(Math.hypot(n[i],n[i+1],n[i+2])||1)
    n[i]*=s;n[i+1]*=s;n[i+2]*=s
  }
}
function targetPose(b,n,mesh,normal,out){
  const s=b.sets[n],t=s.target*3,a=s.anchor*3,slot=vamNodes.slots[s.slot]
  out.pos.fromArray(mesh,t)
  forward.fromArray(normal,t).negate()
  if(s.center){
    out.pos.lerp(v.fromArray(mesh,a),.5)
    forward.sub(v.fromArray(normal,a))
  }
  forward.normalize()
  if(forward.lengthSq()<.5)forward.set(0,0,-1)
  if(slot.lookAtOption===4)up.fromArray(mesh,a).sub(v.fromArray(mesh,t))
  else up.set(0,1,0)
  right.crossVectors(up,forward)
  if(right.lengthSq()<1e-10)right.crossVectors(up.set(1,0,0),forward)
  right.normalize()
  up.crossVectors(forward,right)
  out.rot.setFromRotationMatrix(mat.makeBasis(right,up,forward)).normalize()
  out.pos.multiplyScalar(.01)
  for(let k=0;k<3;k++)b.normal[3*n+k]=normal[t+k]
}
function frameOf(rig,rotation){
  const a=rotation?.rigMatrix
  if(a){
    mat.fromArray(a)
    rig.root.fromArray(a,12).multiplyScalar(.01)
    rig.turn.setFromRotationMatrix(mat).normalize()
  }else{
    rig.root.set(0,0,0);rig.turn.identity()
    if(rotation?.gravity)rig.turn.setFromUnitVectors(v.fromArray(rotation.gravity).normalize(),w.set(0,-1,0))
  }
  rig.inv.copy(rig.turn).invert()
}
function toWorld(rig,local,dst){return dst.copy(local).applyQuaternion(rig.turn).add(rig.root)}
function fromWorld(rig,x,dst){return dst.set(x.x,x.y,x.z).sub(rig.root).applyQuaternion(rig.inv)}
function configureJoint(space,b,p){
  const a=b.px,j=a.joint,P=space.P
  const control=b.magic?.controls??p.BreastControl
  const c=a.config=jointSettings(control,a.scale,b.form.side)
  b.joint.massKg=c.mass
  a.actor.setMass(c.mass)
  const inertia=.4*c.mass*(.04*a.scale)**2
  a.actor.setMassSpaceInertiaTensor(space.vec(inertia,inertia,inertia))
  a.actor.setCMassLocalPose(space.pose(v.fromArray(c.com)))
  a.actor.setSolverIterationCounts(({60:30,72:20,90:14,120:10})[p.hz]??10,1)
  const spring=new P.PxSpring(c.limitSpring,0)
  // D6 relative pose is child w.r.t. driver. Unity stores the inverse
  // configurable target. A reflected X axis changes the Y and Z signs.
  const twist=new P.PxJointAngularLimitPair(-15*rad,20*rad,spring)
  // On this wasm version a soft elliptical cone applied torque even at
  // identity in the unloaded test. Preserve both soft spans independently.
  const swing=new P.PxJointLimitPyramid(-20*rad,20*rad,-15*rad,15*rad,spring)
  j.setTwistLimit(twist);j.setPyramidSwingLimit(swing)
  P.destroy(twist);P.destroy(swing);P.destroy(spring)
  space.limit(j,.05)
  space.drive(j,P.PxD6DriveEnum.eZ,c.linearSpring,c.linearDamper,1e20)
  j.setAngularDriveConfig(P.PxD6AngularDriveConfigEnum.eSLERP)
  space.drive(j,P.PxD6DriveEnum.eSLERP,c.spring,c.damper,c.max)
  const [x,y,z]=c.target
  rot.setFromEuler(euler.set(x*rad,y*rad,z*rad,'XYZ')).invert()
  j.setDrivePosition(space.pose(origin,rot))
}
function primaryBody(rig,b,p){
  const s=rig.space,a=b.px,P=s.P
  a.scale=b.native.scale
  a.actor=s.actor(toWorld(rig,a.anchor,v),rot.multiplyQuaternions(rig.turn,a.bind),false,true)
  const r=.04*a.scale
  const core=s.sphere(a.actor,r,0,primary,contact)
  core.setLocalPose(s.pose(v.set(-b.form.side*.0061,-.0073,.1529).multiplyScalar(a.scale)))
  const j=a.joint=s.d6(rig.chest,a.actor,s.pose(a.anchor,a.bind))
  for(const axis of [2,3,4,5])j.setMotion(axis,P.PxD6MotionEnum.eLIMITED)
  configureJoint(s,b,p)
  a.sums=Array.from({length:8},()=>new V())
  a.buffer=a.sums.map(()=>new V())
  a.force=new V()
  a.nodes=[]
  a.links=[]
  const m=b.magic?{...b.meshControls,softVerticesColliderAdditionalNormalOffset:b.magic.value.inset}:b.meshControls
  const lookup=new Map()
  for(const [n,set] of b.sets.entries()){
    const slot=vamNodes.slots[set.slot]
    const entry={pos:new V(),rot:new Q(),world:new V(),previous:new V(),error:new V()}
    targetPose(b,n,rig.mesh,rig.normals,entry)
    toWorld(rig,entry.pos,entry.world)
    rot.multiplyQuaternions(rig.turn,entry.rot)
    const drive=entry.driver=s.actor(entry.world,rot,true)
    const actor=entry.actor=s.actor(entry.world,rot)
    const c=entry.config=softSettings(set,m,a.scale,b.native.radius)
    const mask=contact|(m.allowSelfCollision?allowed(slot):0)
    s.sphere(actor,c.radius,c.offset,1<<set.slot,mask)
    if(c.second)s.sphere(actor,c.second.radius,c.second.offset,1<<set.slot,mask)
    // SuperController constructor defaults. Serialized overrides are unknown.
    actor.setMaxAngularVelocity(20)
    actor.setMaxDepenetrationVelocity(1)
    actor.setSolverIterationCounts(slot.solverIterations,1)
    actor.setMass(c.mass)
    const inertia=.4*c.mass*c.radius*c.radius
    actor.setMassSpaceInertiaTensor(s.vec(inertia,inertia,inertia))
    const j=entry.joint=s.d6(drive,actor)
    for(let axis=0;axis<3;axis++){
      j.setMotion(axis,c.limit?P.PxD6MotionEnum.eLIMITED:P.PxD6MotionEnum.eLOCKED)
      s.drive(j,axis,c.spring,c.damper,vamNodes.native.springMaxForce)
    }
    if(c.limit)s.limit(j,c.limit)
    const i=3*n
    b.limit[i]=100*c.limit;b.mass[i]=c.mass;b.spring[i]=c.spring;b.damper[i]=c.damper
    b.colliderRadius[i]=100*c.radius;b.colliderOffset[i]=100*c.offset
    a.nodes.push(entry)
    lookup.set(set.target,entry)
  }
  for(const [n,set] of b.sets.entries())for(const index of set.links){
    const l=a.nodes[n],r=lookup.get(rig.asset.sets[index].target)
    a.links.push(s.distance(l.actor,r.actor,l.pos.distanceTo(r.pos),l.config.linkK,l.config.linkD))
  }
}
function readBone(rig,b){
  const a=b.px,pose=a.actor.getGlobalPose(),q=pose.q
  const local=fromWorld(rig,pose.p,a.position).sub(a.anchor)
  a.shift[0]=local.x*100;a.shift[1]=local.y*100;a.shift[2]=local.z*100
  const rel=a.q.set(q.x,q.y,q.z,q.w).premultiply(rig.inv).premultiply(a.inv).normalize()
  euler.setFromQuaternion(rel,'XYZ')
  a.angles[0]=euler.x;a.angles[1]=euler.y;a.angles[2]=euler.z
  const drive=axes[a.bone]
  const localZ=v.copy(local).applyQuaternion(rot.copy(rig.chestBind).invert()).z/a.scale
  const d=milk.drivers[a.bone]
  b.impact=a.impactValue=a.impact?clamp((d.startZ-drive.anchor[2]-localZ)*100/d.fullTravelCm,0,1):0
  b.joint.state.set([euler.y,euler.x,v.copy(local).applyQuaternion(a.inv).z*100])
  b.joint.atLimit=Math.abs(b.joint.state[2])>=4.999
}
function feedback(rig,b,dt){
  const a=b.px,m=b.meshControls,scale=a.scale
  const threshold=scale*m.softVerticesBackForceThresholdDistance
  for(const sum of a.sums)sum.setScalar(0)
  if(m.on)for(const [n,set] of b.sets.entries()){
    const error=a.nodes[n].error
    a.sums[set.slot].add(v.set(deadZone(error.x,threshold),deadZone(error.y,threshold),deadZone(error.z,threshold)))
  }
  a.force.setScalar(0)
  for(let i=0;i<8;i++)a.force.add(slotForce(a.sums[i],a.buffer[i],m,scale,dt,vamNodes.slots[i].backForceResponse))
  if(a.force.lengthSq())a.actor.addForce(rig.space.vec(a.force.x,a.force.y,a.force.z))
  v.copy(a.force).applyQuaternion(rig.inv).toArray(b.force)
}
function aimNodes(rig,b){
  const a=b.px,s=rig.space
  for(let n=0;n<a.nodes.length;n++){
    const o=a.nodes[n]
    targetPose(b,n,rig.mesh,rig.normals,o)
    toWorld(rig,o.pos,o.world)
    // At a one-to-one fixed cadence the previous simulated chest and the
    // current kinematic step are separated by one skin sample. Extrapolate
    // internal motion once, before transforming into the new chest frame.
    const step=v.copy(o.pos).sub(o.oldPos??o.pos)
    if(!o.oldPos)o.oldPos=new V()
    o.oldPos.copy(o.pos)
    step.applyQuaternion(rig.turn)
    w.copy(o.world).add(step)
    o.driver.setKinematicTarget(s.pose(w,rot.multiplyQuaternions(rig.turn,o.rot)))
  }
}
function handInput(rig,p,contacts){
  const s=rig.space
  let used=0
  for(const c of contacts){
    if(c.ball||c.finger!==undefined){
      const rad=(c.radius||p.radius)*.01
      const pos=v.fromArray(c.ball??c.center).multiplyScalar(.01)
      toWorld(rig,pos,w)
      let proxy=rig.probes[used]
      if(!proxy||proxy.radius!==rad){
        if(proxy)s.remove(proxy.actor)
        const actor=s.actor(w,idQ,true)
        s.sphere(actor,rad,0,contact,255|primary)
        proxy=rig.probes[used]={actor,radius:rad}
      }
      proxy.actor.setKinematicTarget(s.pose(w));used++
    }else if(c.target&&c.anchor){
      // The input tool is a local grab, distinct from the native springs.
      for(const b of rig.bodies)if(!c.side||b.form.side===c.side){
        const a=b.px
        const offset=v.fromArray(c.target).sub(w.fromArray(b.x,b.tip)).multiplyScalar(.01)
        const force=offset.multiplyScalar(100*p.grip/100*(c.hold??1)).clampLength(0,25).applyQuaternion(rig.turn)
        a.actor.addForce(s.vec(force.x,force.y,force.z))
      }
    }
  }
  while(rig.probes.length>used)s.remove(rig.probes.pop().actor)
}
function finish(rig,b,dt){
  const a=b.px,m=b.meshControls
  b.prev.set(b.x)
  b.pressing=false
  for(let n=0;n<a.nodes.length;n++){
    const o=a.nodes[n],set=b.sets[n],i=n*3
    o.previous.copy(o.error)
    const pos=o.actor.getGlobalPose().p
    o.error.set(pos.x,pos.y,pos.z)
    const tgt=o.driver.getGlobalPose().p
    o.error.sub(v.set(tgt.x,tgt.y,tgt.z))
    if(!m.on)o.error.setScalar(0)
    v.copy(o.error).applyQuaternion(rig.inv).multiplyScalar(100).toArray(b.delta,i)
    for(let k=0;k<3;k++){
      b.aim[i+k]=rig.mesh[3*set.target+k]
      b.x[i+k]=b.aim[i+k]+b.delta[i+k]
      b.vel[i+k]=(b.x[i+k]-b.prev[i+k])/dt
      b.anchorPose[i+k]=rig.mesh[3*set.anchor+k]
      b.origins[i+k]=set.center ? .5*(b.anchorPose[i+k]+b.aim[i+k]):b.aim[i+k]
    }
    if(!b.pressing)for(const proxy of rig.probes){
      const centre=proxy.actor.getGlobalPose().p
      if(v.fromArray(b.x,i).multiplyScalar(.01).applyQuaternion(rig.turn).add(rig.root)
        .sub(w.set(centre.x,centre.y,centre.z)).length()<proxy.radius+o.config.radius)b.pressing=true
    }
  }
  a.write.apply(rig.mesh,b.delta,rig.surface)
  for(let k=0;k<3;k++)b.slide[k]=b.aim[b.tip+k]-b.rest[b.tip+k]
}
export function storeSurface(b){
  const rig=b?.px?.rig
  if(!rig)return
  const ids=rig.asset.ids,packed=new Float32Array(ids.length*3)
  for(let i=0;i<ids.length;i++)for(let j=0;j<3;j++)packed[3*i+j]=rig.surface[3*ids[i]+j]
  return packed
}
export function replaySurface(b,packed){
  const a=b?.px,rig=a?.rig
  if(!rig||!packed)return
  const ids=rig.asset.ids,x=a.replay??=rig.base.slice()
  for(let i=0;i<ids.length;i++)for(let j=0;j<3;j++)x[3*ids[i]+j]=packed[3*i+j]
}
export function presentationSurface(bodies){
  const a=bodies[0].px,rig=a.rig
  if(a.replay)return a.replay
  if(!rig||a.interpolation==null||a.interpolation>=1)return rig?.surface
  // Lerp(joint0,joint1) - Lerp(driver0,driver1) equals the lerp of
  // the two relative displacements. Transform after world interpolation.
  const x=rig.interpolated??=rig.mesh.slice()
  x.set(rig.mesh)
  for(const b of bodies){
    const weights=b.px,buffer=weights.moves??=b.delta.slice()
    for(let n=0;n<weights.nodes.length;n++){
      const o=weights.nodes[n]
      v.lerpVectors(o.previous,o.error,a.interpolation).applyQuaternion(rig.inv).multiplyScalar(100).toArray(buffer,n*3)
    }
    weights.write.apply(rig.mesh,buffer,x)
  }
  return x
}
export function releasePerson(bodies){
  const rig=bodies?.[0]?.px?.rig
  if(rig)rig.space.dispose()
  if(bodies)for(const b of bodies)if(b.px)b.px.rig=null
}
function makeRig(bodies,p,rotation){
  const space=new PxSpace(),asset=bodies[0].native,base=asset.physxRest.slice()
  for(const id of asset.ids)base[3*id+1]+=AOFIE_Y
  const rig={space,asset,base,bodies,probes:[],mesh:base.slice(),surface:base.slice(),normals:new Float32Array(base.length),
    turn:new Q(),inv:new Q(),root:new V(),chestBind:reflected(axes.chest.quat),hz:p.hz,control:p.BreastControl,
    meshInput:p.BreastPhysicsMesh,magic:p.TittyMagic}
  frameOf(rig,rotation)
  rig.chest=space.actor(rig.root,rig.turn,true)
  normals(rig)
  for(const b of bodies){
    const a=b.px
    a.rig=rig
    a.read=observeVolume(asset.indices,base,a.write)
    a.angles.fill(0);a.shift.fill(0);a.impactValue=0
    primaryBody(rig,b,p)
  }
  return rig
}
export function stepPerson(bodies,dt,p,acc,contacts,rotation){
  let rig=bodies[0].px.rig
  if(rig&&(rig.meshInput!==p.BreastPhysicsMesh||rig.hz!==p.hz||rig.magic!==p.TittyMagic)){
    releasePerson(bodies);rig=null
  }
  if(!rig){
    for(const b of bodies)b.syncControls(p)
    rig=makeRig(bodies,p,rotation)
  }
  const s=rig.space
  frameOf(rig,rotation)
  if(rig.control!==p.BreastControl){
    for(const b of bodies)configureJoint(s,b,p)
    rig.control=p.BreastControl
  }
  const extra=rotation?.extraGravity
  s.scene.setGravity(rotation?.rigMatrix?s.vec(-p.ax+(extra?.[0]??0),-p.gravity-p.ay+(extra?.[1]??0),-p.az+(extra?.[2]??0)):
    s.vec(acc[0]*.01,acc[1]*.01,acc[2]*.01))
  rig.chest.setKinematicTarget(s.pose(rig.root,rig.turn))
  normals(rig)
  for(const b of bodies){
    feedback(rig,b,dt)
    aimNodes(rig,b)
  }
  handInput(rig,p,contacts)
  s.scene.simulate(dt)
  if(!s.scene.fetchResults(true))throw Error('Physics step did not finish')
  for(const b of bodies)readBone(rig,b)
  skin(rig)
  rig.surface.set(rig.mesh)
  for(const b of bodies)finish(rig,b,dt)
  return {depth:0,across:0}
}
