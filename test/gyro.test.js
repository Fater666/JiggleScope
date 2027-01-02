import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Group,Matrix3,Quaternion,Vector3} from 'three'
import {PhoneMotion} from '../src/gyro.js'
import {TorsoFrame,advancePose} from '../src/motion.js'
import {positionRig,newHipDrive} from '../src/hips.js'
import {initial,liftStudy,milkProfile} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {releasePerson} from '../src/personRig.js'
import {testRuntime} from '../tools/physx/node-runtime.mjs'

const runtime=existsSync(new URL('../tools/physx/node_modules/physx-js-webidl/physx-js-webidl.wasm',import.meta.url))
const runPhysx=runtime?test:test.skip
if(runtime&&!globalThis.jigglePhysX)globalThis.jigglePhysX=await testRuntime()

const manual=[1,2,3,0,0,0]
function settle(s,p=initial){
  for(let i=0;i<160;i++)s.drivePose(manual,1/120,p,100)
  return Array.from(s.pose)
}
function loads(s,gain=100,camera=null,worldToLocal=null){
  const frame={drive:[0,-981,0],translation:[0,0,0]}
  s.applyAcceleration(frame,gain,camera,worldToLocal)
  return frame
}
test('tilt is relative to the first sample and handles heading wraparound',()=>{
  const s=new PhoneMotion()
  s.orientation({alpha:359,beta:0,gamma:0})
  assert.deepEqual(settle(s),manual)
  s.orientation({alpha:1,beta:0,gamma:0})
  assert.ok(Math.abs(settle(s)[5]-2*Math.PI/180)<.001)
  s.center(0)
  s.orientation({alpha:25,beta:85,gamma:12})
  assert.ok(settle(s).slice(3).every(x=>Math.abs(x)<.001))
})
test('landscape maps tilt and acceleration to the screen axes without adding gravity twice',()=>{
  const s=new PhoneMotion()
  s.center(90)
  s.orientation({beta:0,gamma:0})
  s.orientation({beta:30,gamma:0})
  s.motion({accelerationIncludingGravity:{x:0,y:9.81,z:0}},90)
  const pose=settle(s)
  assert.ok(Math.abs(pose[4]-Math.PI/6)<.001)
  assert.equal(loads(s).drive[1],-981)
  s.motion({acceleration:{x:3,y:0,z:0}},100)
  settle(s)
  const f=loads(s,50)
  assert.ok(Math.abs(f.drive[1]+1131)<.01)
  assert.ok(Math.abs(f.translation[1]+150)<.01)
  assert.ok(Math.abs(f.extraGravity[1]+1.5)<.001)
  assert.deepEqual(loads(s,0).drive,[0,-981,0])
})
test('invalid samples are ignored, stale acceleration decays and rotation rate works on its own',()=>{
  const s=new PhoneMotion()
  s.orientation({beta:null,gamma:0})
  s.motion({rotationRate:{beta:90,gamma:0,alpha:0}},0)
  s.motion({rotationRate:{beta:90,gamma:0,alpha:0},acceleration:{x:1000,y:0,z:0}},50)
  assert.ok(Math.abs(settle(s)[3]-Math.PI/40)<.001)
  assert.ok(Math.abs(loads(s).drive[0])<=1800)
  s.motion({acceleration:{x:null,y:Infinity,z:0}},90)
  for(let i=0;i<120;i++)s.drivePose(manual,1/120,initial,500)
  assert.ok(Math.abs(loads(s).drive[0])<.001)
  assert.ok(Math.abs(settle(s,{...initial,tiltGain:0})[3])<.001)
})
test('accelerationIncludingGravity fallback high-passes shakes while ignoring steady gravity',()=>{
  const s=new PhoneMotion()
  // Steady holding gravity produces zero linear shake.
  for(let i=0;i<20;i++)s.motion({accelerationIncludingGravity:{x:0,y:9.81,z:0}},i*16)
  for(let i=0;i<40;i++)s.drivePose(manual,1/120,initial,320)
  assert.ok(Math.abs(loads(s).drive[1]+981)<.01)
  assert.ok(Math.abs(loads(s).drive[0])<.01)
  // A sudden lateral shake passes through the high-pass gravity filter.
  s.motion({accelerationIncludingGravity:{x:8,y:9.81,z:0}},336)
  for(let i=0;i<40;i++)s.drivePose(manual,1/120,initial,340)
  const f=loads(s,100)
  assert.ok(f.drive[0]<-650,'expected lateral shake drive, got '+f.drive[0])
  assert.ok(f.extraGravity[0]<-6.5,'expected world extraGravity, got '+f.extraGravity[0])
})
test('camera and torso frames orient screen-space shake acceleration consistently',()=>{
  const s=new PhoneMotion()
  s.motion({acceleration:{x:6,y:0,z:0}},100)
  settle(s)
  // Camera rotated +90 deg around Y (side view): screen +X maps to world -Z.
  const camSide=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2)
  const invIdentity=new Matrix3().identity()
  const f=loads(s,100,camSide,invIdentity)
  assert.ok(Math.abs(f.extraGravity[0])<.001)
  assert.ok(Math.abs(f.extraGravity[2]-6)<.01)
  assert.ok(Math.abs(f.drive[2]-600)<.1)
  assert.ok(Math.abs(f.translation[2]-600)<.1)
})
runPhysx('PhysX solver responds to phone shake linear acceleration without tilt',()=>{
  const p=milkProfile({...liftStudy('aofie'),mode:'gyro',engine:'physx',cloth:false,hz:60})
  const asset=nativeTorso(p.figure,p.breastSize,p)
  const bodies=[-1,1].map(side=>new VamTissue(p,side,asset))
  const phone=new PhoneMotion()
  const root=new Group(),pelvis=new Group();root.add(pelvis)
  const frame=new TorsoFrame(),hipDrive=newHipDrive()
  const pose=new Float64Array(6),poseV=new Float64Array(6),restPose=new Float64Array(6)
  const idQ=new Quaternion()
  const dt=1/60
  try{
    const settleFrame={...new TorsoFrame().sample(root.matrix,dt,p),settling:true}
    for(let i=0;i<60;i++)stepBreasts(bodies,dt,p,settleFrame.drive,[],settleFrame)
    const base=bodies[1].marker()
    let peak=0
    for(let i=0;i<150;i++){
      const t=i*dt
      phone.motion({acceleration:{x:10*Math.sin(2*Math.PI*3*t),y:10*Math.cos(2*Math.PI*3*t),z:0}},i*16.67)
      const target=phone.drivePose(restPose,dt,p,i*16.67)
      advancePose(0,p,target,dt,pose,poseV)
      positionRig(root,pelvis,pose,idQ,p,hipDrive)
      const inertia=frame.sample(root.matrix,dt,p)
      phone.applyAcceleration(inertia,p.shakeGain,idQ,frame.inverse)
      stepBreasts(bodies,dt,p,inertia.drive,[],inertia)
      if(i>20)peak=Math.max(peak,bodies[1].marker().distanceTo(base))
    }
    assert.ok(peak>2.5,'expected PhysX breast shake > 2.5 cm, got '+peak.toFixed(3))
  }finally{
    releasePerson(bodies)
  }
})
