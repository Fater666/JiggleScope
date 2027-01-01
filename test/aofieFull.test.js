import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {createAofieFull} from '../src/aofieFull.js'
import {fullInfo} from '../src/aofieFullData.js'
import {initial} from '../src/settings.js'
import {proportions} from '../src/appearance.js'
import {skeleton} from '../src/skeleton.js'
import {newHipDrive} from '../src/hips.js'
import {cleanPose} from '../src/performance.js'

function fixture(){
  const model=createAofieFull(),body=model.group.children[0]
  const markers=Array.from({length:4},()=>new Vector3(0,0,0))
  const tissue=markers.map(v=>({baseline:new Vector3(),marker:()=>v.clone()}))
  function update(mode='rest',phase=0,pose=null,fine=false){
    const p={...initial,region:'full',mode,breath:0},spine=[0,0,0,0,0,0]
    const pelvis=new Matrix4().makeRotationY(.13)
    const rig=skeleton(p,phase,spine,pelvis,newHipDrive(),pose)
    const arms=model.update(p,spine,phase,0,pose,proportions(p),new Float32Array(21),rig,pelvis,
      tissue.slice(0,2),tissue.slice(2),fine)
    return {arms,rig,pelvis}
  }
  return {body,markers,update}
}

test('Aofie full body has intact coverage, UVs, eye regions and normalized joints',()=>{
  const {body}=fixture()
  const {geometry:g}=body,{skinWeight,zone,soft,uv,position,skinIndex}=g.attributes
  assert.equal(position.count,fullInfo.vertices)
  assert.equal(g.index.count,fullInfo.triangles*3)
  assert.equal(body.material.transparent,false)
  assert.equal(body.skeleton.bones.length,11)
  const types=new Set()
  for(let i=0;i<position.count;i++){
    const area=zone.getX(i)
    types.add(area)
    if(soft.getX(i)>0)assert.equal(area,0)
    assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1)
    let w=0
    for(let j=0;j<4;j++){
      w+=skinWeight.array[4*i+j]
      assert.ok(skinIndex.array[4*i+j]<11)
    }
    assert.ok(Math.abs(w-1)<1e-6)
  }
  assert.deepEqual([...types].sort(),[0,1,2,3,4,5,6,7])
  const idx=g.index.array
  for(let i=0;i<idx.length;i+=3){
    assert.equal(zone.getX(idx[i]),zone.getX(idx[i+1]))
    assert.equal(zone.getX(idx[i]),zone.getX(idx[i+2]))
  }
})

test('Aofie follows the native wrists, elbows and ankles through a stride and authored pose',()=>{
  const {body,update}=fixture()
  const bones=body.skeleton.bones
  for(const mode of ['rest','walk','run','jump','stairs','heels','squat','manual']){
    for(const phase of [0,2.1,5.2,8.5]){
      const pose=mode==='manual'?cleanPose({leftY:52,rightZ:44,rightFootY:16}):null
      const {arms,rig,pelvis}=update(mode,phase,pose)
      for(let i=0;i<2;i++){
        const j=3+4*i,{elbow,wrist}=arms[i],{knee,ankle}=rig.legs[i]
        for(const [link,tip,target] of [[j,1,elbow],[j+1,2,wrist],
          [j+2,4,knee.clone().applyMatrix4(pelvis)],[j+3,5,ankle.clone().applyMatrix4(pelvis)]]){
          const point=new Vector3(...fullInfo.joints[i][tip]).applyMatrix4(bones[link].matrixWorld)
          assert.ok(point.distanceTo(target)<1e-4)
        }
      }
    }
  }
})

test('Marker motion is side-specific, bounded, independent of frame history and retained at high quality',()=>{
  const {body,markers,update}=fixture()
  update()
  const {position,soft}=body.geometry.attributes
  const start=position.array.slice()
  let left=-1,right=-1
  for(let i=0;i<position.count;i++){
    if(position.getX(i)>5&&(left<0||soft.getX(i)>soft.getX(left)))left=i
    if(position.getX(i)<-5&&(right<0||soft.getX(i)>soft.getX(right)))right=i
  }
  markers[1].set(0,8,0)
  markers[2].set(0,0,1.2)
  update()
  const dy=position.getY(left)-start[3*left+1]
  assert.ok(dy>1.8&&dy<4)
  assert.equal(position.getY(right),start[3*right+1])
  assert.ok(position.array.some((v,i)=>i%3===2&&v>start[i]+.6))
  const moving=position.array.slice()
  update('walk',.4,null,true)
  assert.equal(body.geometry.index.count,fullInfo.triangles*12)
  assert.ok(body.geometry.attributes.position.array.every(Number.isFinite))
  update()
  assert.deepEqual(position.array,moving)
  markers.forEach(v=>v.setScalar(0))
  update()
  assert.deepEqual(position.array,start)
})
