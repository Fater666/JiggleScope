import assert from 'node:assert/strict'
import test from 'node:test'
import {createPersonComponents} from '../src/personComponents.js'
import {hsDefaults} from '../src/hsSkin.js'
import {samMapDefaults} from '../src/samShader.js'
import {liftStudy,milkProfile} from '../src/settings.js'
import {personDefaults} from '../src/vamParameters.js'
import {readConfiguration,configurationLink} from '../src/share.js'

test('Freezing a torso belongs to that figure and survives a saved link',()=>{
  const {p,move}=session()
  assert.equal(p.personPhysics,true)
  p.personPhysics=false
  move({figure:'luna'})
  assert.equal(p.personPhysics,true)
  move({figure:'sam'})
  assert.equal(p.personPhysics,false)
  const url=new URL(configurationLink(p,'file:///Sam.html'))
  assert.equal(readConfiguration(url.hash).personPhysics,false)
  assert.equal(readConfiguration('#jl=1&personPhysics=0'),null)
})

function session(){
  const people=createPersonComponents()
  const p=milkProfile({...liftStudy('sam'),...hsDefaults,...samMapDefaults,finish:'samSkin'})
  function move(selection){
    const restored=people.switchTo(p,selection)
    Object.assign(p,selection)
    people.sync(p)
    return restored
  }
  return {p,people,move}
}

test('Native figures keep their own skin, wardrobe, shape and solver inputs',()=>{
  const {p,move}=session()
  const edits={
    finish:'hs',samOil:71,samGloss:.94,samVeins:10,samVeinStyle:9,samNormals:false,samMask:true,samDecal:false,
    hsIntensity:.19,hsRadius:4.4,breastSize:130,sag:4,fullness:89,size:8.4,depth:90,roundness:107,spacing:15,height:8,asym:5,
    samShape:.3,samFat:.1,samImprint:true,cloth:true,garment:'bra',clothSolver:'classic',tint:'#123456',
    support:44,compression:67,taut:71,folds:42,slipRate:31,pull:2.5,fit:1,pasties:'kWhiteFull',patchSize:7,patchTint:'#abcdef',peeled:2
  }
  Object.assign(p,edits)
  p.BreastControl.spring=75
  p.BreastPhysicsMesh.on=false
  p.geometry.useAuxBreastColliders=true
  p.TittyMagic.enabled=true
  const original=structuredClone(p)
  assert.equal(move({figure:'luna'}),true)
  assert.equal(p.finish,'samSkin')
  for(const [k,v] of Object.entries({...hsDefaults,...samMapDefaults}))assert.equal(p[k],v)
  for(const key of ['breastSize','sag','fullness','size','depth','roundness','spacing','height','asym','cloth','garment','support','compression','tint','pasties']){
    assert.equal(p[key],liftStudy('luna')[key],key)
  }
  assert.equal(p.fit,0)
  assert.equal(p.peeled,0)
  for(const [k,v] of Object.entries(personDefaults('luna',true)))assert.deepEqual(p[k],v)
  assert.equal(p.TittyMagic.enabled,false)
  Object.assign(p,{samOil:10,cloth:false,mode:'run',freq:2.25,speed:1.15,amplitude:86,engine:'lab',lightRig:'aofie',keyLight:155})
  p.BreastControl.spring=19
  move({figure:'sam'})
  for(const key of [...Object.keys(edits),'BreastControl','BreastPhysicsMesh','geometry','TittyMagic']){
    assert.deepEqual(p[key],original[key],key)
  }
  assert.equal(p.mode,original.mode)
  assert.equal(p.freq,original.freq)
  assert.equal(p.engine,'lab')
  assert.equal(p.lightRig,'aofie')
  assert.equal(p.keyLight,155)
  move({figure:'luna'})
  assert.equal(p.samOil,10)
  assert.deepEqual([p.mode,p.freq,p.speed,p.amplitude],['run',2.25,1.15,86])
  assert.equal(p.cloth,false)
  assert.equal(p.BreastControl.spring,19)
})

test('The physics lock carries solver settings without replacing the other person’s own settings',()=>{
  const {p,move,people}=session()
  p.BreastControl.mass=.85
  p.TittyMagic.enabled=true
  p.samOil=77
  move({figure:'redux'})
  p.BreastControl.mass=.48
  p.milkLock=true
  move({figure:'sam'})
  assert.equal(p.samOil,77)
  assert.equal(p.BreastControl.mass,.48)
  assert.equal(p.TittyMagic.enabled,false)
  p.samOil=50
  move({figure:'luna'})
  assert.equal(p.BreastControl.mass,.48)
  p.milkLock=false
  people.sync(p)
  move({figure:'sam'})
  assert.equal(p.BreastControl.mass,.85)
  assert.equal(p.TittyMagic.enabled,true)
  assert.equal(p.samOil,50)
  move({figure:'redux'})
  assert.equal(p.BreastControl.mass,.48)
})

test('Grid, full-body, and lab views leave the native component set intact',()=>{
  const {p,move}=session()
  move({figure:'victoria'})
  p.samOil=68
  p.garment='lace'
  for(const [away,back] of [
    [{region:'full'},{region:'breasts'}],
    [{binding:'grid'},{binding:'vam'}],
    [{figure:'lab'},{figure:'victoria'}]
  ]){
    assert.equal(move(away),false)
    Object.assign(p,{finish:'ice',garment:'sport',samOil:0})
    assert.equal(move(back),true)
    assert.equal(p.samOil,68)
    assert.equal(p.finish,'samSkin')
    assert.equal(p.garment,'lace')
  }
})

test('Explicit history and share snapshots take precedence and caches are local to each view',()=>{
  const {p,move,people}=session()
  p.samOil=70
  const undo=structuredClone(p)
  p.samOil=91
  move({figure:'luna'})
  p.samOil=42
  people.remember(p)
  Object.assign(p,undo)
  assert.equal(p.samOil,70)
  move({figure:'luna'})
  assert.equal(p.samOil,42)
  move({figure:'sam'})
  assert.equal(p.samOil,70)
  const other=session()
  other.move({figure:'luna'})
  assert.equal(other.p.samOil,0)
})
