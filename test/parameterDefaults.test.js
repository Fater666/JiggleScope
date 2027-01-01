import test from 'node:test'
import assert from 'node:assert/strict'
import {parameterDefault} from '../src/parameterDefaults.js'
import {ranges,initial,galleryStart,softStudy} from '../src/settings.js'
import {softnessStep,softnessMax,softnessLimit,softnessKeys,softnessMultiplier,softnessValues,readSoftness,setSoftness} from '../src/softness.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {outfits} from '../src/wardrobe.js'

test('the full softness scale survives clothing, fine settings, and configuration links',()=>{
  assert.equal(softnessMax,1000)
  assert.equal(softnessLimit,10000)
  for(let v=0;v<=softnessLimit;v+=softnessStep){
    const options=softnessValues(v)
    for(const k of softnessKeys){
      const [,,low,high]=ranges[k]
      assert.ok(options[k]>=low&&options[k]<=high)
      if(v>0)assert.ok(options[k]<=softnessValues(v-softnessStep)[k])
    }
    for(const cloth of [false,true]){
      const settings={...galleryStart,cloth,...options,jointSoftness:v,skinSoftness:v}
      const hash=new URL(configurationLink(settings,'file:///studio.html')).hash
      const restored=readConfiguration(hash)
      assert.deepEqual(readSoftness(restored),{value:v,custom:false})
      assert.equal(restored.jointSoftness,v);assert.equal(restored.skinSoftness,v)
    }
  }
  assert.deepEqual(softnessValues(100),{elastic:24,ligament:24,viscosity:27,support:15})
  assert.deepEqual(softnessValues(200),{elastic:4,ligament:4,viscosity:12,support:0})
  assert.equal(readSoftness(softStudy).value,175)
})
test('extended spring and damping multipliers remain positive, continuous and decreasing',()=>{
  for(const [intercept,slope] of [[1.91,1.3],[1.79,1.13],[1.55,.79]]){
    let previous=Infinity
    for(let v=0;v<=softnessLimit;v++){
      const k=softnessMultiplier(v,intercept,slope)
      assert.ok(k>0&&k<previous)
      if(v<=100)assert.equal(k,intercept-slope*(v*.01))
      previous=k
    }
    const f=v=>softnessMultiplier(v,intercept,slope)
    assert.ok(Math.abs(f(99.999)+f(100.001)-2*f(100))<1e-8)
  }
})
test('a new master value clears any previous excess without resetting the rest of the model',()=>{
  const p={...softStudy}
  setSoftness(p,6500)
  assert.equal(readSoftness(p).value,6500)
  p.viscosity=43
  assert.ok(readSoftness(p).custom)
  setSoftness(p,50)
  assert.equal(p.softnessExtra,0)
  assert.deepEqual(readSoftness(p),{value:50,custom:false})
  assert.equal(p.breastSize,750)
  assert.equal(p.jointSoftness,100)
})
test('each slider resolves its neutral gallery, original rig, or garment default',()=>{
  for(const key of Object.keys(ranges)){
    assert.equal(parameterDefault(initial,key),initial[key])
    assert.equal(parameterDefault(galleryStart,key),galleryStart[key])
  }
  for(const [garment,item] of Object.entries(outfits)){
    const p={...softStudy,garment}
    assert.equal(parameterDefault(p,'support'),item.support)
    assert.equal(parameterDefault(p,'compression'),item.compression)
    assert.equal(parameterDefault(p,'tint'),item.color)
    assert.equal(parameterDefault({...p,clothSolver:'classic'},'clothSolver'),'nedo')
    assert.equal(parameterDefault(p,'breastSize'),100)
    assert.equal(parameterDefault(p,'jointSoftness'),70)
    assert.equal(parameterDefault(p,'skinSoftness'),70)
    assert.equal(parameterDefault(p,'softness'),50)
  }
})
