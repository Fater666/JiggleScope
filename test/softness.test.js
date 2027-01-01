import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion} from 'three'
import {Tissue} from '../src/physics.js'
import {TorsoFrame} from '../src/motion.js'
import {sampleTorso} from '../src/torsoClips.js'
import {positionRig} from '../src/hips.js'
import {aofieStart,ranges,sections,presets,presetLabels} from '../src/settings.js'
import {sectionNames} from '../src/labels.js'
import {softnessValues,readSoftness,softnessStep,softnessKeys} from '../src/softness.js'
import {configurationLink,readConfiguration} from '../src/share.js'

test('English parameter labels cover every section, range and preset',()=>{
  for(const [,section] of sections){
    assert.ok(sectionNames[section],section)
    assert.doesNotMatch(sectionNames[section],/\p{Script=Han}/u,section)
  }
  for(const [key,[name]] of Object.entries(ranges)){
    assert.ok(name,key)
    assert.doesNotMatch(name,/\p{Script=Han}/u,key)
  }
  for(const key of Object.keys(presets)){
    assert.ok(presetLabels[key],key)
    assert.doesNotMatch(presetLabels[key],/\p{Script=Han}/u,key)
  }
})

test('the softness control preserves the original settings and round-trips fine controls',()=>{
  for(const key of softnessKeys)assert.equal(softnessValues(50)[key],aofieStart[key])
  assert.deepEqual(softnessValues(75),{elastic:42,ligament:38,viscosity:31,support:35})
  assert.ok(readSoftness({...aofieStart,elastic:57}).custom)
  for(let value=0;value<=100;value+=softnessStep){
    const values=softnessValues(value)
    for(const key of softnessKeys){
      assert.ok(values[key]>=ranges[key][2]&&values[key]<=ranges[key][3])
      if(value){
        // Viscosity spans only 16 integer points over 20 slider steps.
        const difference=softnessValues(value-softnessStep)[key]-values[key]
        assert.ok(difference>=(key==='viscosity'?0:1))
      }
    }
    for(const cloth of [false,true]){
      const p={...aofieStart,...values,cloth}
      const saved=readConfiguration(new URL(configurationLink(p,'file:///local.html')).hash)
      assert.deepEqual(readSoftness(saved),{value,custom:false})
    }
  }
})

test('Aofie horizontal clip responds to softness while mass and camera motion stay fixed',()=>{
  function travel(value){
    const p={...aofieStart,...softnessValues(value)},dt=1/p.hz
    const b=new Tissue(p,1),rig=new Object3D(),pose=new Float64Array(6)
    const turn=new Quaternion(),frame=new TorsoFrame(),ys=[]
    for(let i=0;i<300;i++){
      sampleTorso('sample',i*dt,pose)
      positionRig(rig,null,pose,turn,p)
      const inertia=frame.sample(rig.matrix,dt,p)
      b.step(dt,p,inertia.drive,[],inertia)
      if(i>=240)ys.push(b.x[b.tip+1])
    }
    assert.ok(b.x.every(Number.isFinite))
    return (Math.max(...ys)-Math.min(...ys))*10
  }
  const mm=[0,25,50,75,100].map(travel)
  console.log('Local Y peak-to-peak at 0, 25, 50, 75, 100% in mm',mm.map(x=>x.toFixed(2)))
  assert.ok(mm.every((x,i)=>i===0||mm[i-1]<x))
})
