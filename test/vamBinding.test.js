import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {createAofieAsset} from '../src/aofieAsset.js'
import {AOFIE_Y} from '../src/aofieBinding.js'
import {prepareVamSurface,vamAnchorBindings,vamNeighbors} from '../src/vamBinding.js'
import {vamNodes} from '../src/vamNodesData.js'
import {createSculpture} from '../src/sculpt.js'

const asset=createAofieAsset()
after(()=>asset.dispose())

// Prescribe independent displacements so skinning can be tested without
// depending on the integrator or on the chosen stiffness settings.
const bodies=[-1,1].map(side=>{
  const sets=vamNodes.sets.filter(s=>s.side===side)
  const rest=Float64Array.from(sets.flatMap(({target:t})=>
    [asset.rest[3*t],asset.rest[3*t+1]+AOFIE_Y,asset.rest[3*t+2]]))
  const x=rest.map((v,i)=>v+side*.03*Math.sin(i))
  return {sets,form:{side},rest,x,tip:3*sets.findIndex(s=>s.group===3)}
})
const near=(x,y)=>assert.ok(Math.abs(x-y)<.00001,x+' expected '+y)

test('the fitted surface carries every target, explicit influence and auto anchor exactly once',()=>{
  const surface=prepareVamSurface(asset,bodies,{})
  assert.equal(surface.faces,asset.indices)
  assert.notEqual(surface.positions,asset.rest)
  const model=createSculpture(bodies,surface,false,false)
  const attrs=model.geo.attributes,pos=attrs.position.array
  model.update(false)
  let targets=0,influenced=0,auto=0
  for(const b of bodies){
    const anchors=vamAnchorBindings(asset,b.sets)
    for(const [n,s] of b.sets.entries()){
      targets++
      influenced+=s.influence.length
      if(s.autoInfluenceAnchor)auto++
      const ids=[s.target,...s.influence]
      if(s.autoInfluenceAnchor)ids.push(s.anchor)
      assert.equal(anchors.ids[n],3*s.anchor)
      for(let axis=0;axis<3;axis++){
        const j=3*n+axis
        near(pos[3*s.target+axis],b.x[j])
        for(const id of ids){
          near(pos[3*id+axis]-asset.rest[3*id+axis]-(axis===1?AOFIE_Y:0),b.x[j]-b.rest[j])
        }
        let motion=0
        for(let t=anchors.starts[n];t<anchors.starts[n+1];t++){
          const k=anchors.influence[t]+axis
          motion+=anchors.coeff[t]*(b.x[k]-b.rest[k])
        }
        near(pos[3*s.anchor+axis]-asset.rest[3*s.anchor+axis]-(axis===1?AOFIE_Y:0),motion)
      }
    }
    b.marker().toArray().forEach((v,k)=>near(v,b.x[b.tip+k]))
  }
  assert.deepEqual([targets,influenced,auto],[222,144,120])
  assert.ok(attrs.normal.array.every(Number.isFinite))
  model.geo.dispose()
})

test('the geodesic binding has continuous support around targets and leaves the torso and midline fixed',()=>{
  const {bindings}=prepareVamSurface(asset,bodies,{})
  const {indices,rest,attach}=asset
  const rows=new Int32Array(attach.length).fill(-1)
  for(const [side,b] of bodies.entries()){
    const {ids,starts,influence,coeff}=bindings[side]
    assert.equal(starts.at(-1),influence.length)
    assert.equal(influence.length,coeff.length)
    for(const [k,id] of ids.entries()){
      const v=id/3
      assert.equal(rows[v],-1)
      assert.ok(attach[v]>0&&rest[id]*b.form.side>0)
      rows[v]=k
      let sum=0
      for(let j=starts[k];j<starts[k+1];j++){
        assert.ok(influence[j]%3===0&&influence[j]<b.rest.length)
        assert.ok(coeff[j]>0)
        sum+=coeff[j]
      }
      assert.ok(sum>0&&sum<=1.000001)
    }
    // A target must carry its adjacent triangle vertices along with it.
    const targets=new Map(b.sets.map((s,i)=>[s.target,i]))
    const ring=new Float64Array(targets.size),count=new Uint16Array(targets.size)
    for(let i=0;i<indices.length;i++){
      const n=targets.get(indices[i])
      if(n===undefined)continue
      const row=rows[indices[i%3===2?i-2:i+1]]
      count[n]++
      for(let j=starts[row];j<starts[row+1];j++)if(influence[j]===3*n)ring[n]+=coeff[j]
    }
    assert.ok(ring.every((value,i)=>value/count[i]>.45))
  }
  assert.ok(attach.every((w,i)=>!w||rest[3*i]===0||rows[i]>=0))
})

test('surface neighbors form a connected, unique graph on each side and never bridge a gap in topology',()=>{
  for(const {sets} of bodies){
    const pairs=vamNeighbors(asset,sets),seen=new Set(),edges=sets.map(()=>[])
    for(const [a,b] of pairs){
      assert.ok(a>=0&&a<b&&b<sets.length)
      assert.ok(!seen.has(a*sets.length+b))
      seen.add(a*sets.length+b)
      edges[a].push(b)
      edges[b].push(a)
    }
    const reached=new Set([0])
    for(const a of reached)for(const b of edges[a])reached.add(b)
    assert.equal(reached.size,sets.length)
  }
  // Two separate patches only 0.01 cm apart in space.
  const patch={
    rest:new Float32Array([1,0,0,2,0,0,1,1,0,1,0,.01,2,0,.01,1,1,.01]),
    attach:new Float32Array(6).fill(1),indices:Uint16Array.of(0,1,2,3,4,5)
  }
  const sets=[0,1,3,4].map(target=>({target,side:1,influence:[],anchor:target}))
  assert.deepEqual(vamNeighbors(patch,sets),[[0,1],[2,3]])
})
