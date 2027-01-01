import {test} from 'node:test'
import assert from 'node:assert/strict'
import {magicProfile,magicStudy,supineStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {calibrateMagic,magicDefaults,readMagic,magicStorable,magicFromFile} from '../src/tittyMagic.js'
import {readConfiguration,configurationLink} from '../src/share.js'
import {measureStroke} from '../tools/measure-stroke.mjs'

const close=(x,y,tol=.0001)=>assert.ok(Math.abs(x-y)<tol,x+' differs from '+y)
const make=(options={},size=750,hz=120)=>calibrateMagic(nativeTorso('victoria',size),readMagic(options),hz)

test('Naturalis 1.3.9 joint and soft controls have independent calibrated bases',()=>{
  const tm=magicDefaults(),v=make().value
  assert.deepEqual([tm.joint,tm.soft,tm.quick],[70,70,0])
  close(v.mass,1.12845);close(v.up,11.12932);close(v.down,-15.77819)
  close(v.spring,52.11806);close(v.damper,2.26788)
  close(v.distance,.052548);close(v.fatK,79.70958)
  close(make({},100).value.mass,.315)
  close(make({},750,60).value.damper,v.damper*.5)
  close(make({},750,240).value.damper,v.damper)
  const softer=make({soft:95}).value,looser=make({joint:95}).value
  assert.ok(softer.fatK<v.fatK&&softer.fatMass>v.fatMass&&softer.distance>v.distance)
  assert.equal(softer.spring,v.spring)
  assert.ok(looser.spring<v.spring&&looser.up>v.up)
  assert.equal(looser.fatK,v.fatK)
  assert.ok(make({quick:.5}).value.spring>v.spring&&make({quick:-.5}).value.spring<v.spring)
  assert.ok(make({mass:.4}).value.damper>v.damper)
  assert.equal(make({mass:.4}).value.distance,v.distance)
  for(const p of [{joint:-1},{soft:101},{quick:1.1},{gravityBack:2.1}])assert.throws(()=>readMagic(p))
})

test('limits are signed, recalibrated and relative to the unmodified base',()=>{
  const original=make().value
  close(make({base:4,up:6}).value.up,original.up+2)
  close(make({up:40}).value.up,40)
  close(make({down:-40}).value.down,-40)
  close(make({down:40}).value.down,0)
  const data=readMagic({gravityUp:1.2,gravityFront:.1})
  assert.equal(data.gravityFront,1.2)
  const p=magicProfile({...supineStudy,TittyMagic:{up:-30,down:-10}})
  const asset=nativeTorso(p.figure,p.breastSize)
  const b=new VamTissue(p,1,asset)
  b.step(1/120,p,[0,-981,0])
  b.joint.state[1]=.15
  b.step(1/120,p,[0,-981,0])
  assert.ok(b.joint.state[1]<=0)
  b.joint.state[1]=-.12
  b.step(1/120,p,[0,-981,0])
  assert.ok(b.joint.state[1]<-.06)
})

test('the same TittyMagic plugin keys survive scene import and offline links',()=>{
  const opts=readMagic({joint:82,soft:44,quick:-.24,up:7,down:-4,link:false,gravitySide:1.41})
  const rec=magicStorable(opts)
  assert.equal(rec['Breast Softness (Joint Physics)'],'82')
  assert.equal(rec['Breast Softness (Soft Physics)'],'44')
  assert.equal(rec['Up Angle Limit Offset'],'7')
  assert.equal(rec['Down Angle Limit Offset'],'-4')
  const imported=magicFromFile({atoms:[{type:'Person',storables:[rec,{id:'plugin#0_Naturalis.BootyMagic'}]}]})
  assert.deepEqual(imported,opts)
  const p=magicProfile({...magicStudy,TittyMagic:opts,fit:0,peeled:0})
  assert.deepEqual(readConfiguration(new URL(configurationLink(p,'file:///scene.html')).hash),p)
  assert.equal(readConfiguration('#jl=1&tm.soft=101'),null)
  assert.equal(magicFromFile({storables:[{id:'BreastControl',mass:'.4'}]}),null)
  assert.throws(()=>magicFromFile({storables:[rec,rec]}))
})

test('live joint and mesh values follow recalibration and return to the saved Person profile when disabled',()=>{
  const p=magicProfile(magicStudy)
  const ref=nativeTorso(p.figure,p.breastSize)
  const pair=[-1,1].map(s=>new VamTissue(p,s,ref))
  const step=()=>stepBreasts(pair,1/120,p,[0,-981,0])
  step()
  const b=pair[1],j=b.joint
  const first=j.k[1],fat=b.spring[b.tip],original=ref.original.slice()
  p.TittyMagic={...p.TittyMagic,joint:90}
  step()
  assert.ok(j.k[1]<first);close(b.spring[b.tip],fat)
  p.TittyMagic={...p.TittyMagic,soft:95}
  step()
  assert.ok(b.spring[b.tip]<fat)
  p.TittyMagic={...p.TittyMagic,on:false}
  step();assert.equal(j.surfaceTravel,0)
  p.TittyMagic={...p.TittyMagic,enabled:false}
  step()
  assert.equal(j.massKg,p.BreastControl.mass)
  assert.equal(b.meshControls,p.BreastPhysicsMesh)
  assert.deepEqual(ref.original,original)
})

test('Aofie rebounds with a different measured range when softness and upper limit change',()=>{
  const swing=opts=>measureStroke(magicProfile({...magicStudy,TittyMagic:opts}),3)
  const firm=swing({joint:20}),normal=swing({}),open=swing({up:10})
  assert.ok(firm.upper<normal.upper&&open.upper>normal.upper)
  assert.ok(open.high<=make({up:10}).value.up+4)
  const prone=measureStroke(magicProfile({...magicStudy,mode:'supine'}),3)
  close(prone.worldUp,prone.away)
})
