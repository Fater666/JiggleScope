import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion,Vector3} from 'three'
import {torsoModes,localStart} from '../src/settings.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {TorsoFrame} from '../src/motion.js'
import {Tissue} from '../src/physics.js'
import {positionRig} from '../src/hips.js'
import {torsoClips,sampleTorso,TorsoPlayer} from '../src/torsoClips.js'

const tracks={sample:[60,120,2,11.05124],takeoff:[246,120,1,36.08831],
  groove:[360,120,0,11.35236],v101:[120,60,1,6.8674],v121:[55,30,2,6.14593],bounce:[54,30,1,4.46295]}
const near=(v,t,tolerance=1e-8)=>assert.ok(Math.abs(v-t)<tolerance,v+' expected '+t)
const span=values=>Math.max(...values)-Math.min(...values)
const zeros=()=>new Float64Array(6)
const turn=new Quaternion()
test('six periodic rigid tracks preserve source frames, timing and translation ranges',()=>{
  assert.deepEqual(Object.keys(torsoModes),Object.keys(tracks))
  for(const [mode,[count,rate,axis,range]] of Object.entries(tracks)){
    const clip=torsoClips[mode]
    assert.equal(clip.data.length,7*count)
    assert.equal(clip.rate,rate)
    assert.equal(clip.duration,count/rate)
    const points=[]
    for(let i=0;i<count;i++){
      const pose=sampleTorso(mode,i/rate,zeros())
      points.push(pose[axis])
      assert.ok(pose.every(Number.isFinite))
      for(let k=0;k<3;k++)near(pose[k],clip.data[7*i+k])
      const next=sampleTorso(mode,i/rate+clip.duration,zeros())
      pose.forEach((v,k)=>near(next[k],v))
    }
    near(span(points),range,1e-5)
  }
})
test('horizontal poses align the anterior normal with gravity throughout the loop',()=>{
  const root=new Object3D()
  for(const mode of ['sample','v121'])for(let i=0;i<240;i++){
    const pose=sampleTorso(mode,i/120,zeros())
    positionRig(root,null,pose,turn,localStart)
    const normal=new Vector3(0,0,1).applyQuaternion(root.quaternion)
    near(normal.distanceTo(new Vector3(0,-1,0)),0,1e-7)
    const {drive}=new TorsoFrame().sample(root.matrix,1/120,localStart)
    ;[0,0,981].forEach((v,k)=>near(drive[k],v,1e-4))
  }
})
test('the rig follows the source clock at every solver rate and scales only translations',()=>{
  const player=new TorsoPlayer(),manual=zeros(),pose=zeros()
  for(const mode of Object.keys(tracks))for(const hz of [90,120,150,180,210,240]){
    const p={...localStart,mode,speed:1.25,amplitude:70,hz}
    player.start(p,manual,pose,false)
    for(let i=1;i<=Math.ceil(torsoClips[mode].duration*hz*2);i++){
      player.advance(p,manual,1/hz,pose)
      const expected=sampleTorso(mode,i*p.speed/hz,zeros())
      pose.forEach((v,k)=>near(v,expected[k]*(k<3?.7:1),1e-6))
    }
  }
})
test('real torso inertia drives JiggleLab tissue with support after all six transitions',()=>{
  for(const [hz,speed,amplitude] of [[120,1,100],[90,2,200]]){
    const p={...localStart,hz,speed,amplitude},dt=1/hz
    const frame=new TorsoFrame(),root=new Object3D(),body=new Tissue(p,-1)
    const player=new TorsoPlayer(),pose=zeros(),manual=zeros()
    for(const mode of Object.keys(tracks)){
      p.mode=mode
      player.start(p,manual,pose,true)
      const ys=[]
      const n=Math.ceil(torsoClips[mode].duration*hz/speed)
      for(let i=-hz;i<n*3;i++){
        player.advance(p,manual,dt,pose)
        positionRig(root,null,pose,turn,p)
        const inertia=frame.sample(root.matrix,dt,p)
        body.step(dt,p,inertia.drive,[],inertia)
        assert.ok(body.x.every(Number.isFinite)&&body.vel.every(Number.isFinite))
        if(i>=n*2)ys.push(body.x[body.tip+1])
      }
      assert.ok(span(ys)>.01,mode+' has dynamic response')
      if(mode==='sample'&&hz===120)near(span(ys)*10,39.645,.3)
    }
  }
})
test('portable presets round-trip. Torso tracks cannot drive missing lower joints',()=>{
  for(const mode of Object.keys(tracks)){
    const p={...localStart,mode,fit:0,peeled:0}
    assert.deepEqual(readConfiguration(new URL(configurationLink(p,'file:///lab.html')).hash),p)
    assert.equal(readConfiguration('#jl=1&mode='+mode).cloth,true)
    assert.equal(readConfiguration('#jl=1&region=full&mode='+mode),null)
  }
})
