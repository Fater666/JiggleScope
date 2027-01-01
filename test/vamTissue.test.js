import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion} from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'
import {prepareAofie} from '../src/aofieBinding.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {Tissue} from '../src/physics.js'
import {createSculpture} from '../src/sculpt.js'
import {aofieStart as p,usesVam} from '../src/settings.js'
import {readConfiguration,configurationLink} from '../src/share.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {softnessValues} from '../src/softness.js'

const asset=createAofieAsset(),g=[0,-981,0],dt=1/120
function setup(vam=true){
  const pair=[-1,1].map(s=>vam?new VamTissue(p,s,asset):new Tissue(p,s))
  const surface=(vam?prepareVamSurface:prepareAofie)(asset,pair,p)
  const view=createSculpture(pair,surface)
  for(const b of pair)for(let i=0;i<96;i++)b.step(dt,p,g)
  view.update(false)
  return {pair,view,v:view.geo.attributes.position.array}
}
function matches(pair,v){
  let maximum=0
  for(const b of pair){
    for(let n=0;n<b.sets.length;n++){
      for(let k=0;k<3;k++){
        const d=Math.abs(v[3*b.sets[n].target+k]-b.x[3*n+k])
        maximum=Math.max(maximum,d)
      }
    }
  }
  assert.ok(maximum<.00001,'target drift '+maximum)
}
test('VaM configuration is local to Aofie torso. Old preset links still select the grid',()=>{
  assert.equal(usesVam(p),true)
  assert.equal(usesVam({...p,region:'full'}),false)
  assert.equal(usesVam({...p,figure:'lab'}),false)
  assert.equal(usesVam(readConfiguration('#jl=1&figure=aofie&mode=sample')),false)
  const q=readConfiguration(new URL(configurationLink(p,'file:///test.html')).hash)
  assert.equal(usesVam(q),true)
})
test('same anatomical surface probe and sphere in both bindings, then release',()=>{
  const depths=[]
  for(const vam of [false,true]){
    const {pair,view,v}=setup(vam),b=pair[1]
    const id=asset.probes[1],i=id*3,z=v[i+2]
    const ball=[v[i],v[i+1],z+1.375]
    for(let k=0;k<25;k++)b.step(dt,p,g,[{ball,side:1,radius:4.5}])
    view.update(true)
    depths.push(10*(z-v[i+2]))
    if(vam){
      matches(pair,v)
      assert.ok(b.marker().distanceToSquared(b.marker().fromArray(b.x,b.tip))<1e-11)
      const linked=Array.from(b.edges).filter((v,i)=>i%5===3&&v===1)
      assert.equal(linked.length,12)
    }
    for(let k=0;k<120;k++)b.step(dt,p,g)
    view.update(false)
    assert.ok(Math.abs(v[i+2]-z)<.05)
  }
  console.log('Same probe on fitted skin, indentation in mm',depths.map(x=>x.toFixed(2)))
  assert.ok(depths[0]>11&&depths[0]<14)
  assert.ok(depths[1]>depths[0]*1.4&&depths[1]<32)
})

test('all six recorded motions keep every target attached, heat and ordinary skin paths',()=>{
 const {view,pair,v}=setup(),pose=new Float64Array(6),turn=new Quaternion(),root=new Object3D()
 for(const mode of Object.keys(torsoClips)){
   const frame=new TorsoFrame(),n=Math.round(torsoClips[mode].duration*120)
   const samples=[]
   for(let i=0;i<n;i++){
     sampleTorso(mode,i*dt,pose)
     positionRig(root,null,pose,turn,p)
     const inertia=frame.sample(root.matrix,dt,p)
     for(const b of pair)b.step(dt,p,inertia.drive,[],inertia)
     if(i%6===0){
       view.update(i%12===0)
       matches(pair,v)
       samples.push(pair[1].marker().y)
     }
   }
   assert.ok(Math.max(...samples)-Math.min(...samples)>.05,mode)
 }
})
test('surface nodes remain finite at low and high solver rates, including pinned grabs',()=>{
  for(const hz of [90,240])for(const feel of [0,100]){
    const b=new VamTissue(p,1,asset)
    const settings={...p,hz,iterations:hz===90?1:10,...softnessValues(feel)}
    const anchor=Array.from(b.rest.slice(b.tip,b.tip+3)),target=anchor.slice()
    target[1]+=5
    for(let i=0;i<2*hz;i++){
      b.step(1/hz,settings,g,i<hz?[{side:1,anchor,target}]:[])
      assert.ok(b.x.every(Number.isFinite))
      if(i===hz-1)assert.ok(b.x[b.tip+1]-anchor[1]>.5)
    }
    assert.ok(Math.max(...b.delta.map(Math.abs))<.15,'failed to settle at '+hz+' Hz')
  }
})
