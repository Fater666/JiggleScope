import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {gravityStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {TorsoFrame,motionTarget} from '../src/motion.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {wear} from '../src/wardrobe.js'

const asset=nativeTorso('victoria',750)
const dt=1/120
function fixed(angle,changes={},outfit='fitted'){
  const p={...gravityStudy,poseAngle:angle}
  wear(p,outfit)
  Object.assign(p,changes)
  const b=new VamTissue(p,1,asset)
  const pose=motionTarget(.5,p,new Float64Array(6))
  const rot=new TorsoFrame().sample(new Matrix4().makeRotationX(pose[3]),dt,p)
  for(let i=0;i<360;i++)b.step(dt,p,rot.drive,[],rot)
  const groups=[0,1,2,3].map(g=>{
    const group=b.sets.flatMap((s,i)=>s.group===g?[i*3+2]:[])
    return group.reduce((sum,i)=>sum+b.x[i]-b.rest[i],0)/group.length
  })
  return {body:b,z:b.x[b.tip+2]-b.referenceDepth,groups,rot}
}
test('projection separates gravity, external loads and instantaneous translation',()=>{
  const p={...gravityStudy,ax:2,az:3}
  const m=new Matrix4().makeRotationX(Math.PI/2)
  const rig=new TorsoFrame()
  rig.sample(m,dt,p)
  m.setPosition(.013,.05,.006)
  const sample=rig.sample(m,dt,p)
  assert.ok(Math.abs(sample.gravity[2]-981)<1e-8&&Math.abs(sample.gravity[1])<1e-8)
  assert.ok(Math.abs(sample.translation[2])>100)
  const extra=fixed(0,{az:-4})
  assert.equal(extra.body.joint.equilibrium,0)
})
test('the same chest and dress gain static separation when facing down, not when standing or supine',()=>{
  const old=fixed(90,{previousGravity:true}),horizontal=fixed(90),upright=fixed(0),supine=fixed(-90)
  assert.ok(Math.abs(old.z-1.202)<.02)
  assert.ok(Math.abs(upright.z)<.01&&supine.z<-.5)
  assert.ok(horizontal.z>3.9&&horizontal.z<4.4)
  assert.deepEqual(old.body.rest,horizontal.body.rest)
  assert.deepEqual(old.body.anchorRest,horizontal.body.anchorRest)
  for(const i of [0,1,2,3])assert.ok(horizontal.groups[i]>old.groups[i])
  assert.ok(horizontal.groups[1]<horizontal.groups[0]&&horizontal.groups[0]<horizontal.groups[3])
  let prior=upright.z
  for(const angle of [15,30,45,60,75,90]){
    const result=fixed(angle)
    assert.ok(result.z>prior,angle+' degrees')
    prior=result.z
  }
})
test('zero gravity has no pose bias, the new pull is independent of support and global gravity',()=>{
  for(const angle of [-90,0,90])assert.ok(Math.abs(fixed(angle,{gravity:0}).z-fixed(0,{gravity:0}).z)<1e-5)
  const normal=fixed(90)
  assert.ok(fixed(90,{gravity:4.9}).z<normal.z&&fixed(90,{gravity:19.62}).z>normal.z)
  assert.ok(fixed(90,{gravityPull:0}).z<.4&&fixed(90,{gravityPull:160}).z>normal.z)
  assert.ok(fixed(90,{},'sport').z<normal.z&&fixed(90,{},'').z>normal.z)
  assert.ok(Math.abs(fixed(90,{depthDamping:160}).z-normal.z)<.01)
})
test('gravity observation settings and bounds survive offline links',()=>{
  const p={...gravityStudy,poseAngle:37,gravityPull:125}
  const q=readConfiguration(new URL(configurationLink(p,'file:///lab.html')).hash)
  assert.equal(q.mode,'gravityPose')
  assert.equal(q.poseAngle,37);assert.equal(q.gravityPull,125)
  for(const key of ['gravityPull=161','poseAngle=91','poseAngle=-91','region=full'])assert.equal(readConfiguration('#jl=1&mode=gravityPose&'+key),null)
})
