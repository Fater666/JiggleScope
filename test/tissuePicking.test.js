import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,Raycaster,Vector3} from 'three'
import {materialSide,garmentSide} from '../src/studio.js'
import {controls,nearestTissue} from '../src/control.js'
import {nativeSets,nativeTorso} from '../src/nativeTorso.js'

function surface(x,z,restX){
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute([x-1,-1,z,x+1,-1,z,x,1,z],3))
  geo.setAttribute('original',new Float32BufferAttribute([restX,-1,0,restX,-1,0,restX,1,0],3))
  return new Mesh(geo)
}
function body(side,x){
  return {form:{side},x:[x,0,10,x,0,12],skin:[1,0,0,1],weight:[1,0,0,1]}
}

test('the nearest skin triangle owns the grip even behind a bridging garment',()=>{
  for(const side of [-1,1]){
    const x=-2*side
    const skin=surface(x,10,side*4),garment=surface(x,11,-side*4)
    const ray=new Raycaster(new Vector3(x,0,24),new Vector3(0,0,-1))
    const hit=ray.intersectObject(skin,false)[0]
    assert.ok(ray.intersectObject(garment,false)[0].distance<hit.distance)
    assert.equal(materialSide(hit),side)
    const native=new Float32Array([side*3,-1,0,side*2,-1,0,side*4,1,0])
    hit.side=materialSide(hit,native)
    const own=body(side,x+.3),opposite=body(-side,x)
    assert.equal(nearestTissue(hit,[own,opposite]).body,own)
    assert.equal(nearestTissue(hit,[opposite,own]).body,own)
    assert.equal(garmentSide({drape:{layer:{geo:garment.geometry}},index:0}),-side)
    assert.equal(garmentSide({drape:{geo:skin.geometry},index:2,patch:true}),side)
  }
})

test('a straddling face uses barycentric material coordinates and a neutral seam falls back to proximity',()=>{
  const mesh=surface(2,10,0),rest=new Float32Array([-2,0,0,2,0,0,0,0,0])
  const sideAt=x=>materialSide(new Raycaster(new Vector3(x,0,20),new Vector3(0,0,-1)).intersectObject(mesh,false)[0],rest)
  assert.equal(sideAt(1.7),-1)
  assert.equal(sideAt(2.3),1)
  assert.equal(sideAt(2),0)
  const a=body(-1,2),b=body(1,3)
  const hit={point:new Vector3(2,0,10),side:0}
  assert.equal(nearestTissue(hit,[a,b]).side,-1)
  a.weight[0]=0
  assert.equal(nearestTissue(hit,[a,b]).side,1)
  b.x[0]=b.x[3]=12
  assert.equal(nearestTissue({...hit,side:1},[a,b]),undefined)
})

test('native identifiers retain their authored side through the large Aofie morph',()=>{
  const source=nativeTorso('aofie',750)
  const owners=new Map()
  for(const s of nativeSets)for(const id of [s.target,s.anchor,...s.influence]){
    if(owners.has(id))assert.equal(owners.get(id),s.side)
    owners.set(id,s.side)
  }
  assert.equal(owners.size,486)
  let crossed=0
  for(const [id,side] of owners){
    if(side*source.original[id*3]>=0)continue
    crossed++
    const hit={face:{a:id,b:id,c:id},barycoord:new Vector3(1,0,0)}
    assert.equal(materialSide(hit,source.neutral),side)
  }
  assert.ok(crossed>0)
})

test('grabs, hand pads and replay stay attached to their original side after a deep push',t=>{
  const prior=globalThis.document
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document})
  const classList={toggle(){},contains(name){return name==='compact'}}
  globalThis.document={body:{classList},getElementById:()=>({classList,setAttribute(){}}),querySelectorAll:()=>[]}
  const canvas={style:{},setPointerCapture(){}}
  const point=new Vector3(-3,0,-.5)
  const studio={root:new Group(),hit:()=>({side:1,attached:true,point,normal:new Vector3(0,0,1)}),
    planePoint:()=>new Vector3(-7,0,-.5)}
  const bodies=[-1,1].map(side=>({
    ...body(side,-3),rest:[side*6,0,10,side*6,0,12],slide:[0,0,0],form:{side,r:7,h:7},
    x:[-3,0,-.5,-3,0,1],sets:[{},{}]
  }))
  const p={radius:4.5,push:0,curl:85,pressure:70,handOpacity:60}
  const c=controls(studio,canvas,p,{bodies,lower:[]},()=>{})
  const down={pointerId:1,button:0,pointerType:'mouse',clientX:200,clientY:100}
  c.choose('grab')
  canvas.onpointerdown(down)
  canvas.onpointermove({...down,clientX:140})
  const [contact]=c.contacts(1/120)
  assert.equal(contact.side,1)
  assert.deepEqual(contact.anchor,[6,0,10])
  assert.equal(contact.target[0],-7)
  c.choose('hand')
  canvas.onpointerdown(down)
  canvas.onpointermove({...down,clientX:140})
  c.contacts(.2)
  const frame=c.snapshot()
  assert.equal(frame.side,1)
  assert.ok(frame.point[0]<0)
  c.clear()
  c.replay(frame)
  assert.ok(c.pads.length>0&&c.pads.every(pad=>pad.side===1))
})
