import test from 'node:test'
import assert from 'node:assert/strict'
import {configurationLink,readConfiguration} from '../src/share.js'
import {initial,presets,ranges,milkStudy} from '../src/settings.js'

const base='https://example.org/lab/?source=test#old'
test('preset links share settings without local state, previous query or permission flags',()=>{
  const config={...initial,mode:'gyro',tiltGain:140,shakeGain:35,cloth:true,garment:'bra',fit:5,
    pasties:'flower',peeled:2,tint:'#ad31eb',gravity:4.3}
  const url=new URL(configurationLink({...config,censor:false,permission:true,recording:'private'},base))
  assert.equal(url.pathname,'/lab/')
  assert.equal(url.search,'')
  assert.doesNotMatch(url.hash,/censor|permission|private|recording|old/)
  assert.deepEqual(readConfiguration(url.hash),config)
})
test('all built-in presets and slider endpoints round-trip',()=>{
  const bounds=[2,3].map(i=>Object.fromEntries(Object.entries(ranges).map(([k,r])=>[k,r[i]])))
  for(const values of [...Object.values(presets),...bounds]){
    const p={...initial,fit:0,peeled:0,...values}
    assert.deepEqual(readConfiguration(new URL(configurationLink(p,base)).hash),p)
  }
})
test('cloth solver links preserve the wardrobe and reject runtime status names',()=>{
  assert.equal(milkStudy.cloth,false)
  assert.equal(milkStudy.clothSolver,'nedo')
  assert.equal(readConfiguration('#jl=1&cloth=true').clothSolver,'nedo')
  for(const clothSolver of ['classic','nedo']){
    for(const p of [milkStudy,{...milkStudy,cloth:true,garment:'satin'},{...initial,region:'butt',bottom:'skirt'}]){
      const hash=new URL(configurationLink({...p,clothSolver},base)).hash
      const restored=readConfiguration(hash)
      assert.equal(restored.clothSolver,clothSolver)
      assert.equal(restored.cloth,p.cloth)
      assert.equal(restored.garment,p.garment)
      assert.equal(restored.bottom,p.bottom)
    }
  }
  for(const invalid of ['loading','fallback','interaction','constructor','']){
    assert.equal(readConfiguration('#jl=1&clothSolver='+invalid),null)
  }
})
test('invalid or incompatible links cannot change the simulator',()=>{
  assert.equal(readConfiguration('#section'),undefined)
  for(const field of ['heelHeight=15.5','heelHeight=0.25','grid=9','grid=NaN','hz=900','mode=unknown','mode=toString','fit=7',
    'peeled=2','censor=false','constructor=x','__proto__=x','tint=bad','freq=1&freq=2']){
    assert.equal(readConfiguration('#jl=1&'+field),null,field)
  }
  assert.equal(readConfiguration('#jl=2'),null)
})

test('legacy links keep flat walking while new heels links name the gait',()=>{
  assert.equal(readConfiguration('#jl=1&region=butt').mode,'walk')
  const url=new URL(configurationLink(initial,base))
  assert.match(url.hash,/mode=heels/)
  assert.equal(readConfiguration(url.hash).mode,'heels')
})
