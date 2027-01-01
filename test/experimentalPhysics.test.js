import test from 'node:test'
import assert from 'node:assert/strict'
import {galleryStart,entryMax,ranges,experimentRanges} from '../src/settings.js'
import {setSoftness,readSoftness} from '../src/softness.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {Tissue} from '../src/physics.js'

const base={...galleryStart,breastSize:750}
const asset=nativeTorso(base.figure,base.breastSize)
const g=[0,0,981]
function step(changes){
  const p={...base,...changes}
  const b=new VamTissue(p,1,asset)
  b.step(1/120,p,g)
  return b.joint
}

test('numeric limits, stored master excess, and default recovery survive links',()=>{
  const p={...base,fit:0,peeled:0}
  for(const key of Object.keys(entryMax))if(key!=='softness')p[key]=entryMax[key]
  for(const key of Object.keys(experimentRanges))assert.ok(Object.hasOwn(p,key))
  for(const value of [205,500,1000,1500,9995,10000,200,50]){
    setSoftness(p,value)
    const url=configurationLink(p,'file:///test.html')
    const restored=readConfiguration(new URL(url).hash)
    assert.deepEqual(restored,p)
    assert.deepEqual(readSoftness(restored),{value,custom:false})
  }
  assert.equal(p.softnessExtra,0)
  for(const key of Object.keys(entryMax))if(key!=='softness'){
    assert.equal(readConfiguration('#jl=1&'+key+'='+(entryMax[key]+ranges[key][4])),null)
  }
})
test('expanded controls drive independent solver coefficients beyond the previous ceiling',()=>{
  const d=step({}),r=step({rotationSpring:460}),z=step({depthSpring:1400})
  assert.equal(r.k[2],d.k[2]);assert.ok(Math.abs(r.k[1]/d.k[1]-4.6)<1e-7)
  assert.equal(z.k[1],d.k[1]);assert.ok(Math.abs(z.k[2]/d.k[2]-14)<1e-7)
  const t=step({surfaceMass:700,surfaceTravel:450,surfaceSpring:300,surfaceDamping:1100,jointMassOverride:12})
  assert.equal(t.surfaceMass,7);assert.equal(t.surfaceTravel,4.5)
  assert.equal(t.massKg,12)
  assert.ok(Math.abs(t.surfaceK/d.surfaceK-3)<1e-7&&Math.abs(t.surfaceD/d.surfaceD-11)<1e-7)
  assert.ok(step({jointSoftness:2500}).k[1]<step({jointSoftness:1000}).k[1])
  assert.ok(step({skinSoftness:8000}).surfaceK<step({skinSoftness:1000}).surfaceK)
  assert.ok(step({mass:1.81}).massKg-step({mass:1.8}).massKg<.05)
})
test('zero stroke and free springs are finite under forward gravity and weightlessness',()=>{
  const p={...base,rotationSpring:0,depthSpring:0,surfaceSpring:0,surfaceDamping:0,rotationDamping:0,depthDamping:0,
    excursion:0,surfaceTravel:0,jointMassOverride:.01,surfaceMass:1,quickness:-300}
  setSoftness(p,10000)
  for(const gravity of [0,981,10000]){
    const b=new VamTissue(p,1,asset)
    for(let j=0;j<60;j++)b.step(1/90,p,[0,0,gravity])
    assert.ok(b.x.every(Number.isFinite));assert.ok(b.slide.every(v=>v===0))
    assert.ok(b.delta.every(v=>Math.abs(v)<1e-7))
  }
})
test('generic grid remains finite with minimum mass and high clothing stiffness',()=>{
  const p={...base,figure:'lab',binding:'grid',breastSize:100,mass:.01,density:50,elastic:500,rigidity:500,ligament:500,
    support:200,compression:200,cloth:true,garment:'sport',hz:90}
  const b=new Tissue(p,1)
  for(let i=0;i<360;i++)b.step(1/90,p,[0,-981,0])
  assert.ok(b.x.every(v=>Number.isFinite(v)&&Math.abs(v)<100))
})
