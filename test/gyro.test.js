import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Group,Matrix3,Quaternion,Vector3} from 'three'
import {PhoneMotion} from '../src/gyro.js'
import {TorsoFrame,advancePose} from '../src/motion.js'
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
function settle(s,p=initial,now=500){
  for(let i=0;i<160;i++)s.drivePose(manual,1/120,p,now)
  return Array.from(s.pose)
}
function loads(s,gain=100,camera=null,worldToLocal=null,tiltGain=100){
  const frame={drive:[0,-981,0],gravity:[0,-981,0],translation:[0,0,0]}
  s.applyAcceleration(frame,gain,camera,worldToLocal,9.81,tiltGain)
  return frame
}
test('tilt stays relative, handles heading wraparound, and never rotates the body pose',()=>{
  const s=new PhoneMotion()
  s.orientation({alpha:359,beta:0,gamma:0},0)
  assert.deepEqual(settle(s),manual)
  assert.ok(Math.abs(s.angles.z)<.001)
  s.orientation({alpha:1,beta:0,gamma:0},20)
  // Body pose stays fixed at manual; relative tilt is tracked in angles for gravity shift.
  assert.deepEqual(settle(s),manual)
  assert.ok(Math.abs(s.angles.z-2*Math.PI/180)<.001)
  s.center(0)
  s.orientation({alpha:25,beta:85,gamma:12},30)
  assert.deepEqual(settle(s),manual)
  assert.ok(Math.abs(s.angles.x)<.001&&Math.abs(s.angles.y)<.001&&Math.abs(s.angles.z)<.001)
})
test('landscape maps tilt gravity and boosted linear shake without rotating torso or adding gravity twice',()=>{
  const s=new PhoneMotion()
  s.center(90)
  s.orientation({beta:0,gamma:0},0)
  s.orientation({beta:30,gamma:0},20)
  s.motion({accelerationIncludingGravity:{x:0,y:9.81,z:0}},90)
  assert.deepEqual(settle(s,initial,500),manual)
  assert.ok(Math.abs(s.angles.y-Math.PI/6)<.001)
  assert.ok(Math.abs(loads(s,100,null,null,0).drive[1]+981)<.01)
  s.motion({acceleration:{x:3,y:0,z:0}},100)
  settle(s,initial,100)
  const f=loads(s,50,null,null,0)
  // 3 m/s² * 3.2 boost * 50% = 4.8 m/s² = 480 cm/s² downward inertial load
  assert.ok(Math.abs(f.drive[1]+1461)<1)
  assert.ok(Math.abs(f.translation[1]+480)<1)
  assert.ok(Math.abs(f.extraGravity[1]+4.8)<.02)
  assert.deepEqual(loads(s,0,null,null,0).drive,[0,-981,0])
})
test('invalid samples are ignored, stale forces decay and wrist rotationRate drives strong jiggle force',()=>{
  const s=new PhoneMotion()
  s.orientation({beta:null,gamma:0},0)
  s.motion({rotationRate:{beta:180,gamma:0,alpha:0}},0)
  s.motion({rotationRate:{beta:180,gamma:0,alpha:0},acceleration:{x:1000,y:0,z:0}},50)
  assert.deepEqual(settle(s,initial,50),manual)
  assert.ok(Math.abs(s.angles.x-Math.PI/20)<.005)
  const capped=loads(s,100,null,null,0)
  assert.ok(Math.hypot(...capped.extraGravity)<=48.01)
  assert.ok(Math.abs(capped.drive[1]+981)>300,'expected wrist rotation to drive vertical bounce')
  s.motion({acceleration:{x:null,y:Infinity,z:0}},90)
  for(let i=0;i<160;i++)s.drivePose(manual,1/120,initial,500)
  assert.ok(Math.abs(loads(s,100,null,null,0).drive[0])<.01)
  assert.ok(Math.abs(loads(s,100,null,null,0).drive[1]+981)<.01)
  assert.ok(Math.abs(settle(s,{...initial,tiltGain:0},500)[3])<.001)
  assert.ok(Math.abs(s.angles.x)<.001)
})
test('tilting shifts gravity vector on tissue without rotating the body',()=>{
  const s=new PhoneMotion()
  s.orientation({alpha:0,beta:80,gamma:0},0)
  s.orientation({alpha:0,beta:125,gamma:0},40)
  settle(s,initial,500)
  const f=loads(s,0,null,null,100)
  // Pitching phone forward +45 deg pulls gravity forward (+Z) without rotating pose.
  assert.ok(f.gravity[2]>600,'expected forward gravity shift, got '+f.gravity[2])
  assert.ok(f.extraGravity[2]>6,'expected PhysX forward gravity shift, got '+f.extraGravity[2])
})
test('accelerationIncludingGravity fallback high-passes shakes while ignoring steady gravity',()=>{
  const s=new PhoneMotion()
  for(let i=0;i<20;i++)s.motion({accelerationIncludingGravity:{x:0,y:9.81,z:0}},i*16)
  for(let i=0;i<60;i++)s.drivePose(manual,1/120,initial,320)
  assert.ok(Math.abs(loads(s,100,null,null,0).drive[1]+981)<.01)
  assert.ok(Math.abs(loads(s,100,null,null,0).drive[0])<.01)
  s.motion({accelerationIncludingGravity:{x:8,y:9.81,z:0}},336)
  for(let i=0;i<40;i++)s.drivePose(manual,1/120,initial,340)
  const f=loads(s,100,null,null,0)
  assert.ok(f.drive[0]<-1600,'expected strong boosted lateral shake drive, got '+f.drive[0])
  assert.ok(f.extraGravity[0]<-16,'expected world extraGravity, got '+f.extraGravity[0])
})
test('camera and torso frames orient screen-space shake acceleration consistently',()=>{
  const s=new PhoneMotion()
  s.motion({acceleration:{x:6,y:0,z:0}},100)
  settle(s,initial,100)
  const camSide=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2)
  const invIdentity=new Matrix3().identity()
  const f=loads(s,100,camSide,invIdentity,0)
  assert.ok(Math.abs(f.extraGravity[0])<.001)
  assert.ok(Math.abs(f.extraGravity[2]-19.2)<.05)
  assert.ok(Math.abs(f.drive[2]-1920)<5)
  assert.ok(Math.abs(f.translation[2]-1920)<5)
})
runPhysx('PhysX and Volume solvers jiggle strongly from wrist wiggle and shake while keeping body upright',()=>{
  for(const engine of ['lab','physx']){
    const p=milkProfile({...liftStudy('aofie'),mode:'gyro',engine,cloth:false,hz:60})
    const asset=nativeTorso(p.figure,p.breastSize,p)
    const bodies=[-1,1].map(side=>new VamTissue(p,side,asset))
    const phone=new PhoneMotion()
    const root=new Group()
    const frame=new TorsoFrame()
    const pose=new Float64Array(6),poseV=new Float64Array(6),restPose=new Float64Array(6)
    const idQ=new Quaternion()
    const dt=1/60
    try{
      const settleFrame={...new TorsoFrame().sample(root.matrix,dt,p),settling:true}
      for(let i=0;i<60;i++)stepBreasts(bodies,dt,p,settleFrame.drive,[],settleFrame)
      const base=bodies[1].marker()
      let peak=0,maxBodyRot=0
      for(let i=0;i<150;i++){
        const t=i*dt,now=i*16.67
        phone.orientation({alpha:0,beta:80+15*Math.sin(2*Math.PI*3*t),gamma:0},now)
        phone.motion({
          rotationRate:{alpha:300*Math.cos(2*Math.PI*3*t),beta:200*Math.sin(2*Math.PI*3*t),gamma:0},
          acceleration:{x:5*Math.sin(2*Math.PI*3*t),y:5*Math.cos(2*Math.PI*3*t),z:0}
        },now)
        const target=phone.drivePose(restPose,dt,p,now)
        advancePose(0,p,target,dt,pose,poseV)
        maxBodyRot=Math.max(maxBodyRot,Math.abs(pose[3]),Math.abs(pose[4]),Math.abs(pose[5]))
        root.position.fromArray(pose)
        root.rotation.set(pose[3],pose[4],pose[5],'YXZ')
        root.updateMatrixWorld()
        const inertia=frame.sample(root.matrix,dt,p)
        phone.applyAcceleration(inertia,p.shakeGain,idQ,frame.inverse,p.gravity,p.tiltGain)
        stepBreasts(bodies,dt,p,inertia.drive,[],inertia)
        if(i>20)peak=Math.max(peak,bodies[1].marker().distanceTo(base))
      }
      assert.equal(maxBodyRot,0,engine+' body must remain upright')
      assert.ok(peak>4.5,'expected strong '+engine+' jiggle > 4.5 cm, got '+peak.toFixed(2))
    }finally{
      releasePerson(bodies)
    }
  }
})
