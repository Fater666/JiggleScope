import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {vamNodes} from '../src/vamNodesData.js'
import {createVamOverlay,vamGroupColors} from '../src/vamOverlay.js'

const {sets}=vamNodes
function fixture(){
  const root=new T.Group(),overlay=createVamOverlay(root)
  const bodies=[-1,1].map(side=>({sets:sets.filter(s=>s.side===side),x:new Float32Array(333)}))
  const geo=new T.BufferGeometry()
  const p=Float32Array.from({length:3*60724},(_,i)=>i*.01)
  geo.setAttribute('position',new T.BufferAttribute(p,3))
  const layer=key=>overlay.group.getObjectByName('VaM '+key)
  return {root,overlay,bodies,geo,p,layer}
}
function xyz(layer,index){
  return new T.Vector3().fromBufferAttribute(layer.geometry.attributes.position,index).toArray()
}

test('VaM overlay reads original welded vertices and resolves all links against global sets',()=>{
  const {root,overlay,bodies,geo,p,layer}=fixture()
  assert.equal(overlay.group.visible,false)
  overlay.update(bodies,geo,true)
  assert.equal(overlay.group.visible,true)
  assert.deepEqual(overlay.group.children.filter(o=>o.visible).map(o=>o.name),['VaM links','VaM targets'])
  const dots=layer('targets'),lines=layer('links')
  assert.equal(dots.geometry.attributes.position.count,222)
  assert.equal(lines.geometry.attributes.position.count,48)
  const vertex=i=>Array.from(p.subarray(3*i,3*i+3))
  let at=0
  for(const [i,s] of sets.entries()){
    assert.deepEqual(xyz(dots,i),vertex(s.target))
    const color=new T.Color().fromBufferAttribute(dots.geometry.attributes.ink,i)
    assert.equal('#'+color.getHexString().toUpperCase(),vamGroupColors[s.group])
    for(const j of s.links){
      assert.deepEqual(xyz(lines,at++),vertex(s.target))
      assert.deepEqual(xyz(lines,at++),vertex(sets[j].target))
    }
  }
  overlay.dispose()
  assert.equal(root.children.length,0)
})

test('VaM anchors, guides and influence markers follow pose and replay without moving the source skin',()=>{
  const {overlay,bodies,geo,p,layer}=fixture()
  const options={anchors:true,influences:true,links:false,xray:true}
  const original=p.slice()
  overlay.update(bodies,geo,true,options)
  assert.equal(layer('links').visible,false)
  for(const key of ['targets','anchors','influences','anchor guides']){
    assert.equal(layer(key).visible,true)
    assert.equal(layer(key).material.depthTest,false)
    assert.equal(layer(key).material.depthWrite,false)
  }
  assert.equal(layer('influences').geometry.attributes.position.count,144)
  assert.equal(layer('anchors').geometry.attributes.position.count,222)
  assert.equal(layer('anchor guides').geometry.attributes.position.count,444)
  const marker=sets.findIndex(s=>s.center)
  const {anchor,target}=sets[marker]
  const first=xyz(layer('anchors'),marker)
  p.set([-1,1,2],3*anchor)
  p.set([9,8,-5],3*target)
  overlay.update(bodies,geo,true,{anchors:true})
  assert.deepEqual(xyz(layer('anchors'),marker),[-1,1,2])
  assert.deepEqual(xyz(layer('anchor guides'),2*marker),[9,8,-5])
  assert.deepEqual(xyz(layer('anchor guides'),2*marker+1),[-1,1,2])
  assert.equal(layer('anchors').material.depthTest,true)
  p.set(original)
  overlay.update(bodies,geo,true,options)
  assert.deepEqual(xyz(layer('anchors'),marker),first)
  assert.deepEqual(p,original)
  overlay.update(bodies,geo,false)
  assert.equal(overlay.group.visible,false)
  overlay.update([{},{}],geo,true)
  assert.equal(overlay.group.visible,false)
  overlay.update(bodies,new T.BufferGeometry(),true)
  assert.equal(overlay.group.visible,false)
  overlay.dispose()
})
