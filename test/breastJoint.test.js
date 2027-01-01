import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion} from 'three'
import {jumpStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {TorsoPlayer,torsoClips} from '../src/torsoClips.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'

const asset=nativeTorso('victoria',750)
function cycle(person,override){
  const p={...jumpStudy,...override}
  const frame=new TorsoFrame(),player=new TorsoPlayer(),pose=new Float64Array(6)
  const root=new Object3D(),turn=new Quaternion(),manual=pose.slice()
  const dt=1/p.hz,n=Math.round(torsoClips[p.mode].duration/dt)
  const body=new VamTissue(p,1,person)
  player.start(p,manual,pose,false)
  const orient=()=>{
    positionRig(root,null,pose,turn,p)
    return frame.sample(root.matrix,dt,p)
  }
  for(let i=-2;i<=0;i++){player.read(p.mode,i*dt,pose);orient()}
  const g=new TorsoFrame().sample(root.matrix,dt,p).drive
  for(let i=0;i<Math.ceil(.8*p.hz);i++)body.step(dt,p,g)
  const y=[],z=[]
  for(let i=0;i<4*n;i++){
    player.advance(p,manual,dt,pose)
    const inertia=orient()
    body.step(dt,p,inertia.drive,[],inertia)
    if(i>=3*n){y.push(body.x[body.tip+1]);z.push(body.x[body.tip+2])}
  }
  const span=a=>Math.max(...a)-Math.min(...a)
  return {body,y:span(y),z:span(z)}
}
test('same fitted dress, original correspondence and input motion, independent joint travel',()=>{
  for(const mode of ['takeoff','sample']){
    const a=cycle(asset,{mode}),b=cycle(asset,{mode,jointMode:'classic'})
    assert.equal(b.body.joint,null)
    assert.deepEqual(a.body.rest,b.body.rest)
    assert.deepEqual(a.body.anchorRest,b.body.anchorRest)
    assert.deepEqual(a.body.mass,b.body.mass)
    assert.ok(Math.abs(a.body.joint.massKg-1.128447)<.0001)
    assert.ok(a.y>b.y*1.25)
    if(mode==='takeoff')assert.ok(Math.abs(b.y-6.859)<.02&&a.y>10&&a.y<15)
    else assert.ok(a.z>b.z*1.1)
  }
})
test('joint limits, rebound, independent skin and joint settings, variable rates',()=>{
  const normal=cycle(asset,{})
  const short=cycle(asset,{excursion:50})
  assert.ok(short.y<normal.y*.8)
  const stiff=cycle(asset,{jointSoftness:15,quickness:60,rotationDamping:140})
  assert.ok(stiff.y<normal.y)
  const tight=cycle(asset,{skinSoftness:0})
  assert.ok(tight.body.joint.surfaceK>normal.body.joint.surfaceK)
  assert.ok(Math.abs(tight.body.joint.massKg-normal.body.joint.massKg)<1e-6)
  for(const hz of [90,240]){
    const {body}=cycle(asset,{hz,jointSoftness:100,quickness:-60,skinSoftness:100,excursion:135,rotationDamping:40,depthDamping:40})
    assert.ok(body.x.every(Number.isFinite))
    assert.ok(body.joint.state.every((v,i)=>Math.abs(v)<=body.joint.travel[i]+1e-6))
    body.resetSlide()
    assert.ok([...body.slide,...body.joint.state,...body.joint.feedback,...body.joint.velocity].every(v=>v===0))
  }
})
test('angular skin motion can be reconstructed from recorded nodes and tip displacement',()=>{
  const pair=[-1,1].map(s=>new VamTissue(jumpStudy,s,asset))
  const model=createSculpture(pair,prepareVamSurface(asset,pair,jumpStudy))
  for(const b of pair)for(let j=0;j<50;j++)b.step(1/120,jumpStudy,[0,0,981])
  const b=pair[1],ball=Array.from(b.x.slice(b.tip,b.tip+3))
  ball[2]+=1.375
  for(let j=0;j<16;j++)b.step(1/120,jumpStudy,[0,0,981],[{ball}])
  assert.ok(b.joint.pressure>0&&b.joint.strain.some(a=>a>1.01))
  model.update(false)
  const pos=model.geo.attributes.position.array,expected=pos.slice()
  for(const body of pair){
    const x=Float32Array.from(body.x),slide=body.slide.slice()
    body.resetSlide()
    body.x.set(x);body.slide.set(slide)
  }
  model.update(true)
  let max=0
  for(let i=0;i<expected.length;i++)max=Math.max(max,Math.abs(pos[i]-expected[i]))
  assert.ok(max<.0001,'replay drift '+max)
  model.geo.dispose()
})
