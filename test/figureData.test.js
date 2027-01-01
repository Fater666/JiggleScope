import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {Vector3} from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'
import {figureInfo,figureRest} from '../src/figureData.js'
import {studyRest} from '../src/studySurfaceData.js'
import {vamNodes} from '../src/vamNodesData.js'

const asset=createAofieAsset()
const reference=studyRest(asset.rest)
after(()=>asset.dispose())

test('local appearance presets have separate, reproducible study surfaces and source settings',()=>{
  const original=asset.rest.slice()
  const shapes=new Set()
  assert.deepEqual(figureRest('aofie',original),reference)
  assert.throws(()=>figureRest('unknown',original),/Unknown study figure/)
  assert.throws(()=>figureRest('victoria',new Float32Array(3)),/vertex count/)
  for(const [key,info] of Object.entries(figureInfo)){
    assert.equal(info.name.toLowerCase(),key)
    assert.equal(info.source,'MeshedVR.PresetsPack.2.var')
    assert.ok(info.preset.endsWith('.vap'))
    assert.ok(info.morphs.length&&info.morphs.every(m=>m.name&&Number.isFinite(m.value)))
    assert.deepEqual(info.physics.groups.map(g=>g.name),['A','B','C','D'])
    const copy=figureRest(key,asset.rest)
    assert.equal(copy.length,60724*3)
    assert.ok(copy.every(Number.isFinite))
    const tip=3*asset.tips[1]
    shapes.add(copy.slice(tip,tip+3).join(','))
    assert.ok(copy[tip+1]>0&&copy[tip+1]<3,'registered upper torso in cm')
    const next=figureRest(key,asset.rest)
    assert.deepEqual(next,copy)
    copy.fill(0)
    assert.deepEqual(figureRest(key,asset.rest),next)
  }
  assert.equal(shapes.size,8)
  assert.deepEqual(asset.rest,original)
})

test('fixed cutting planes and shared triangle order preserve end caps, normal orientation and VaM sides',()=>{
  const indices=asset.indices
  const p=new Vector3(),u=new Vector3(),v=new Vector3(),before=new Vector3(),after=new Vector3()
  function normal(out,xyz,i){
    p.fromArray(xyz,3*indices[i])
    u.fromArray(xyz,3*indices[i+1]).sub(p)
    v.fromArray(xyz,3*indices[i+2]).sub(p)
    out.crossVectors(u,v)
  }
  for(const key of Object.keys(figureInfo)){
    const xyz=figureRest(key,asset.rest)
    for(let i=0;i<xyz.length;i+=3)if(reference[i+1]>22||reference[i+1]<-19.2){
      for(let c=0;c<3;c++)assert.equal(xyz[i+c],reference[i+c])
    }
    for(const s of vamNodes.sets){
      for(const id of [s.target,s.anchor,...s.influence])assert.ok(s.side*xyz[3*id]>0)
    }
    for(let i=0;i<indices.length;i+=3){
      normal(before,reference,i)
      normal(after,xyz,i)
      if(after.lengthSq()<=1e-12||before.dot(after)<=0){
        assert.fail(key+' invalid triangle '+i/3)
      }
    }
  }
})
