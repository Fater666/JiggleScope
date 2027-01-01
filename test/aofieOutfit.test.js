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

local('scene and garment overrides reach three different cloth material slots',async()=>{
  const {outfitMaterials}=await import('../src/aofieOutfit.js')
  const [top,panel,trim]=[...outfitMaterials('top'),...outfitMaterials('bottom')]
  for(const m of [top,panel,trim]){
    assert.ok(m.isShaderMaterial&&m.lights&&m.vertexShader.includes('skinning_vertex'))
    assert.equal(m.side,T.DoubleSide)
    assert.equal(m.uniforms.glossPower.value,2)
    assert.deepEqual(m.uniforms.specST.value.toArray(),[1,1,0,0])
    assert.equal(m.uniforms.dye.value,m.color)
  }
  const t=top.uniforms,p=panel.uniforms,b=trim.uniforms
  assert.equal(t.diffuseOffset.value,1)
  assert.equal(t.diffuseBump.value,.2149924)
  assert.equal(t.specBump.value,.2234674)
  assert.equal(t.fresnel.value,.7014921)
  assert.equal(t.iblFilter.value,.7)
  assert.deepEqual(t.subColor.value.toArray(),[1,1,1])
  assert.deepEqual([p.diffuseBump.value,p.specBump.value,b.diffuseBump.value,b.specBump.value],[.8,1,1,2])
  assert.deepEqual(p.bumpST.value.toArray(),[1,1,0,0])
  assert.deepEqual(b.bumpST.value.toArray(),[2,2,0,0])
  assert.equal(b.specIntensity.value,2)
  assert.ok(Math.abs(b.specColor.value.r-.055288)<.00001)
  assert.equal(b.fresnel.value,.3)
  assert.equal(b.iblFilter.value,0)
  for(const m of [top,panel,trim])m.dispose()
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

local('Aofie scene colors and full-body preset survive link round trip',()=>{
  const p={...aofieStart,region:'full',mode:'rest',bottom:'briefs'}
  wear(p,'aofie')
  assert.equal(p.tint,'#ffffff')
  assert.equal(p.bottomTint,'#a1bf7a')
  const restored=readConfiguration(new URL(configurationLink(p,'file:///study.html')).hash)
  assert.equal(restored.garment,'aofie')
  assert.equal(restored.bottomTint,p.bottomTint)
  assert.equal(restored.bottom,'briefs')
  assert.equal(outfit(restored).id,11)
})

local('two VaM meshes follow the full rig, hide together and reuse their geometry',async()=>{
  const {createAofieFull}=await import('../src/aofieFull.js')
  const {proportions}=await import('../src/appearance.js')
  const {skeleton}=await import('../src/skeleton.js')
  const {newHipDrive}=await import('../src/hips.js')
  const model=createAofieFull()
  const p={...aofieStart,region:'full',mode:'walk',bottom:'briefs'}
  wear(p,'aofie')
  const spine=new Float32Array(6),pelvis=new T.Matrix4()
  const rig=skeleton(p,0,spine,pelvis,newHipDrive(),null)
  const marker=new T.Vector3(),b={baseline:marker.clone(),marker:()=>marker.clone()}
  function update(fine=false){
    model.update(p,spine,0,0,null,proportions(p),new Float32Array(21),rig,pelvis,[b,b],[b,b],fine)
  }
  update()
  const [body,top,briefs]=model.group.children
  const old=[]
  for(const [part,uid,vertices,faces] of [[top,'xxxa:LooseCropTop',2571,4814],[briefs,'maru01:panty014',2710,4672]]){
    assert.equal(part.name,uid)
    assert.equal(part.skeleton,body.skeleton)
    const {index,attributes:{position,uv,skinWeight}}=part.geometry
    assert.equal(position.count,vertices)
    assert.equal(uv.count,vertices)
    assert.equal(index.count,faces*3)
    assert.ok(index.array.every(i=>i<vertices))
    for(let i=0;i<vertices;i++)assert.ok(Math.abs(new T.Vector4().fromBufferAttribute(skinWeight,i).manhattanLength()-1)<1e-5)
    old.push(position.array.slice())
  }
  assert.equal(briefs.material.length,2)
  marker.set(.3,1,.7)
  update(true)
  for(const [i,part] of [top,briefs].entries()){
    checkFrame(part.geometry)
    const points=part.geometry.attributes.position.array
    assert.ok(points.every(Number.isFinite))
    assert.ok(points.some((x,j)=>Math.abs(x-old[i][j])>.1))
  }
  wear(p,'')
  update()
  assert.ok(!top.visible&&!briefs.visible)
  wear(p,'aofie')
  update()
  assert.ok(top.visible&&briefs.visible)
  assert.equal(model.group.children.length,3)
  model.dispose()
  assert.equal(model.group.children.length,0)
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
