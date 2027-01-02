import assert from 'node:assert/strict'
import test from 'node:test'
import {physxStart} from '../src/hsPanel.js'
import {samMapDefaults,configurationLink,readConfiguration} from '../src/share.js'
import {milkProfile,milkStudy} from '../src/settings.js'
import {exportPhysics,personDefaults} from '../src/vamParameters.js'

test('The main workbench starts with Aofie physics while Luna and classic keep their own defaults',t=>{
  t.after(()=>{delete globalThis.document;delete globalThis.location;delete globalThis.jiggleMaps})
  const flags=new Set(['data-milk'])
  globalThis.document={documentElement:{hasAttribute:key=>flags.has(key)}}
  globalThis.location={search:''}
  globalThis.jiggleMaps={pasties:{}}
  const main=physxStart()
  assert.equal(main.figure,'aofie')
  assert.equal(main.mode,'walk')
  assert.equal(main.garment,'stocking')
  assert.equal(main.cloth,true)
  assert.equal(main.pasties,'kBlackHeart')
  assert.equal(main.patchTint,'#202020')
  assert.equal(main.milkLock,false)
  assert.equal(main.engine,'lab')
  assert.deepEqual(main.BreastControl,personDefaults('aofie').BreastControl)
  assert.deepEqual(main.BreastPhysicsMesh,personDefaults('aofie').BreastPhysicsMesh)
  flags.add('data-luna')
  assert.equal(physxStart().figure,'luna')
  flags.delete('data-luna')
  globalThis.location.search='?classic'
  assert.equal(physxStart().figure,'sam')
})

test('Only the edition carrying the map pack starts with Sam textures',t=>{
  t.after(()=>{delete globalThis.jiggleMaps;delete globalThis.jigglePhysX})
  globalThis.jigglePhysX={}
  assert.equal(physxStart().finish,'ice')
  globalThis.jiggleMaps={}
  const profile=physxStart()
  assert.equal(profile.finish,'samSkin')
  assert.equal(profile.mode,'frontPress')
  assert.equal(profile.censor,true)
  const hash=p=>new URL(configurationLink(p,'file:///Sam.html')).hash
  const initial=readConfiguration(hash(profile))
  assert.equal(initial.finish,'samSkin')
  assert.deepEqual(samMapDefaults,{samGloss:.5494199,samOil:0,samVeins:30,samVeinStyle:8,samDecal:true,samNormals:true,samMask:false})
  for(const [key,value] of Object.entries(samMapDefaults))assert.equal(initial[key],value)
  assert.equal(readConfiguration('#jl=1').finish,'ice')
  globalThis.jiggleMaps.oil={}
  const settings={samGloss:.1234567,samOil:75,samVeins:37,samVeinStyle:12,samDecal:false,samNormals:false,samMask:true,hsIntensity:.32,hsRadius:4.1}
  const saved=hash(milkProfile({...profile,...settings,engine:'physx'}))
  const loaded=readConfiguration(saved)
  for(const [key,value] of Object.entries(settings))assert.equal(loaded[key],value)
  assert.deepEqual(exportPhysics(loaded),exportPhysics(milkStudy))
  for(const samVeins of [0,25,50,75,100])assert.equal(readConfiguration(hash({...profile,samVeins})).samVeins,samVeins)
  for(const bad of ['samGloss=-1','samGloss=1.001','samGloss=0.00000001','samGloss=','samGloss=NaN',
    'samVeinStyle=0','samVeinStyle=13','samVeinStyle=1.5','samVeinStyle=foo',
    'samVeins=-1','samVeins=101','samVeins=25.5','samVeins=','samVeins=true','samVeins=0&samVeins=75',
    'samDecal=0','samMask=on','samNormals=','samNormals=false&samNormals=true','finish=samSkin&censor=false']){
    assert.equal(readConfiguration('#jl=1&'+bad),null)
  }
  delete globalThis.jiggleMaps
  assert.equal(readConfiguration(saved).finish,'hs')
  assert.equal(readConfiguration(saved).samGloss,undefined)
  assert.equal(readConfiguration(saved).samOil,undefined)
  assert.equal(readConfiguration(saved).samVeins,undefined)
  assert.equal(readConfiguration(saved).samVeinStyle,undefined)
  delete globalThis.jigglePhysX
  assert.equal(readConfiguration(saved).finish,'ice')
})

test('Geoshell strength is opt-in and shares only whole percentages',t=>{
  t.after(()=>{delete globalThis.jiggleMaps})
  globalThis.jiggleMaps={oil:{}}
  const legacy='#jl=1&finish=samSkin&samVeins=40'
  const original=readConfiguration(legacy)
  assert.equal(original.samOil,0)
  for(const samOil of [0,1,50,75,100]){
    const url=new URL(configurationLink({...original,samOil},'file:///Sam.html'))
    assert.equal(url.hash.includes('samOil='),samOil!==0)
    const restored=readConfiguration(url.hash)
    assert.equal(restored.samOil,samOil)
    assert.equal(restored.samGloss,original.samGloss)
    assert.equal(restored.samVeins,40)
  }
  for(const bad of ['-1','101','5.5','','NaN','true','0&samOil=50']){
    assert.equal(readConfiguration(legacy+'&samOil='+bad),null)
  }
})
