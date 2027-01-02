import test from 'node:test'
import assert from 'node:assert/strict'
import {compileKernels} from '../tools/compile-kernels.mjs'
import {createKernels} from '../src/kernels.js'
import {meshCompute,adjacency} from '../src/meshCompute.js'
import {compactSurface,gpuTimer,pixelScale} from '../src/renderBudget.js'
import {Tissue} from '../src/physics.js'
import {prepareSurface,createSculpture,smoothMesh} from '../src/sculpt.js'
import {initial} from '../src/settings.js'

test('compact surfaces and WebAssembly preserve the reference marker and displacement',async()=>{
  assert.equal(createKernels(new Uint8Array()),null)
  const fast=createKernels(await compileKernels())
  assert.ok(fast)
  const p={...initial,cloth:true}
  const pair=[-1,1].map(side=>new Tissue(p,side))
  const surface=prepareSurface(pair,true)
  assert.ok(surface.compact.positions.length<surface.positions.length*.35)
  for(const body of pair){
    for(let i=0;i<body.x.length;i++)body.x[i]+=.22*Math.sin(i*.51)
  }
  let reference
  for(const compact of [false,true]){
    const level=compact?surface.compact:surface
    const model=createSculpture(pair,surface,compact)
    const {position,normal}=model.geo.attributes
    const marks=pair.map(b=>b.marker().toArray())
    if(reference)assert.deepEqual(marks,reference)
    reference=marks
    assert.ok(level.faces.every(i=>i<position.count))
    model.update(false)
    const result=new Float32Array(position.array.length)
    assert.ok(fast.skin(result,level.positions,pair,level.bindings))
    assert.deepEqual(result,position.array)
    assert.ok(result.every(Number.isFinite))
    const expected=normal.array.slice()
    normal.array.fill(0)
    assert.ok(fast.normals(model.geo,true))
    assert.ok(normal.array.every(Number.isFinite))
    assert.equal(normal.array.length,expected.length)
  }
})

test('WebGPU smoothing uses ordered adjacency and can fall back on unavailable adapters',async()=>{
  assert.equal(await meshCompute(undefined),null)
  assert.equal(await meshCompute({requestAdapter:async()=>null}),null)
  assert.equal(await meshCompute({requestAdapter:async()=>({info:{isFallbackAdapter:true}})}),null)
  const faces=[0,1,2,2,1,3]
  const ring=adjacency(4,faces)
  assert.deepEqual(Array.from(ring),[5,6,8,10,11,1,2,3,0,1,2])
  const p={...initial,grid:4},pair=[-1,1].map(side=>new Tissue(p,side))
  const ref=prepareSurface(pair,true)
  const asyncMesh=await prepareSurface(pair,async(mesh,n)=>smoothMesh(mesh,n))
  assert.deepEqual(asyncMesh.positions,ref.positions)
  assert.deepEqual(asyncMesh.compact.faces,ref.compact.faces)
})

test('detail selection respects zoom hysteresis and explicit quality',()=>{
  assert.equal(compactSurface('fine',1.7,.65),false)
  assert.equal(compactSurface('eco',.45,1),true)
  assert.equal(compactSurface('auto',1.6,1),true)
  assert.equal(compactSurface('auto',.45,1,true),false)
  assert.equal(compactSurface('auto',1.35,1,true),true)
  assert.equal(compactSurface('auto',1.35,1,false),false)
  assert.equal(compactSurface('auto',1,.68),true)
  assert.equal(pixelScale('eco',.65),.65)
})

test('GPU timer polls without blocking, rejects disjoint samples and tolerates missing extensions',()=>{
  let ready=false,invalid=false,reads=0
  const gl={
    canvas:{addEventListener(){}},isContextLost:()=>false,
    getExtension:()=>({}),createQuery:()=>({}),beginQuery(){},endQuery(){},deleteQuery(){},
    QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,
    getQueryParameter(q,k){if(k===1)return ready;reads++;return 2700000},
    getParameter:()=>invalid
  }
  const timer=gpuTimer(gl)
  assert.ok(timer.begin(0))
  timer.end()
  assert.equal(timer.begin(50),false)
  assert.equal(reads,0)
  ready=true
  assert.ok(timer.begin(400))
  timer.end()
  assert.equal(timer.ms,2.7)
  invalid=true
  assert.ok(timer.begin(800))
  timer.end()
  assert.equal(timer.ms,null)
  assert.equal(reads,1)
  gl.getExtension=()=>null
  assert.equal(gpuTimer(gl).begin(0),false)
})
