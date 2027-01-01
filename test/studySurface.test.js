import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'
import {studyRest} from '../src/studySurfaceData.js'
import {vamNodes} from '../src/vamNodesData.js'

test('The smooth study rest is independent of the fitted rest and retains every native vertex ID',()=>{
  const asset=createAofieAsset()
  try{
    const {rest}=asset,original=rest.slice()
    const plain=studyRest(rest)
    assert.ok(plain instanceof Float32Array)
    assert.notEqual(plain.buffer,rest.buffer)
    assert.equal(plain.length,3*60724)
    assert.ok(plain.every(Number.isFinite))
    assert.throws(()=>studyRest(new Float32Array(9)),/vertex count/)
    let changed=0,deepest=0,middle=0
    for(let i=0;i<plain.length;i+=3){
      const d=Math.hypot(plain[i]-rest[i],plain[i+1]-rest[i+1],plain[i+2]-rest[i+2])
      if(d>0)changed++
      deepest=Math.max(deepest,d)
      if(rest[i+1]>22||rest[i+1]<-19.2)assert.equal(d,0)
      if(Math.abs(rest[i])<.3&&Math.abs(rest[i+1])<1&&rest[i+2]>12){
        assert.ok(rest[i+2]-plain[i+2]>4)
        middle++
      }
    }
    assert.ok(changed>29000&&changed<36000&&middle>4)
    assert.ok(deepest>5&&deepest<6)
    for(const s of vamNodes.sets){
      for(const id of [s.target,s.anchor,...s.influence])assert.ok(s.side*plain[3*id]>0)
    }
    for(const i of asset.tips){
      const d=new Vector3().fromArray(plain,3*i).distanceTo(new Vector3().fromArray(rest,3*i))
      assert.ok(d>.15&&d<.6)
    }
    const again=studyRest(rest)
    assert.deepEqual(again,plain)
    again.fill(0)
    assert.deepEqual(studyRest(rest),plain)
    assert.deepEqual(original,rest)
  }finally{asset.dispose()}
})

test('The study surface has no collapsed triangles or sharp internal folds on the front',()=>{
  const asset=createAofieAsset()
  try{
    const {indices:f}=asset,rest=studyRest(asset.rest)
    const edges=new Map(),p=new Vector3(),q=new Vector3(),r=new Vector3()
    let examined=0
    for(let i=0;i<f.length;i+=3){
      p.fromArray(rest,3*f[i])
      q.fromArray(rest,3*f[i+1])
      r.fromArray(rest,3*f[i+2])
      const n=q.sub(p).cross(r.sub(p))
      assert.ok(n.lengthSq()>1e-12)
      n.normalize()
      for(let k=0;k<3;k++){
        const a=f[i+k],b=f[i+(k+1)%3]
        if(rest[a*3+2]<3||Math.abs(rest[a*3])>17||Math.abs(rest[a*3+1])>12)continue
        const key=Math.min(a,b)*60724+Math.max(a,b)
        const other=edges.get(key)
        if(other){
          assert.ok(other.dot(n)>.70,'unexpected internal discontinuity')
          examined++
        }else edges.set(key,n.clone())
      }
    }
    assert.ok(examined>20000)
  }finally{asset.dispose()}
})
