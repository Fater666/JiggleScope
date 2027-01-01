import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAofieAsset} from '../src/aofieAsset.js'
import {vamNodes} from '../src/vamNodesData.js'

const {sets,slots,groups,native,aofie}=vamNodes

test('VaM preserves Person group order and side-specific slots on the welded Aofie surface',()=>{
  const body=createAofieAsset()
  try{
    assert.equal(vamNodes.units,'cm')
    assert.equal(vamNodes.vertices,body.info.vertices)
    assert.equal(sets.length,222)
    assert.deepEqual(groups.map(g=>g.slots),[[4,5],[6,7],[2,3],[0,1]])
    assert.equal(slots.length,8)
    const vertices=new Set(body.indices),sources=new Map(),targets=new Set(),anchors=new Set()
    const verify=(src,id,side)=>{
      assert.ok(Number.isInteger(src)&&src>=0&&src<21556)
      assert.ok(vertices.has(id))
      assert.equal(Math.sign(body.rest[3*id]),side)
      assert.ok(body.attach[id]>0)
      assert.ok(body.clothEdge[id]>0)
      if(sources.has(src))assert.equal(sources.get(src),id)
      sources.set(src,id)
    }
    let i=0
    for(const [group,count] of [48,50,12,1].entries()){
      for(const side of [1,-1]){
        for(let k=0;k<count;k++){
          const s=sets[i++]
          assert.equal(s.group,group)
          assert.equal(s.side,side)
          assert.equal(s.slot,groups[group].slots[side>0?0:1])
          assert.equal(s.center,group===0||group===2)
          const slot=slots[s.slot]
          assert.equal(slot.group,group)
          assert.equal(slot.side,side)
          assert.equal(slot.centerBetweenTargetAndAnchor,s.center)
          assert.equal(slot.autoInfluenceAnchor,s.autoInfluenceAnchor)
          verify(s.sourceTarget,s.target,s.side)
          verify(s.sourceAnchor,s.anchor,s.side)
          assert.notEqual(s.target,s.anchor)
          assert.equal(s.influence.length,s.sourceInfluence.length)
          s.influence.forEach((id,j)=>verify(s.sourceInfluence[j],id,side))
          targets.add(s.target)
          anchors.add(s.anchor)
        }
      }
    }
    assert.equal(sources.size,486)
    assert.equal(new Set(sources.values()).size,486)
    assert.equal(targets.size,222)
    assert.equal(anchors.size,222)
    // Anchors are mesh references. Some are also other joints' moving targets.
    assert.equal([...anchors].filter(v=>targets.has(v)).length,100)
    const tips=sets.filter(s=>s.group===3).sort((a,b)=>a.side-b.side)
    assert.deepEqual(tips.map(s=>s.target),body.tips)
    assert.deepEqual(tips.map(s=>s.sourceTarget),[10928,0])
    assert.deepEqual(tips.map(s=>s.sourceAnchor),[17904,7197])
    assert.deepEqual(tips.map(s=>s.anchor),[2785,975])
    assert.notDeepEqual(body.probes,body.tips)
  }finally{body.dispose()}
})

test('Explicit links and influences are the native graph without generated surface neighbours',()=>{
  const influence=new Set(),linked=new Set()
  for(const s of sets){
    assert.equal(s.influence.length,[0,0,4,24][s.group])
    for(const i of s.influence)influence.add(i)
    assert.equal(s.links.length,s.group===3?12:0)
    for(const id of s.links){
      assert.equal(sets[id].side,s.side)
      assert.equal(sets[id].group,2)
      linked.add(id)
    }
  }
  assert.equal(influence.size,144)
  assert.equal(linked.size,24)
})

test('The appearance overrides prefab defaults and each local spring factor is applied once',()=>{
  assert.deepEqual(aofie,{spring:90,damper:3.8,mass:.3,travel:5})
  assert.deepEqual([native.spring,native.damper,native.mass,native.travel],[150,2,.14,3])
  assert.deepEqual(groups.map(g=>[g.spring,g.damper]),[[1.8,1.5],[2,.2],[3.9,1.8],[3.1,.1500001]])
  for(const s of sets){
    assert.ok(Math.abs(s.spring-groups[s.group].spring*s.localSpring)<1e-6)
    assert.equal(s.damper,groups[s.group].damper)
    assert.ok(s.limit>0&&s.limit<=1&&s.size>0&&s.size<=1)
  }
  assert.deepEqual([.1,.2,.5,1].map(v=>sets.filter(s=>s.group===1&&s.limit===v).length),[1,35,8,56])
  assert.deepEqual([0,2,4,6].map(slot=>slots[slot].colliderRadius),[.7,3.593021,3.593021,3.593021])
})
