import test from 'node:test'
import assert from 'node:assert/strict'
import {PlaneGeometry,BufferAttribute} from 'three'
import {createWorld} from 'nedo-web-sim'
import {Drape} from '../src/drape.js'
import {NedoCloth} from '../src/nedoCloth.js'
import {initial} from '../src/settings.js'
import {outfits} from '../src/wardrobe.js'

// Small enough for the upstream deterministic CPU reference, which uses
// the same pretrained network as the offline WebGPU build.
function swatch(){
  const geo=new PlaneGeometry(6,6,3,3)
  const {position,normal}=geo.attributes
  geo.setAttribute('original',position.clone())
  geo.setAttribute('tension',new BufferAttribute(new Float32Array(position.count),1))
  const d=new Drape({geo,base:position.array.slice(),normal:normal.array},outfits.sport)
  d.contact={project(){}}
  for(let i=0;i<d.rest.length;i+=3)d.anchor[i]=Number(d.rest[i+1]>2)
  d.sample()
  return d
}
const reference=options=>createWorld({...options,backend:'cpu-ref'})
const dt=1/60

test('NeDO moves rendered cloth with the CPU drive held at zero',async()=>{
  const d=swatch(),solver=new NedoCloth(reference)
  const p={...initial,folds:0}
  const {position,original}=d.layer.geo.attributes
  const rest=original.array.slice()
  await solver.start()
  function frame(gravity){
    solver.update(d,null,p,dt,[0,0,gravity])
    for(let i=0;i<2;i++)d.step(dt/2,p,[0,0,0])
    d.render(p)
    assert.ok(position.array.every(Number.isFinite))
    return position.getZ(15)
  }
  const start=frame(981)
  for(let i=0;i<6;i++)frame(981)
  assert.equal(solver.status,'ready')
  assert.equal(solver.steps,18)
  assert.ok(position.getZ(15)>start+.05)
  assert.ok(Math.abs(d.neural[2])<1e-5,'fixed top edge')
  p.taut=38
  for(let i=0;i<9;i++)frame(-981)
  assert.ok(position.getZ(15)<start-.05)
  assert.deepEqual(original.array,rest)
  const world=solver.world
  solver.update(d,null,{...p,clothSolver:'classic'},0)
  assert.equal(solver.status,'idle')
  assert.equal(solver.steps,0)
  assert.equal(d.neural,null)
  assert.ok(world.isDisposed)
})

test('a late world cannot overwrite a new garment or a replay',async()=>{
  const late=Promise.withResolvers()
  const solver=new NedoCloth(()=>late.promise)
  const waiting=solver.start()
  solver.reset()
  const old=await reference({})
  late.resolve(old)
  await waiting
  assert.ok(old.isDisposed)
  assert.equal(solver.world,null)
  const d=swatch()
  d.fit=1
  solver.update(d,null,initial,dt)
  assert.equal(solver.status,'interaction')
  d.fit=0
  solver.update(d,null,initial,dt,null,null,true)
  assert.equal(solver.status,'idle')
})

test('invalid neural positions discard the entire readback before committing',async t=>{
  const d=swatch(),solver=new NedoCloth(reference)
  const warn=t.mock.method(console,'warn',()=>{})
  await solver.start()
  solver.update(d,null,initial,dt,[0,-981,0])
  const world=solver.world
  solver.parts[0].stream.consumeLatest=out=>{out[0]=NaN;return true}
  solver.update(d,null,initial,dt,[0,-981,0])
  assert.equal(warn.mock.callCount(),1)
  assert.equal(solver.status,'fallback')
  assert.equal(d.neural,null)
  assert.ok(world.isDisposed)
  d.step(dt,initial,[0,-981,0])
  assert.ok(d.offset.every(Number.isFinite))
})
