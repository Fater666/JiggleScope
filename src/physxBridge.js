// PhysX 5.12 runs in SI units. One foundation per wasm module, one scene
// per independent preview. Only the optional reference build supplies it.
let sdk
export function registerPhysX(P){
  if(sdk?.P===P)return sdk
  const allocator=new P.PxDefaultAllocator(),errors=new P.PxDefaultErrorCallback()
  const foundation=P.CreateFoundation(P.PHYSICS_VERSION,allocator,errors)
  const scale=new P.PxTolerancesScale()
  const physics=P.CreatePhysics(P.PHYSICS_VERSION,foundation,scale)
  if(!P.InitExtensions(physics))throw Error('PhysX extensions unavailable')
  const dispatcher=P.DefaultCpuDispatcherCreate(0)
  return sdk={P,physics,scale,allocator,foundation,errors,dispatcher}
}

const noRotation={x:0,y:0,z:0,w:1}
const origin={x:0,y:0,z:0}
export class PxSpace {
  constructor(){
    const api=sdk||registerPhysX(globalThis.jigglePhysX)
    const {P,physics,scale,dispatcher}=api
    this.P=P;this.physics=physics
    const desc=new P.PxSceneDesc(scale)
    desc.cpuDispatcher=dispatcher
    desc.filterShader=P.DefaultFilterShader()
    this.scene=physics.createScene(desc)
    P.destroy(desc)
    this.material=physics.createMaterial(.5,.5,0)
    this.zero=new P.PxTransform(P.PxIDENTITYEnum.PxIdentity)
    this.temp=new P.PxTransform(P.PxIDENTITYEnum.PxIdentity)
    this.vector=new P.PxVec3(0,0,0)
    this.spring=new P.PxSpring(0,0)
    this.filter=new P.PxFilterData(0,0,0,0)
    this.actors=new Set()
    this.joints=[]
  }
  vec(x,y,z){
    const v=this.vector
    v.x=x;v.y=y;v.z=z
    return v
  }
  pose(p=origin,q=noRotation){
    const t=this.temp,v=t.p,r=t.q
    v.x=p.x;v.y=p.y;v.z=p.z
    r.x=q.x;r.y=q.y;r.z=q.z;r.w=q.w
    return t
  }
  actor(p,q,kinematic=false,gravity=false){
    const {physics,scene,P}=this
    const b=physics.createRigidDynamic(this.pose(p,q))
    if(kinematic)b.setRigidBodyFlag(P.PxRigidBodyFlagEnum.eKINEMATIC,true)
    b.setActorFlag(P.PxActorFlagEnum.eDISABLE_GRAVITY,!gravity)
    b.setLinearDamping(0);b.setAngularDamping(0)
    b.setSolverIterationCounts(15,1)
    b.setSleepThreshold(0)
    scene.addActor(b)
    this.actors.add(b)
    return b
  }
  remove(b){
    if(this.actors.delete(b))b.release()
  }
  sphere(actor,radius,offset,group,mask){
    const {P,physics,filter}=this
    const geo=new P.PxSphereGeometry(radius)
    const shape=physics.createShape(geo,this.material,true)
    P.destroy(geo)
    filter.word0=group;filter.word1=mask
    shape.setSimulationFilterData(filter)
    shape.setContactOffset(.001)
    shape.setLocalPose(this.pose({x:0,y:0,z:offset}))
    actor.attachShape(shape)
    shape.release()
    return shape
  }
  d6(driver,dynamic,base=this.zero){
    const j=this.P.D6JointCreate(this.physics,driver,base,dynamic,this.zero)
    this.joints.push(j)
    return j
  }
  drive(j,axis,k,c,force){
    const d=new this.P.PxD6JointDrive(k,c,force,false)
    j.setDrive(axis,d)
    this.P.destroy(d)
  }
  limit(j,length){
    const d=new this.P.PxJointLinearLimit(length,this.spring)
    j.setDistanceLimit(d)
    this.P.destroy(d)
  }
  distance(a,b,length,k,c){
    const {P,physics,zero}=this
    const link=P.DistanceJointCreate(physics,a,zero,b,zero)
    this.joints.push(link)
    const flags=P.PxDistanceJointFlagEnum
    for(const flag of [flags.eMAX_DISTANCE_ENABLED,flags.eMIN_DISTANCE_ENABLED,flags.eSPRING_ENABLED])
      link.setDistanceJointFlag(flag,true)
    link.setTolerance(.001)
    link.setMaxDistance(length);link.setMinDistance(length)
    link.setStiffness(k);link.setDamping(c)
    return link
  }
  dispose(){
    if(!this.scene)return
    for(const j of this.joints)j.release()
    for(const b of this.actors)b.release()
    this.actors.clear()
    this.material.release()
    this.scene.release()
    this.scene=null
    for(const obj of [this.zero,this.temp,this.vector,this.spring,this.filter])this.P.destroy(obj)
  }
}
