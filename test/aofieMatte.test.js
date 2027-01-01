import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'

test('Aofie selects a texture-free opaque teaching shader whenever clothing is off',()=>{
  const a=createAofieAsset()
  const colors={ice:'b5c3d4',jade:'61d1ba',clay:'d9826e',graphite:'57617a'}
  const strain=new Float32Array(a.info.vertices).fill(.25)
  for(const [finish,hex] of Object.entries(colors)){
    const props={cloth:false,finish,elastic:40,censor:false,tint:'#ff0000'}
    const m=a.updateSurface(props,{heat:false})
    assert.ok(m.isShaderMaterial)
    assert.notEqual(m,a.material)
    assert.equal(m.uniforms.finish.value.getHexString(),hex)
    assert.equal(m.transparent,false)
    assert.equal(m.opacity,1)
    assert.equal(m.depthWrite,true)
    assert.equal(m.side,T.DoubleSide)
    assert.doesNotMatch(m.fragmentShader+m.vertexShader,/sampler|texture|\buv\b|vChart|clothEdge|jersey|skin/i)
    assert.ok(Object.values(m.uniforms).every(u=>!u.value?.isTexture))
    assert.equal(m.uniforms.heatMode.value,0)
    assert.equal(a.updateSurface(props,{heat:true},strain),m)
    assert.equal(m.uniforms.heatMode.value,1)
    assert.equal(a.geometry.attributes.strain.getX(0),.25)
    assert.equal(a.updateSurface({...props,cloth:true},{heat:false}),a.material)
    assert.equal(a.material.transparent,false)
  }
  const fallback=a.updateSurface({cloth:false,finish:'constructor'},{heat:false})
  assert.equal(fallback.uniforms.finish.value.getHexString(),colors.ice)
  a.dispose()
})

test('Aofie softens seam and moving surface shading separately without moving nodes or modifying the clothed geometry',()=>{
  const a=createAofieAsset()
  const attrs=a.geometry.attributes
  const p={cloth:false,finish:'ice'}
  const points=attrs.position.array.slice(),normals=attrs.normal.array.slice()
  a.updateSurface(p,{heat:false})
  const study=attrs.studyNormal
  let softened=0
  for(let i=0;i<study.count;i++){
    const k=a.from[i],d=Math.min(Math.abs(a.clothEdge[k]),Math.abs(a.rest[3*k+1]+9.575))
    const delta=Math.abs(study.getZ(i)-attrs.normal.getZ(i))
    if(d>=1.8&&a.attach[k]<.005)assert.equal(delta,0)
    if(d<.25&&delta>.01)softened++
    if(k===a.from[i-1])assert.equal(study.getZ(i),study.getZ(i-1))
  }
  assert.ok(softened>100)
  assert.deepEqual(attrs.position.array,points)
  assert.deepEqual(attrs.normal.array,normals)
  assert.deepEqual(a.positions,a.rest)
  const revision=study.version
  a.positions[3*a.tips[0]+2]-=.4
  a.sync()
  a.updateSurface(p,{heat:false})
  assert.ok(study.version>revision)
  assert.ok(study.array.every(Number.isFinite))
  a.dispose()
})
