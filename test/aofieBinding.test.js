import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {createAofieAsset} from '../src/aofieAsset.js'
import {AOFIE_Y,prepareAofie} from '../src/aofieBinding.js'
import {Tissue} from '../src/physics.js'
import {aofieStart} from '../src/settings.js'
import {createSculpture} from '../src/sculpt.js'

const asset=createAofieAsset()
const [left,right]=asset.probes.map(v=>3*v)
after(()=>asset.dispose())

function setup(options={}){
  const p={...aofieStart,...options},bodies=[-1,1].map(s=>new Tissue(p,s))
  const surface=prepareAofie(asset,bodies,p)
  const model=createSculpture(bodies,surface,false,false)
  const {position,normal,strain}=model.geo.attributes
  function advance(steps,contacts=[]){
    for(const b of bodies)for(let i=0;i<steps;i++)b.step(1/p.hz,p,[0,-100*p.gravity,0],contacts)
    model.update(true)
  }
  advance(Math.ceil(.8*p.hz))
  return {p,bodies,surface,model,advance,x:position.array,n:normal.array,stress:strain.array}
}

test('Aofie preserves the fitted upright shape and welded topology at different grid resolutions',()=>{
  const source=asset.rest.slice()
  for(const grid of [4,6,10]){
    const {surface,bodies,x,n}=setup({grid})
    assert.equal(surface.faces,asset.indices)
    assert.ok(n.every(Number.isFinite))
    let error=0
    for(let i=0;i<x.length;i++)error=Math.max(error,Math.abs(x[i]-source[i]-(i%3===1?AOFIE_Y:0)))
    assert.ok(error<.00001,'maximum error in cm: '+error)
    surface.bindings.forEach(({ids,starts,influence,coeff},side)=>{
      assert.ok(ids.includes(3*asset.probes[side]))
      assert.ok(ids.includes(3*asset.tips[side]))
      assert.ok(ids.every(i=>asset.attach[i/3]>.01&&Math.sign(source[i])===bodies[side].form.side))
      assert.equal(starts.length,ids.length+1)
      assert.equal(starts.at(-1),coeff.length)
      assert.equal(influence.length,coeff.length)
      assert.ok(influence.every(i=>i%3===0&&i<bodies[side].rest.length))
      assert.ok(coeff.every(v=>v>=0&&v<=1))
    })
  }
  assert.deepEqual(asset.rest,source)
})

test('fixed calibration preserves shape edits, garment support and gravity changes',()=>{
  const base=setup().x
  assert.ok(setup({cloth:false}).x[right+1]<base[right+1]-.5)
  assert.ok(setup({gravity:0}).x[right+1]>base[right+1]+.25)
  assert.ok(setup({depth:140}).x[right+2]>base[right+2]+1)
  assert.ok(setup({sag:80}).x[right+1]<base[right+1]-1)
  const raised=setup({height:8.5}).x
  assert.ok(raised[left+1]>base[left+1]+1)
  for(let i=0;i<asset.attach.length;i++)if(!asset.attach[i]){
    const k=3*i
    assert.ok(raised[k]===base[k]&&raised[k+1]===base[k+1]&&raised[k+2]===base[k+2])
  }
})

test('one-sided pressure, grab, release and fingertip contact reach the welded mesh',()=>{
  const {p,bodies,model,x,advance,stress}=setup()
  const start=x.slice(),point=Array.from(x.slice(right,right+3))
  const ball=point.slice(),strain=stress[right/3]
  ball[2]+=p.radius-1.5-p.pressure*.025
  advance(25,[{ball}])
  assert.ok(x[right+2]<start[right+2]-.5)
  assert.ok(stress[right/3]>strain)
  assert.ok(Math.abs(x[left+2]-start[left+2])<.01)
  assert.ok(Math.abs(bodies[1].marker().z-x[right+2])<.02)
  advance(p.hz)
  assert.ok(Math.abs(x[right+2]-start[right+2])<.03)
  const b=bodies[1],target=Array.from(b.x.slice(b.tip,b.tip+3))
  target[1]+=1.5
  advance(30,[{side:1,anchor:b.rest.slice(b.tip,b.tip+3),target}])
  assert.ok(x[right+1]>start[right+1]+.4)
  advance(p.hz)
  assert.ok(Math.abs(x[right+1]-start[right+1])<.03)
  model.update(true,[{side:1,center:point,normal:[0,0,1],radius:1,pressure:.5,finger:0}])
  assert.ok(x[right+2]<start[right+2]-.4)
  model.update(false)
  assert.ok(Math.abs(x[right+2]-start[right+2])<.03)
})
