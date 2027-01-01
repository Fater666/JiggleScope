import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {figureKeys} from '../src/figureLibrary.js'
import {galleryStart} from '../src/settings.js'
import {outfits,wear,outfit} from '../src/wardrobe.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {nativeView} from '../src/nativeView.js'
import {nativeClothSurface} from '../src/nativeCloth.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {layers} from '../src/layers.js'

function setup(figure){
  const p={...galleryStart,figure,breastSize:750}
  const ref=nativeTorso(figure,p.breastSize),view=nativeView(ref)
  const pair=[-1,1].map(side=>new VamTissue(p,side,ref))
  const mesh=createSculpture(pair,prepareVamSurface(ref,pair,p))
  const {original,position}=mesh.geo.attributes
  const cloth=nativeClothSurface(ref,{attributes:{...view.geometry.attributes,original}})
  function advance(){
    for(const b of pair)b.step(1/120,p,[0,0,981])
    mesh.update(false)
    view.positions.set(position.array)
    view.sync(false)
    cloth.follow()
  }
  return {p,ref,pair,view,cloth,advance,dispose(){view.dispose();mesh.geo.dispose()}}
}

test('fabric samples follow only the native upper-body faces, even at the size limit',()=>{
  for(const key of figureKeys){
    const {ref,view,cloth,advance,dispose}=setup(key)
    advance()
    const {original,position,normal}=cloth.attributes
    assert.equal(position.count,original.count)
    assert.equal(position.count,normal.count)
    assert.equal(cloth.index.count,4*ref.indices.length)
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    assert.ok(cloth.index.array.every(i=>i<position.count))
    for(const s of ref.sets)for(const k of [s.target,s.anchor,...s.influence]){
      const i=ref.ids.indexOf(k)
      assert.ok(i>=0)
      for(let j=0;j<3;j++)assert.equal(position.array[3*i+j],view.positions[3*k+j])
    }
    dispose()
  }
})

test('a garment change cannot rewrite the Victoria control surface or the display mesh',()=>{
  const {p,pair,ref,view,cloth,advance,dispose}=setup('victoria')
  const group=new Group()
  const apex=pair.map(b=>new Vector3().fromArray(b.rest,b.tip))
  const upper=layers(group,{apex:{value:apex},heat:{value:0},hem:{value:-5.2},tint:{value:new Vector3()}})
  const raw=ref.original.slice(),rest=pair.map(b=>b.rest.slice()),anchors=pair.map(b=>b.anchorRest.slice())
  let t=0
  for(const key of ['fitted',...Object.keys(outfits),'']){
    wear(p,key)
    for(let j=0;j<3;j++){
      advance()
      const before=view.positions.slice()
      upper.update(cloth,outfit(p),p,[0,0],t+=1/120,[0,0,981])
      assert.deepEqual(view.positions,before)
      assert.equal(group.children[1].visible,!!key)
      if(key){
        const {position,normal}=group.children[1].geometry.attributes
        assert.ok(position.count>100&&position.array.every(Number.isFinite),key)
        assert.ok(normal.array.every(Number.isFinite),key)
      }
    }
    assert.deepEqual(ref.original,raw)
    for(const [k,b] of pair.entries()){
      assert.deepEqual(b.rest,rest[k])
      assert.deepEqual(b.anchorRest,anchors[k])
      assert.equal(b.native,ref)
    }
  }
  upper.reset()
  dispose()
})
