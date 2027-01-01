import test from 'node:test'
import assert from 'node:assert/strict'
import {nativeArray} from '../src/nativeTorsoData.js'
import {nativeTorso,nativeShape,nativeSets} from '../src/nativeTorso.js'
import {nativeView,displayFilter} from '../src/nativeView.js'
import {figureKeys} from '../src/figureLibrary.js'
import {galleryStart} from '../src/settings.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {createChecker} from '../tools/triangle-check.mjs'
import {createVamOverlay} from '../src/vamOverlay.js'
import {Group} from 'three'

const sets=nativeSets,ids=new Set(nativeArray('ids'))
const soft=new Set(sets.flatMap(s=>[s.target,s.anchor,...s.influence]))
const near=(x,y,e=.00001)=>assert.ok(Math.abs(x-y)<e,x+' expected '+y)
test('native control vertices, quads and sets preserve Genesis2Female identity',()=>{
  assert.equal(nativeArray('victoria').length,3*21556)
  assert.equal(ids.size,4398)
  assert.equal(nativeArray('faces').length,8610*3)
  assert.equal(nativeArray('poly_sizes').length,4308)
  assert.equal(sets.length,222)
  assert.equal(soft.size,486)
  assert.equal(sets.flatMap(s=>s.links).length,24)
  assert.deepEqual(Array.from(nativeArray('collider')),[19588,19568])
  for(const s of sets){
    assert.equal(s.target,s.sourceTarget)
    assert.equal(s.anchor,s.sourceAnchor)
    assert.deepEqual(s.influence,s.sourceInfluence)
  }
  const delta=nativeArray('size'),changed=new Set()
  for(let j=0;j<delta.length;j++)if(delta[j])changed.add(Math.floor(j/3))
  assert.equal(changed.size,1854)
  assert.equal([...changed].filter(k=>ids.has(k)).length,1541)
  for(const i of soft)assert.ok(ids.has(i)&&changed.has(i))
  near(nativeTorso('victoria').radius,3.778286)
  const smoothed=displayFilter(nativeTorso('victoria'))(nativeShape('victoria',100))
  ;[10.16631792,138.88845536,8.94583082].forEach((v,i)=>near(smoothed[8935*3+i],v))
})
test('the size slider applies only the native XYZ channel, including all four edges',()=>{
  const delta=nativeArray('size')
  const B=sets.filter(s=>s.group===1&&s.side===1).map(s=>3*s.target)
  for(const key of figureKeys){
    const r=nativeArray(key),copy=r.slice()
    assert.deepEqual(nativeShape(key,100),r)
    let lastWidth=0,lastHeight=0
    for(const p of [100,150,300,500,750]){
      const v=nativeShape(key,p)
      for(let i=0;i<v.length;i++)if(v[i]!==Math.fround(r[i]+delta[i]*((p-100)/650)))assert.fail(key+' '+p+' '+i)
      if(key!=='victoria')continue
      const span=k=>Math.max(...B.map(i=>v[i+k]))-Math.min(...B.map(i=>v[i+k]))
      assert.ok(span(0)>lastWidth&&span(1)>lastHeight)
      lastWidth=span(0);lastHeight=span(1)
      if(p===750){
        assert.ok(Math.min(...B.map(i=>v[i+1]))<Math.min(...B.map(i=>r[i+1]))-2)
        assert.ok(Math.max(...B.map(i=>v[i+1]))>Math.max(...B.map(i=>r[i+1]))+.5)
        assert.ok(lastWidth>14.38&&lastHeight>18.77)
      }
    }
    assert.deepEqual(r,copy)
  }
})
test('a shared equilibrium, collision radius and moving target surface for all presets',()=>{
  const checker=createChecker(nativeArray('faces'),nativeArray('victoria'))
  checker.select(new Uint8Array(21556).fill(1))
  for(const key of figureKeys)for(const breastSize of [100,750]){
    const source=nativeTorso(key,breastSize),copy=source.original.slice()
    const p={...galleryStart,figure:key,breastSize}
    const pair=[-1,1].map(s=>new VamTissue(p,s,source))
    const surface=prepareVamSurface(source,pair,p)
    for(const id of soft)assert.equal(source.shoulder[id],0)
    for(const b of pair){
      assert.equal(b.count,111)
      for(const [n,s] of b.sets.entries()){
        for(let j=0;j<3;j++){
          near(b.rest[n*3+j],surface.positions[3*s.target+j])
          near(b.anchorRest[n*3+j],surface.positions[3*s.anchor+j])
          near(b.normal[n*3+j],source.normals[3*s.target+j])
        }
        near(b.colliderRadius[n*3],s.group===3?.7:s.size*source.radius)
      }
    }
    const view=createSculpture(pair,surface)
    for(const b of pair)for(let k=0;k<96;k++)b.step(1/120,p,[0,0,981])
    view.update(false)
    const positions=view.geo.attributes.position.array
    assert.deepEqual(checker.test(positions),[],key+' control '+breastSize)
    for(const b of pair)for(const [i,s] of b.sets.entries()){
      for(let j=0;j<3;j++)near(positions[3*s.target+j],b.x[i*3+j])
    }
    const display=nativeView(source)
    display.positions.set(positions)
    display.sync(false)
    assert.deepEqual(checker.test(display.positions),[],key+' display '+breastSize)
    const overlay=createVamOverlay(new Group(),nativeSets)
    overlay.update(pair,display.geometry,true,{anchors:true,influences:true})
    const dots=overlay.group.getObjectByName('VaM targets').geometry.attributes.position.array
    for(const [i,s] of sets.entries())for(let j=0;j<3;j++)near(dots[i*3+j],display.positions[3*s.target+j])
    assert.deepEqual(source.original,copy)
    overlay.dispose();display.dispose();view.geo.dispose()
  }
})
test('native press and recovery are measurable without detaching a target',()=>{
  for(const breastSize of [55,100,750]){
    const p={...galleryStart,breastSize},b=new VamTissue(p,1,nativeTorso('victoria',breastSize))
    const g=[0,0,981],i=b.tip,advance=(n,c)=>{while(n-->0)b.step(1/120,p,g,c)}
    advance(96)
    const ball=b.x.slice(i,i+3),z=ball[2]
    ball[2]+=1.375
    advance(25,[{ball}])
    assert.ok(z-b.x[i+2]>1)
    advance(150)
    near(b.x[i+2],z,.02)
  }
})
