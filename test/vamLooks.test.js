import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {looks} from '../src/vamLooksData.js'
import {nativeTorso,nativeShape} from '../src/nativeTorso.js'
import {nativeArray} from '../src/nativeTorsoData.js'
import {isTorsoOnly} from '../src/figureLibrary.js'
import {liftStudy,milkProfile,milkStudy,usesVam} from '../src/settings.js'
import {personDefaults,exportPhysics} from '../src/vamParameters.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {createChecker} from '../tools/triangle-check.mjs'
import {runStudy} from '../tools/measure-physx.mjs'
import {testRuntime} from '../tools/physx/node-runtime.mjs'

const sources={
  luna:[1,.788706,'586b77b7fa33f915bcafe9d79a9508f7b2c0a70b1325d2c1e1d2c6d86dcaacb2'],
  redux:[.94,1.13,'3b64b05139678aaeaf2990ec2a49805a4ad904a88df008f542c6d5664dc42af6']
}
for(const [figure,[scale,mass,digest]] of Object.entries(sources)){
  test(figure+' uses the imported shape at 100%, with scaled size deltas and joint centers',()=>{
    const a=nativeTorso(figure),shape=nativeShape(figure),look=looks[figure]
    assert.equal(a.scale,scale)
    assert.equal(a.ids.length,4398)
    assert.equal(a.sets.length,222)
    const packed=new Float32Array(3*a.ids.length)
    for(const [i,id] of a.ids.entries())packed.set(shape.subarray(id*3,id*3+3),3*i)
    assert.equal(createHash('sha256').update(packed).digest('hex'),digest)
    assert.equal(look.verticesSHA256,digest)
    assert.equal(look.joints.length,24)
    for(const [i,bone] of a.bones.entries()){
      assert.equal(bone[0],look.joints[15+3*i])
      assert.equal(bone[2],look.joints[17+3*i]-1.7)
    }
    const original=shape.slice()
    for(const [size,delta,weight] of [[55,'small',.45],[750,'size',1]]){
      const xyz=nativeShape(figure,size),channel=nativeArray(delta)
      for(const id of a.ids)for(let k=id*3;k<id*3+3;k++)
        assert.ok(Math.abs(xyz[k]-shape[k]-scale*weight*channel[k])<.00001)
    }
    shape.fill(0)
    assert.deepEqual(nativeShape(figure,100,{samShape:0,samFat:1,samImprint:true}),original)
    const check=createChecker(a.indices,a.neutral)
    check.select(new Uint8Array(21556).fill(1))
    for(const size of [55,100,750]){
      const asset=nativeTorso(figure,size)
      assert.equal(asset.physxRest,asset.rest)
      assert.deepEqual(check.test(asset.rest),[],figure+' '+size)
    }
  })
  test(figure+' keeps its source physics separate from the fitted preset and survives a settings link',()=>{
    const preset=personDefaults(figure),p=milkProfile({...liftStudy(figure),engine:'physx'})
    assert.equal(preset.BreastControl.mass,mass)
    assert.equal(p.BreastControl.mass,mass)
    assert.equal(p.milkLock,false)
    assert.equal(p.cloth,true)
    assert.equal(p.garment,'sport')
    assert.equal(p.breastSize,100)
    assert.ok(isTorsoOnly(figure)&&usesVam(p))
    assert.ok(p.BreastControl.targetRotationX>preset.BreastControl.targetRotationX)
    const fields=Object.entries(looks[figure].physics).flatMap(([block,data])=>
      Object.entries(data).map(([name,value])=>[preset[block][name],value]))
    assert.equal(fields.length,34)
    for(const [value,raw] of fields)assert.equal(value,typeof value==='boolean'?raw==='true':Number(raw))
    const hash=new URL(configurationLink(p,'file:///Luna.html')).hash
    const restored=milkProfile(readConfiguration(hash))
    assert.equal(restored.figure,figure)
    assert.deepEqual(exportPhysics(restored),exportPhysics(p))
    const partial=readConfiguration('#jl=1&figure='+figure+'&binding=vam&milkLock=true&BreastControl.spring=36')
    assert.equal(partial.BreastControl.mass,mass)
    assert.equal(partial.BreastControl.spring,36)
    assert.deepEqual(personDefaults(figure),preset)
    assert.equal(readConfiguration('#jl=1&figure='+figure+'&binding=grid'),null)
    assert.equal(readConfiguration('#jl=1&figure='+figure+'&binding=vam&region=full'),null)
  })
}

test('Luna uses the full Moon Priestess chest morph. The Sam option preserves the original author preset',()=>{
  const shape=looks.luna.shapes['MANGO_Luna Breasts']
  assert.equal(shape.vertices,1665)
  assert.equal(shape.weight,1)
  assert.equal(nativeTorso('luna').smoothPasses,1)
  assert.equal(liftStudy('sam').BreastControl.targetRotationX,8)
  assert.deepEqual(milkStudy.BreastControl,personDefaults('sam').BreastControl)
})

const wasm=existsSync(new URL('../tools/physx/node_modules/physx-js-webidl/physx-js-webidl.wasm',import.meta.url))
test('Fitted looks settle higher than the original Sam under the same gravity',{skip:!wasm},async t=>{
  globalThis.jigglePhysX=await testRuntime()
  t.after(()=>{delete globalThis.jigglePhysX})
  const rest=p=>runStudy('physx','rest',{...p,mode:'rest',cloth:true},2,null,true)
  const baseline=rest(milkStudy)
  for(const key of ['sam','luna','redux']){
    const p=liftStudy(key),result=rest(p)
    assert.ok(result.y[0]>baseline.y[1]+3,key)
    if(key==='sam')continue
    assert.equal(result.shown,0)
    const press=runStudy('physx','frontPress',{...p,mode:'frontPress'},2,null,true)
    assert.ok(press.z[1]-press.z[0]>1)
    assert.equal(press.shown,0)
  }
})
