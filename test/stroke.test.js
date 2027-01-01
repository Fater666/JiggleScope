import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion} from 'three'
import {nativeProfile,supineStudy} from '../src/settings.js'
import {personDefaults,importPhysics,exportPhysics} from '../src/vamParameters.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {measureStroke} from '../tools/measure-stroke.mjs'
import {VamTissue} from '../src/vamTissue.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {stepBreasts} from '../src/breastContact.js'
import {positionRig} from '../src/hips.js'
import {TorsoFrame} from '../src/motion.js'
import {TorsoPlayer} from '../src/torsoClips.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'

const dt=1/120
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b)

test('VaM physics uses the stored scalar values and supports partial, atomic updates',()=>{
  const defaults=personDefaults('victoria')
  assert.deepEqual(defaults.BreastControl,{mass:.4,centerOfGravityPercent:.7,spring:30,damper:.4,
    positionSpringZ:500,positionDamperZ:5,targetRotationX:5,targetRotationY:0})
  const doc={atoms:[{type:'Person',storables:[
    {id:'BreastControl',spring:'22',targetRotationX:'-2.75',unrelated:'100'},
    {id:'BreastPhysicsMesh',softVerticesDistanceLimit:'0.045',on:'false'},
    {id:'geometry',clothing:[]}
  ]}]}
  const data=importPhysics(doc,defaults)
  assert.equal(data.BreastControl.spring,22)
  assert.equal(data.BreastControl.targetRotationX,-2.75)
  assert.equal(data.BreastControl.damper,.4)
  assert.equal(data.BreastPhysicsMesh.on,false)
  assert.equal(data.BreastPhysicsMesh.softVerticesDistanceLimit,.045)
  assert.equal(data.BreastControl.unrelated,undefined)
  assert.deepEqual(importPhysics(exportPhysics(data),defaults),data)
  assert.throws(()=>importPhysics({atoms:[...doc.atoms,...doc.atoms]},defaults))
  for(const bad of [-1,null,'NaN','',false,'Infinity']){
    assert.throws(()=>importPhysics({storables:[{id:'BreastControl',mass:bad}]},defaults))
  }
  assert.deepEqual(defaults,personDefaults('victoria'))
})

test('preset and offline link keep original names, metres and booleans',()=>{
  const p=nativeProfile({...supineStudy,fit:0,peeled:0})
  p.BreastControl.positionDamperZ=3.75
  p.BreastPhysicsMesh.allowSelfCollision=false
  p.BreastPhysicsMesh.groupCDamperMultiplier=3.8
  const hash=new URL(configurationLink(p,'file:///lab.html')).hash
  assert.ok(hash.includes('BreastPhysicsMesh.softVerticesDistanceLimit=0.03'))
  assert.deepEqual(readConfiguration(hash),p)
  assert.equal(readConfiguration('#jl=1&BreastControl.mass=0'),null)
  assert.equal(readConfiguration('#jl=1&BreastControl.fake=1'),null)
  assert.equal(readConfiguration('#jl=1&BreastControl.__proto__=1'),null)
  assert.equal(readConfiguration('#jl=1&binding=vam&figure=victoria').BreastControl,undefined)
})

test('surface distance, mass, radius and regional multipliers transfer once to the native controls',()=>{
  for(const figure of ['victoria','aofie']){
    const p=nativeProfile({...supineStudy,figure}),m=p.BreastPhysicsMesh
    const a=nativeTorso(figure,750),b=new VamTissue(p,1,a)
    near(m.softVerticesDistanceLimit,figure==='aofie'?.05:.03)
    near(b.limit[b.tip],m.softVerticesDistanceLimit*100)
    for(const [n,s] of b.sets.entries()){
      const group='group'+'ABCD'[s.group]
      near(b.spring[n*3],m.softVerticesCombinedSpring*m[group+'SpringMultiplier']*s.localSpring)
      near(b.damper[n*3],m.softVerticesCombinedDamper*m[group+'DamperMultiplier'])
      near(b.joint.regionalK[3*n],1)
      near(b.joint.regionalD[3*n],1)
      if(s.group!==3)near(b.colliderRadius[n*3],s.size*(figure==='aofie'?4.6:a.radius))
    }
    p.BreastPhysicsMesh={...m,softVerticesUseAutoColliderRadius:false,softVerticesColliderRadius:.021,
      softVerticesDistanceLimit:.01,softVerticesMass:.08,groupASpringMultiplier:1.8}
    b.step(dt,p,[0,0,-981])
    near(b.limit[b.tip],1)
    const node=b.sets.findIndex(s=>s.group===0)
    near(b.colliderRadius[3*node],2.1*b.sets[node].size)
    near(b.spring[3*node],m.softVerticesCombinedSpring*1.8*b.sets[node].localSpring)
    p.BreastPhysicsMesh={...m,on:false}
    b.step(dt,p,[0,0,-981])
    assert.ok(b.delta.every(v=>Math.abs(v)<1e-7))
  }
})

test('joint and soft limits affect different parts of the model',()=>{
  const p=nativeProfile(supineStudy)
  const before=measureStroke(p,3)
  const normal=measureStroke({...p,BreastControl:{...p.BreastControl,positionSpringZ:350,positionDamperZ:3}},3)
  assert.ok(normal.away>before.away+.5)
  assert.ok(Math.abs(normal.lower-before.lower)<.1)
  const q={...p,mode:'takeoff'}
  const jump=measureStroke(q,3)
  const loose=measureStroke({...q,BreastControl:{...p.BreastControl,spring:22}},3)
  assert.ok(loose.upper>jump.upper+.2)
  const locked=measureStroke({...q,BreastPhysicsMesh:{...p.BreastPhysicsMesh,softVerticesDistanceLimit:0}},3)
  assert.ok(locked.upper>3&&locked.lower< -3)
})

test('rising shoulder follows its connected anchors and replays without extra motion state',()=>{
  const p=nativeProfile({...supineStudy,figure:'aofie',mode:'takeoff'})
  p.BreastControl.damper=.22
  const ref=nativeTorso(p.figure,750),pair=[-1,1].map(s=>new VamTissue(p,s,ref))
  const model=createSculpture(pair,prepareVamSurface(ref,pair,p))
  const player=new TorsoPlayer(),rig=new Object3D(),turn=new Quaternion(),frame=new TorsoFrame()
  const manual=new Float64Array(6),pose=manual.slice()
  const orient=()=>{positionRig(rig,null,pose,turn,p);return frame.sample(rig.matrix,dt,p)}
  player.start(p,manual,pose,false)
  for(let i=-2;i<=0;i++){player.read(p.mode,i*dt,pose);orient()}
  const hold=new TorsoFrame().sample(rig.matrix,dt,p)
  for(let n=0;n<96;n++)stepBreasts(pair,dt,p,hold.drive,[],hold)
  for(let n=0;n<492;n++){
    player.advance(p,manual,dt,pose)
    const r=orient()
    stepBreasts(pair,dt,p,r.drive,[],r)
    if(pair[1].slide[1]>5&&!pair[1].joint.protected)break
  }
  assert.ok(pair[1].slide[1]>5)
  model.update(false)
  const x=model.geo.attributes.position.array,expected=x.slice()
  const recorded=pair.map(b=>({x:Float32Array.from(b.x),slide:b.slide.slice(),flatten:b.flatten}))
  for(const b of pair){
    for(const [n,s] of b.sets.entries())for(let k=0;k<3;k++)near(x[3*s.target+k],b.x[n*3+k],1e-5)
    b.x.set(b.aim)
  }
  model.update(true)
  for(const b of pair)for(const [n,s] of b.sets.entries())for(let k=0;k<3;k++){
    near(x[3*s.anchor+k],b.anchorPose[n*3+k],1e-5)
  }
  for(const [i,b] of pair.entries()){
    b.resetSlide()
    b.x.set(recorded[i].x);b.slide.set(recorded[i].slide);b.flatten=recorded[i].flatten
  }
  model.update(true)
  let drift=0
  for(let i=0;i<x.length;i++)drift=Math.max(drift,Math.abs(expected[i]-x[i]))
  assert.ok(drift<1e-5)
  model.geo.dispose()
})
