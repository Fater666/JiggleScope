import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import * as T from 'three'

const path=process.env.AOFIE_OUTFIT||'.research/aofie-outfit.json'
const available=existsSync(path)
if(available)globalThis.jiggleMaps={outfit:{textContent:readFileSync(path,'utf8')}}
const local=available?test:test.skip
const {wear,outfit}=await import('../src/wardrobe.js')
const {aofieStart}=await import('../src/settings.js')
const {configurationLink,readConfiguration}=await import('../src/share.js')

local('scene and garment overrides reach the top cloth material slot',async()=>{
  const {outfitMaterials}=await import('../src/aofieOutfit.js')
  const [top]=outfitMaterials('top')
  assert.ok(top.isShaderMaterial&&top.lights&&top.vertexShader.includes('skinning_vertex'))
  assert.equal(top.side,T.DoubleSide)
  assert.equal(top.uniforms.glossPower.value,2)
  assert.deepEqual(top.uniforms.specST.value.toArray(),[1,1,0,0])
  assert.equal(top.uniforms.dye.value,top.color)
  const t=top.uniforms
  assert.equal(t.diffuseOffset.value,1)
  assert.equal(t.diffuseBump.value,.2149924)
  assert.equal(t.specBump.value,.2234674)
  assert.equal(t.fresnel.value,.7014921)
  assert.equal(t.iblFilter.value,.7)
  assert.deepEqual(t.subColor.value.toArray(),[1,1,1])
  top.dispose()
})

function checkFrame(geo){
  const {tangent,normal}=geo.attributes
  assert.equal(tangent.count,normal.count)
  const t=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<tangent.count;i++){
    t.fromBufferAttribute(tangent,i)
    n.fromBufferAttribute(normal,i)
    assert.ok(Math.abs(n.dot(t))<.0001)
    assert.ok(Math.abs(t.lengthSq()-1)<.0001)
    assert.equal(Math.abs(tangent.getW(i)),1)
  }
}

local('Aofie crop top preset survives link round trip',()=>{
  const p={...aofieStart,mode:'rest'}
  wear(p,'aofie')
  assert.equal(p.tint,'#ffffff')
  const restored=readConfiguration(new URL(configurationLink(p,'file:///study.html')).hash)
  assert.equal(restored.garment,'aofie')
  assert.equal(restored.tint,p.tint)
  assert.equal(outfit(restored).id,11)
})

local('VaM top keeps its seams closed on moving native surfaces without rewriting the source',async()=>{
  const {nativeTorso}=await import('../src/nativeTorso.js')
  const {nativeView}=await import('../src/nativeView.js')
  const {nativeClothSurface}=await import('../src/nativeCloth.js')
  const {layers}=await import('../src/layers.js')
  for(const [figure,size] of [['aofie',100],['aofie',750],['sam',100]]){
    const p={...aofieStart,figure,breastSize:size,clothSolver:'classic'}
    wear(p,'aofie')
    const source=nativeTorso(figure,size),view=nativeView(source)
    const original=source.original.slice()
    for(let i=1;i<original.length;i+=3)original[i]+=7.1
    const cloth=nativeClothSurface(source,{attributes:{...view.geometry.attributes,original:new T.BufferAttribute(original,3)}})
    const root=new T.Group(),apex=[-1,1].map(s=>new T.Vector3(s*8,7,15))
    const upper=layers(root,{apex:{value:apex},heat:{value:0},hem:{value:-5.2},tint:{value:new T.Vector3()}})
    for(let i=0;i<3;i++){
      view.positions.set(original)
      for(const id of source.ids)view.positions[3*id+2]+=.3*i*source.attach[id]
      view.sync(false)
      cloth.follow()
      const before=view.positions.slice()
      upper.update(cloth,outfit(p),p,[0,0],i/60,[0,-981,0])
      assert.deepEqual(view.positions,before)
      const geo=root.children.find(c=>c.visible&&c.material?.name==='xxxa:LooseCropTop').geometry
      const {position,normal,tension,original:rest}=geo.attributes
      checkFrame(geo)
      assert.equal(position.count,2571)
      for(const attr of [position,normal,tension])assert.ok(attr.array.every(Number.isFinite))
      const seen=new Map()
      for(let j=0;j<position.count;j++){
        const key=rest.array.slice(3*j,3*j+3).join()
        const xyz=position.array.slice(3*j,3*j+3)
        if(seen.has(key))assert.deepEqual(xyz,seen.get(key))
        else seen.set(key,xyz)
      }
      assert.equal(seen.size,2532)
    }
    upper.reset()
    view.dispose()
  }
})
