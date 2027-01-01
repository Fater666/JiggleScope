import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Vector3} from 'three'
import {milkProfile,milkStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {nativeArray} from '../src/nativeTorsoData.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts,frontPress} from '../src/breastContact.js'
import {vamNodes} from '../src/vamNodesData.js'
import {createVamWriteback} from '../src/vamWriteback.js'
import {skinPectoral} from '../src/skinPectoral.js'
import {jointSettings,softSettings,deadZone,slotForce,releasePerson,storeSurface,replaySurface,presentationSurface} from '../src/personRig.js'
import {testRuntime} from '../tools/physx/node-runtime.mjs'
import {runStudy} from '../tools/measure-physx.mjs'
import {configurationLink,readConfiguration} from '../src/share.js'

const asset=nativeTorso('sam',100,milkStudy)
const settings=()=>milkProfile({...milkStudy,engine:'physx',mode:'frontPress'})
const make=p=>[-1,1].map(s=>new VamTissue(p,s,asset))
const near=(v,t,eps=1e-6)=>assert.ok(Math.abs(v-t)<eps,v+' expected '+t)
const runtime=existsSync(new URL('../tools/physx/node_modules/physx-js-webidl/physx-js-webidl.wasm',import.meta.url))
const run=runtime?test:test.skip
if(runtime)globalThis.jigglePhysX=await testRuntime()

test('Reference controls preserve per-side mass, COM and mirrored drive angles',()=>{
 const p=settings(),a=jointSettings(p.BreastControl,.92,1),b=jointSettings(p.BreastControl,.92,-1)
 near(a.com[1],.02);near(a.com[2],.186);near(a.mass,1.7)
 near(a.spring,28.753144,2e-6);near(a.damper,.0958438)
 near(a.max,479.2191,.001);near(a.limitSpring,1.5*a.spring)
 assert.equal(a.linearSpring,550)
 assert.equal(a.target[1],4);assert.equal(b.target[1],-4)
 for(const engine of ['physx','lab']){
   assert.equal(readConfiguration(new URL(configurationLink({...p,engine},'file:///model.html')).hash).engine,engine)
 }
 assert.equal(readConfiguration('#jl=1&engine=bad'),null)
})

test('All 222 nodes use scaled travel and the slot offsets, including both tip spheres',()=>{
 const p=settings()
 for(const set of asset.sets){
   const s=softSettings(set,p.BreastPhysicsMesh,.92,asset.radius)
   near(s.limit,.0140790084*set.limit)
   near(s.mass,.115*set.limit)
   near(s.spring,[40,64,28,36.000008][set.group]*set.localSpring)
   near(s.damper,[.235,.47,.94,.047][set.group])
   if(set.group===3){
     near(s.radius,.007*.92*set.size)
     near(s.second.offset,.037*.92*set.size)
     near(s.linkK,36.000008)
   }else{
     near(s.radius,.016*.92*set.size)
     near(s.offset,.023999999*.92*set.size)
   }
 }
})

test('Back force uses component dead zones, slot vector clamping and time-dependent response',()=>{
 near(deadZone(.002,.003),0);near(deadZone(-.007,.003),-.004)
 const m=settings().BreastPhysicsMesh,prev=new Vector3()
 slotForce(new Vector3(3,4,0),prev,m,.92,1/60)
 near(prev.length(),46);near(prev.x,27.6)
 slotForce(new Vector3(),prev,m,.92,1/180)
 near(prev.length(),23)
})

test('HardCopy writes 486 unique ids and interpolation subtracts both moving endpoints',()=>{
 const map=createVamWriteback(asset,asset.sets,vamNodes.slots)
 assert.equal(map.ids.length,486)
 const p=Float32Array.from({length:666},(_,i)=>i+1)
 const move=map.sample(p,p.map(x=>x*.5),p.map(x=>x*2),p,.5)
 const out=map.scatter(move)
 for(const [n,set] of asset.sets.entries()){
   for(const i of [set.target,...set.influence,...(set.autoInfluenceAnchor?[set.anchor]:[])]){
     near(out[3*i],.75*(n*3+1))
   }
 }
 assert.equal(out.filter(Boolean).length,486*3)
})

test('Partial TriAx weighting does not translate the entire skin with the joint',()=>{
 const b=make(settings())[1],x=asset.original.slice()
 skinPectoral(x,asset.ids,nativeArray('lPectoral'),b.px.pivot,b.px.bind,[0,0,0],[0,0,-3],1)
 for(const i of asset.ids)for(let j=0;j<3;j++)near(x[i*3+j],asset.original[i*3+j],1e-5)
})

run('Wasm scene has 224 D6 joints and 24 distance links. Zero-load pose is stationary',()=>{
 const p=settings()
 p.gravity=0;p.BreastControl.targetRotationX=0;p.BreastControl.targetRotationY=0
 const pair=make(p),b=pair[1]
 try{
   for(let f=0;f<45;f++)stepBreasts(pair,1/60,p,[0,0,0])
   const rig=b.px.rig
   assert.equal(rig.space.joints.length,248)
   assert.equal(rig.space.actors.size,447)
   assert.equal(b.px.links.length,12)
   assert.equal(b.protect,undefined)
   near(b.px.actor.getMass(),1.7)
   near(b.px.joint.getDrive(6).stiffness,28.753144,2e-5)
   for(const a of b.px.angles)near(a,0,.0001)
   near(b.px.force.length(),0)
   assert.ok(Math.max(...b.delta.map(Math.abs))<.005)
   for(const o of b.px.nodes){
     near(o.actor.getMass(),o.config.mass)
     near(o.joint.getDrive(2).stiffness,o.config.spring,.0001)
     assert.equal(o.joint.getMotion(2),1)
     assert.equal(o.joint.getMotion(3),0)
   }
 }finally{releasePerson(pair)}
})

run('Wasm pressure, reset, replay and mesh edits preserve correspondence',()=>{
 const p=settings(),pair=make(p),b=pair[1]
 let peak=0
 try{
  for(let i=0;i<195;i++){
    const input=frontPress(pair,2*Math.PI*(i%192)/192,4.5,2.6)
    stepBreasts(pair,1/60,p,[0,-981,0],input)
    peak=Math.max(peak,b.px.force.length())
    assert.ok(b.x.every(Number.isFinite))
  }
  assert.ok(peak>0)
  const rig=b.px.rig
  for(const [i,s] of b.sets.entries())for(let k=0;k<3;k++)
    near(rig.surface[3*s.target+k],b.x[3*i+k],.00001)
  const packed=storeSurface(pair[0])
  assert.equal(packed.length,4398*3)
  replaySurface(pair[0],packed)
  assert.deepEqual(presentationSurface(pair),rig.surface)
  pair[0].px.replay=null
  p.BreastPhysicsMesh={...p.BreastPhysicsMesh,on:false}
  stepBreasts(pair,1/60,p,[0,-981,0])
  assert.ok(b.delta.every(x=>!x))
  assert.equal(rig.space.scene,null)
  p.BreastControl={...p.BreastControl,mass:.86}
  stepBreasts(pair,1/60,p,[0,-981,0])
  near(b.px.actor.getMass(),.86)
 }finally{releasePerson(pair)}
})
run('Web solver measurements remain finite on all four input clips',()=>{
 for(const mode of ['milk','takeoff','supine','sample']){
  const r=runStudy('physx',mode,{},2)
  assert.ok(r.peakForce>0&&r.peakForce<=184)
  assert.ok(r.volumePct.every(Number.isFinite))
  assert.equal(r.guards,0)
 }
})
