import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Raycaster,Vector3} from 'three'
import {initial} from '../src/settings.js'
import {outfits,wear} from '../src/wardrobe.js'
import {Tissue} from '../src/physics.js'
import {createSculpture} from '../src/sculpt.js'
import {layers} from '../src/layers.js'
import {StockingDamage,stockingStyles,torsoChart} from '../src/stocking.js'
import {configurationLink,readConfiguration} from '../src/share.js'

const bodies=[-1,1].map(s=>new Tissue(initial,s))
const apex=bodies.map(b=>new Vector3().fromArray(b.rest,b.tip))
const model=createSculpture(bodies)
model.update(false)

test('torsoChart maps front, sides, back and vertical bounds cleanly',()=>{
  const [uFront,vMid]=torsoChart(0,1,10)
  assert.ok(Math.abs(uFront-.5)<1e-6)
  assert.ok(Math.abs(vMid-.5)<1e-6)
  for(const [x,y,z] of [[-15,-24,-5],[15,26,12],[0,8,-14],[0,-40,8],[0,40,8]]){
    const [u,v]=torsoChart(x,y,z)
    assert.ok(u>=0&&u<1&&v>=0&&v<=1)
  }
})

test('StockingDamage stamps openings, ladders, relief and supports undo + clear',()=>{
  const d=new StockingDamage()
  assert.equal(d.count,0)
  assert.equal(d.hasUndo,false)
  assert.equal(d.missingAt(apex[1].x,apex[1].y,apex[1].z),0)
  d.addTear(apex[1].toArray(),[0,1],20,'black')
  assert.equal(d.count,1)
  assert.equal(d.hasUndo,true)
  assert.ok(d.missingAt(apex[1].x,apex[1].y,apex[1].z)>.85)
  assert.ok(d.reliefAt(apex[1].x,apex[1].y,apex[1].z)>.1)
  assert.equal(d.missingAt(0,0,-12),0)
  // Undo restores pristine integrity map.
  assert.equal(d.undo(),true)
  assert.equal(d.count,0)
  assert.equal(d.missingAt(apex[1].x,apex[1].y,apex[1].z),0)
  assert.equal(d.reliefAt(apex[1].x,apex[1].y,apex[1].z),0)
  // Fishnet still stamps opening cleanly and clears cleanly.
  d.addTear(apex[1].toArray(),[1,0],20,'fishnet')
  assert.equal(d.count,1)
  assert.ok(d.missingAt(apex[1].x,apex[1].y,apex[1].z)>.85)
  d.clear()
  assert.equal(d.count,0)
  d.dispose()
})

test('sheer bodystocking bridges cleavage, rips past elastic threshold, exposes pasties, and repairs cleanly',()=>{
  const root=new Group()
  const clothing=layers(root,{tint:{value:new Vector3(.09,.09,.1)},heat:{value:0},hem:{value:-3.6},apex:{value:apex},
    ambient:{value:1},lightDir:{value:new Vector3(0,.5,1)},lightColor:{value:new Vector3(1,1,1)}})
  const p={...initial,pasties:'heart',peeled:0}
  wear(p,'stocking')
  let t=0
  clothing.update(model.geo,outfits.stocking,p,[0,0],t+=1/60,[0,-981,0])
  const mesh=root.children[1]
  assert.ok(mesh.visible)
  assert.equal(mesh.material.transparent,true)
  assert.equal(mesh.material.name,'Sheer Bodystocking')

  // Verify taut elastic bridging lifts the sternum midline slightly above raw skin.
  const pos=mesh.geometry.attributes.position,orig=mesh.geometry.attributes.original
  let bridged=0
  for(let i=0;i<orig.count;i++){
    if(Math.abs(orig.getX(i))<1.5&&Math.abs(orig.getY(i)-apex[1].y)<2&&orig.getZ(i)>5){
      if(pos.getZ(i)>orig.getZ(i)+.3)bridged++
    }
  }
  assert.ok(bridged>0,'expected elastic cleavage bridge across the sternum valley')

  const ray=new Raycaster(new Vector3(apex[1].x,apex[1].y,60),new Vector3(0,0,-1))
  const hit=clothing.pick(ray)
  assert.ok(hit&&!hit.patch)

  // Gentle pull stretches elastically without tearing.
  const grip=hit.drape.grab(hit.index,false)
  grip.delta=[0,0,2.5]
  for(let i=0;i<5;i++)clothing.update(model.geo,outfits.stocking,p,[0,0],t+=1/60,[0,-981,0],grip)
  assert.equal(clothing.tearCount,0)
  assert.ok(!grip.torn)

  // Hard pull past elastic limit rips the stocking open.
  grip.delta=[0,2.5,6.8]
  clothing.update(model.geo,outfits.stocking,p,[0,0],t+=1/60,[0,-981,0],grip)
  assert.equal(clothing.tearCount,1)
  assert.equal(grip.torn,true)

  // Picking inside the torn opening reaches the pastie underneath.
  const through=clothing.pick(ray,p)
  assert.ok(through?.patch&&through.action?.kind==='peel')

  // Undo & repair restore intact nylon.
  assert.equal(clothing.undoTear(),true)
  assert.equal(clothing.tearCount,0)
  const restored=clothing.pick(ray,p)
  assert.ok(restored&&!restored.patch)
})

test('stocking parameters round-trip cleanly through configuration links',()=>{
  const base='https://example.org/lab/'
  for(const stockingStyle of Object.keys(stockingStyles)){
    const p={...initial,fit:0,peeled:0,cloth:true,garment:'stocking',tint:'#18171e',
      stockingStyle,stockingDenier:35,stockingElastic:75,stockingTear:false}
    const hash=new URL(configurationLink(p,base)).hash
    assert.deepEqual(readConfiguration(hash),p)
  }
  assert.equal(readConfiguration('#jl=1&stockingStyle=invalid'),null)
  assert.equal(readConfiguration('#jl=1&stockingDenier=7'),null)
  assert.equal(readConfiguration('#jl=1&stockingDenier=61'),null)
  assert.equal(readConfiguration('#jl=1&stockingElastic=19'),null)
  assert.equal(readConfiguration('#jl=1&stockingElastic=96'),null)
  assert.equal(readConfiguration('#jl=1&stockingTear=maybe'),null)
})
