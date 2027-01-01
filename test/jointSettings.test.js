import assert from 'node:assert/strict'
import {test} from 'node:test'
import {galleryStart,initial,jointModes,jointRanges,usesVam} from '../src/settings.js'
import {readConfiguration,configurationLink} from '../src/share.js'
import {readSoftness} from '../src/softness.js'

test('new joint controls leave the starting figure, clip and main softness intact',()=>{
  assert.equal(galleryStart.jointMode,'joint')
  assert.equal(galleryStart.figure,'victoria')
  assert.equal(galleryStart.mode,'sample')
  assert.ok(usesVam(galleryStart))
  assert.equal(readSoftness(galleryStart).value,50)
  assert.deepEqual(Object.keys(jointRanges).map(key=>initial[key]),[70,70,0,100,100,100])
  assert.equal(readConfiguration('#jl=1&binding=vam&figure=victoria').jointMode,'joint')
})

test('joint settings preserve both schemes and slider values in v1 links',()=>{
  for(const jointMode of Object.keys(jointModes)){
    const p={...galleryStart,jointMode,fit:0,peeled:0,jointSoftness:11,skinSoftness:33,quickness:-17,
      excursion:101,rotationDamping:67,depthDamping:121}
    const hash=new URL(configurationLink(p,'file:///lab.html')).hash
    assert.deepEqual(readConfiguration(hash),p)
    assert.equal(readSoftness(p).value,50)
  }
  for(const field of ['jointMode=old','jointMode=constructor','skinSoftness=-1','jointSoftness=10001','skinSoftness=10001',
    'quickness=-301','quickness=301','excursion=-1','excursion=1001','rotationDamping=-1','depthDamping=5001',
    'rotationSpring=-1','surfaceSpring=10001','surfaceMass=0','jointMassOverride=20.01','softnessExtra=9801','softnessExtra=3']){
    assert.equal(readConfiguration('#jl=1&'+field),null,field)
  }
})
