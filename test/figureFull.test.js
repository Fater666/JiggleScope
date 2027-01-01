import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Group} from 'three'
import {createAofieFull} from '../src/aofieFull.js'
import {fullInfo} from '../src/aofieFullData.js'
import {fullFigures,figureFullInfo} from '../src/figureFullData.js'
import {stockFigures} from '../src/figureLibrary.js'
import {initial} from '../src/settings.js'
import {proportions} from '../src/appearance.js'
import {skeleton} from '../src/skeleton.js'
import {newHipDrive} from '../src/hips.js'

const keys=Object.keys(stockFigures)
function frame(model,mode,phase,cloth,fine=false){
  const p={...initial,region:'full',figure:model.figure,mode,cloth,breath:0,censor:false}
  const pose=[0,0,0,0,0,0],pelvis=new Matrix4().makeRotationY(.12)
  const rig=skeleton(p,phase,pose,pelvis,newHipDrive(),null)
  const arms=model.update(p,pose,phase,0,null,proportions(p),new Float32Array(21),rig,pelvis,[],[],fine)
  return {arms,rig,pelvis}
}

test('all eight fitted studies have independent geometry and no skin map or UV path',async()=>{
  assert.deepEqual(Object.keys(fullFigures).sort(),keys.slice().sort())
  assert.equal(figureFullInfo.vertices,fullInfo.vertices)
  assert.equal(figureFullInfo.triangles,fullInfo.triangles)
  assert.equal(figureFullInfo.license,'CC BY')
  const profiles=new Set()
  for(const key of keys){
    const m=createAofieFull(key)
    assert.equal(m.figure,key)
    assert.equal(await m.ready,true)
    const mesh=m.group.children[0],study=mesh.material,g=mesh.geometry
    assert.equal(study.map,null)
    assert.equal(study.transparent,false)
    assert.equal(study.metalness,0)
    assert.ok(study.roughness>.8)
    assert.equal(g.getAttribute('uv'),undefined)
    assert.equal(mesh.skeleton.bones.length,11)
    const {position,normal,soft}=g.attributes
    assert.equal(position.count,fullInfo.vertices)
    assert.equal(g.index.count,3*fullInfo.triangles)
    assert.ok(position.array.every(Number.isFinite))
    let front=-Infinity
    for(let i=0;i<position.count;i++){
      const len=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))
      assert.ok(Math.abs(1-len)<1e-5)
      if(soft.getX(i)>.65)front=Math.max(front,position.getZ(i))
    }
    profiles.add(front)
    for(const cloth of [false,true,false]){
      frame(m,'walk',.63,cloth)
      assert.equal(mesh.material,study)
    }
    m.dispose()
  }
  assert.equal(profiles.size,keys.length)
  assert.throws(()=>createAofieFull('constructor'))
})

test('the per-figure rest joint fits track wrists, elbows, knees and ankles during movement',()=>{
  for(const key of keys){
    const m=createAofieFull(key)
    const bones=m.group.children[0].skeleton.bones
    for(const mode of ['run','walk','squat','jump'])for(const phase of [0,.87,3.3]){
      const {arms,rig,pelvis}=frame(m,mode,phase,true)
      for(let j=0;j<2;j++){
        const k=3+4*j,{elbow,wrist}=arms[j],{knee,ankle}=rig.legs[j]
        const joints=fullFigures[key].joints[j]
        for(const [i,end,target] of [[k,1,elbow],[k+1,2,wrist],[k+2,4,knee.clone().applyMatrix4(pelvis)],[k+3,5,ankle.clone().applyMatrix4(pelvis)]]){
          const actual=new Vector3(...joints[end]).applyMatrix4(bones[i].matrixWorld)
          assert.ok(actual.distanceTo(target)<1e-4,key+' '+mode)
        }
      }
    }
    m.dispose()
  }
})

test('switching figures releases both detail levels and their study material exactly once',()=>{
  const root=new Group(),model=createAofieFull('lorraine')
  root.add(model.group)
  const body=model.group.children[0],coarse=body.geometry
  frame(model,'run',1,false,true)
  const fine=body.geometry
  assert.equal(fine.index.count,coarse.index.count*4)
  assert.equal(fine.getAttribute('uv'),undefined)
  assert.ok(fine.attributes.position.array.every(Number.isFinite))
  const released=[]
  for(const item of [coarse,fine,body.material])item.addEventListener('dispose',()=>released.push(item))
  model.dispose()
  model.dispose()
  assert.equal(root.children.length,0)
  assert.equal(model.group.children.length,0)
  assert.equal(released.length,3)
  assert.equal(new Set(released).size,3)
})
