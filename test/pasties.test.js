import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import * as T from 'three'
import {testRuntime} from '../tools/physx/node-runtime.mjs'

const path=process.env.KORISAKI_PASTIES||(existsSync('assets/cc-packs/pasties-cc.json')?'assets/cc-packs/pasties-cc.json':'.research/pasties.json')
const available=existsSync(path)
if(available)globalThis.jiggleMaps={pasties:{textContent:readFileSync(path,'utf8')}}
const local=available?test:test.skip
const {korisakiPasties}=await import('../src/korisakiPasties.js')
const {pastiesPack}=await import('../src/pastieStyles.js')
const {parameterDefault}=await import('../src/parameterDefaults.js')
const {configurationLink,readConfiguration}=await import('../src/share.js')
const {milkStudy}=await import('../src/settings.js')
const {nativeTorso}=await import('../src/nativeTorso.js')
const {nativeView}=await import('../src/nativeView.js')
const {runStudy}=await import('../tools/measure-physx.mjs')
const {AOFIE_Y}=await import('../src/aofieBinding.js')

function fixture(figure){
  const source=nativeTorso(figure),view=nativeView(source,true)
  const rest=source.physxRest.slice()
  for(const id of source.ids)rest[3*id+1]+=AOFIE_Y
  view.positions.set(rest)
  view.sync(false)
  const skin={index:{array:source.indices},attributes:{...view.geometry.attributes,original:{array:rest}}}
  const tips=source.bySide.map(sets=>sets.find(s=>s.group===3).target)
  const apex=tips.map(id=>new T.Vector3().fromArray(rest,3*id))
  return {tips,view,apex,skin}
}

local('Korisaki styles retain the source dye on reset and custom state in links',()=>{
  const {presets,maps}=pastiesPack()
  assert.equal(presets.length,17)
  assert.equal(Object.keys(maps).filter(file=>file.startsWith('Alpha/')).length,7)
  for(const {key,slots} of presets){
    const p={...milkStudy,pasties:key,patchTint:'#622b62',patchSize:6.1,peeled:1}
    assert.equal(parameterDefault(p,'patchTint'),slots[0].color)
    const restored=readConfiguration(new URL(configurationLink(p,'file:///local.html')).hash)
    for(const k of ['pasties','patchTint','patchSize','peeled'])assert.equal(restored[k],p[k])
  }
})

local('both original meshes resize on the same surface and peel independently',()=>{
  const {view,skin,apex}=fixture('luna')
  for(const [pasties,vertices,faces] of [['kWhiteFull',914,1728],['kEdgeBlack',1106,2112]]){
    let last=0
    for(const patchSize of [3,5.5,8])for(const peeled of [0,1,2]){
      const p={...milkStudy,pasties,patchSize,peeled}
      const part=korisakiPasties(skin,p,apex)
      part.follow(p)
      const {geo}=part,{position,tangent}=geo.attributes
      assert.equal(position.count,vertices)
      assert.equal(geo.index.count,3*faces/(peeled?2:1))
      assert.ok(tangent.array.every(Number.isFinite))
      const bounds=new T.Box3(),point=new T.Vector3()
      for(const i of geo.index.array){
        point.fromBufferAttribute(position,i)
        if(peeled)assert.equal(Math.sign(point.x),peeled===1?1:-1)
        else if(point.x>0)bounds.expandByPoint(point)
      }
      if(!peeled){
        const span=bounds.getSize(point).length()
        assert.ok(span>last)
        last=span
        const before=position.array.slice()
        part.follow(p,{kind:'peel',bit:1,ux:0,uy:1,progress:.7})
        assert.ok(position.array.some((v,i)=>v!==before[i]))
        for(let i=0;i<vertices;i++)if(before[3*i]>0)assert.equal(position.getZ(i),before[3*i+2])
      }
      geo.dispose()
    }
  }
  view.dispose()
})

const wasm=existsSync(new URL('../tools/physx/node_modules/physx-js-webidl/physx-js-webidl.wasm',import.meta.url))
local('large circles stay in front of both live centers through a PhysX pressure cycle',{skip:!wasm},async t=>{
  globalThis.jigglePhysX=await testRuntime()
  t.after(()=>{delete globalThis.jigglePhysX})
  const {skin,view,tips,apex}=fixture('sam')
  const p={...milkStudy,pasties:'kWhiteFull',patchTint:'#ffffff'}
  const part=korisakiPasties(skin,p,apex),mesh=new T.Mesh(part.geo,part.material)
  const at=new T.Vector3(),normal=new T.Vector3(),ray=new T.Raycaster()
  let samples=0
  const result=runStudy('physx','frontPress',p,1,(_,positions)=>{
    view.positions.set(positions)
    view.sync(false)
    part.follow(p)
    for(const id of tips){
      normal.fromArray(view.normals,3*id).normalize()
      at.fromArray(view.positions,3*id).addScaledVector(normal,1)
      ray.set(at,normal.negate())
      const hit=ray.intersectObject(mesh)[0]
      assert.ok(hit&&hit.distance<1&&hit.distance>.7,'lost contact at sample '+samples)
    }
    samples++
  })
  assert.ok(samples>=60&&result.z[1]-result.z[0]>1)
  view.dispose()
  part.geo.dispose()
})
