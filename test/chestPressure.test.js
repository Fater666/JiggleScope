import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {supineStudy} from '../src/settings.js'
import {TorsoFrame} from '../src/motion.js'
import {createSculpture} from '../src/sculpt.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {measures} from '../tools/pressure-metrics.mjs'
import {wear} from '../src/wardrobe.js'

const dt=1/120
function fixture(figure='victoria'){
  const ref=nativeTorso(figure,750)
  const settings={...supineStudy,figure}
  const pair=[-1,1].map(side=>new VamTissue(settings,side,ref))
  const model=createSculpture(pair,prepareVamSurface(ref,pair,settings))
  const {original,position}=model.geo.attributes
  const measure=measures(ref,original.array)
  function settle(angle,changes={},garment=''){
    const p={...settings}
    wear(p,garment)
    Object.assign(p,changes)
    for(const b of pair)b.resetSlide()
    const rot=new TorsoFrame().sample(new Matrix4().makeRotationX(angle*Math.PI/180),dt,p)
    for(let i=0;i<340;i++)stepBreasts(pair,dt,p,rot.drive,[],rot)
    model.update(false)
    return {...measure(position.array),amount:pair[1].flatten}
  }
  return {pair,settle,ref,model,position}
}

test('supine pressure lowers the whole crown and spreads both patches while retaining geometric volume',()=>{
  for(const figure of ['victoria','aofie']){
    const {settle,model,ref}=fixture(figure)
    const original=ref.rest.slice(),standing=settle(0),prior=settle(-90,{gravitySpread:0})
    const loaded=settle(-90)
    assert.ok(loaded.tipHeight<prior.tipHeight-1)
    assert.ok(loaded.peakHeight<prior.peakHeight-1)
    assert.ok(loaded.crownWidth>prior.crownWidth+1)
    assert.ok(loaded.tipSeparation>prior.tipSeparation+2)
    assert.ok(loaded.nearWallPct>prior.nearWallPct)
    assert.ok(Math.abs(loaded.volumeMl/standing.volumeMl-1)<.04)
    assert.equal(loaded.turned,0)
    assert.deepEqual(ref.rest,original)
    model.geo.dispose()
  }
})

test('pressure follows chest-local gravity and compression, including zero g, support and the legacy setting',()=>{
  const {settle,model}=fixture()
  assert.equal(settle(0,{az:9.81}).amount,0)
  assert.equal(settle(90).amount,0)
  assert.equal(settle(-90,{gravity:0}).amount,0)
  assert.deepEqual(settle(-90,{previousGravity:true}),settle(-90,{gravitySpread:0}))
  const full=settle(-90)
  assert.ok(settle(-40).amount<full.amount)
  assert.ok(settle(-90,{gravity:4.9}).amount<full.amount)
  assert.ok(settle(-90,{},'sport').amount<full.amount)
  assert.ok(settle(-90,{gravitySpread:180}).amount>full.amount)
  assert.ok(settle(-90,{excursion:0,surfaceTravel:0}).amount<.00001)
  model.geo.dispose()
})

test('anchors track the moving pressure field and snapshots reconstruct the same interpolated skin',()=>{
  const {pair,model,settle,position}=fixture()
  settle(-90)
  const ref=position.array.slice()
  const frames=pair.map(b=>({x:Float32Array.from(b.x),slide:b.slide.slice(),flatten:b.flatten}))
  for(const b of pair){
    b.x.set(b.aim)
    assert.ok(b.flatten>.4)
  }
  model.update(true)
  for(const b of pair)for(const [n,s] of b.sets.entries())for(let k=0;k<3;k++){
    assert.ok(Math.abs(position.array[3*s.anchor+k]-b.anchorPose[n*3+k])<1e-5)
  }
  for(const [n,b] of pair.entries()){
    b.resetSlide()
    b.x.set(frames[n].x)
    b.slide.set(frames[n].slide)
    b.flatten=frames[n].flatten
  }
  model.update(true)
  let error=0
  for(let k=0;k<ref.length;k++)error=Math.max(error,Math.abs(position.array[k]-ref[k]))
  assert.ok(error<1e-5,'replay error '+error)
  model.geo.dispose()
})

test('supine pressure range survives offline links',()=>{
  for(const gravitySpread of [0,55,100,300]){
    const p={...supineStudy,gravitySpread,fit:0,peeled:0}
    assert.deepEqual(readConfiguration(new URL(configurationLink(p,'file:///lab.html')).hash),p)
  }
  assert.equal(readConfiguration('#jl=1&gravitySpread=-5'),null)
})
