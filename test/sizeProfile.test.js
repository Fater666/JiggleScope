import test from 'node:test'
import assert from 'node:assert/strict'
import {aofieStart,studyStart as start,ranges} from '../src/settings.js'
import {scaleSurface,growthFor} from '../src/sizeProfile.js'
import {createAofieAsset} from '../src/aofieAsset.js'
import {torsoReference} from '../src/studyAsset.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {VamTissue} from '../src/vamTissue.js'
import {shape,Tissue,tissueMass} from '../src/physics.js'
import {AOFIE_Y,prepareAofie} from '../src/aofieBinding.js'
import {readConfiguration,configurationLink} from '../src/share.js'

function closedVolume(x,tri){
  let value=0
  for(let f=0;f<tri.length;f+=3){
    const i=3*tri[f],j=3*tri[f+1],k=3*tri[f+2]
    value+=x[i]*(x[j+1]*x[k+2]-x[j+2]*x[k+1])+x[i+1]*(x[j+2]*x[k]-x[j]*x[k+2])+x[i+2]*(x[j]*x[k+1]-x[j+1]*x[k])
  }
  return Math.abs(value)/6
}
test('Aofie study material and full size range survive links and preserve old clothing defaults',()=>{
  assert.equal(ranges.breastSize[3],750)
  assert.ok(!start.cloth&&!start.pasties)
  assert.equal(aofieStart.cloth,true)
  for(const cloth of [false,true])for(const breastSize of [55,100,150,300,750]){
    const p={...start,breastSize,cloth}
    const link=configurationLink(p,'file:///lab.html')
    const copy=readConfiguration(new URL(link).hash)
    assert.equal(copy.breastSize,breastSize)
    assert.equal(copy.cloth,cloth)
  }
  assert.equal(readConfiguration('#jl=1&breastSize=751'),null)
})

test('growth remains monotone through 750% without a projection plateau',()=>{
  const source=createAofieAsset(),asset=torsoReference(source,false)
  const x=asset.rest.slice(),index=asset.indices
  for(let i=1;i<x.length;i+=3)x[i]+=AOFIE_Y
  // Geometric estimate from the change of a closed mesh relative to a
  // flattened chest surface. It is not a clinical volume measurement.
  const flat=x.slice(),smooth=t=>t<0?0:t>1?1:t*t*(3-2*t)
  for(let i=0;i<x.length;i+=3){
    const d=Math.max(0,x[i+2]-8),y=x[i+1]
    flat[i+2]-=smooth((y+4)/5)*smooth((20-y)/7)*(d<2?d*d/4:d-1)
  }
  const base=closedVolume(flat,index),initial=closedVolume(x,index)-base
  let last=0,prior=0,oldMax=0
  for(const size of [55,75,100,125,150,200,300,400,500,600,750]){
    const v=scaleSurface(x.slice(),growthFor(size))
    const volume=(closedVolume(v,index)-base)/initial
    assert.ok(Math.abs(volume-size/100)<.04,'volume '+size+'% '+volume)
    assert.ok(volume>last&&v[asset.probes[1]*3+2]>prior)
    if(size===150)oldMax=volume
    last=volume;prior=v[asset.probes[1]*3+2]
  }
  console.log('Estimated volume at new / previous maximum',last/oldMax)
  assert.ok(last>=5*oldMax)
  source.dispose()
})

test('study rest, contact targets and anchors resize together on both bindings',()=>{
  const source=createAofieAsset(),asset=torsoReference(source,false)
  for(const breastSize of [55,100,150,400,750]){
    const p={...start,breastSize}
    const bodies=[-1,1].map(s=>new VamTissue(p,s,asset))
    const {positions:v}=prepareVamSurface(asset,bodies,p)
    for(const b of bodies){
      for(let i=0;i<111;i++)for(let k=0;k<3;k++){
        assert.ok(Math.abs(b.rest[i*3+k]-v[3*b.sets[i].target+k])<1e-5)
        assert.ok(Math.abs(b.anchorRest[i*3+k]-v[3*b.sets[i].anchor+k])<1e-5)
      }
    }
    const grid=[-1,1].map(s=>new Tissue(p,s))
    const surface=prepareAofie(asset,grid,p)
    assert.ok(surface.positions.every(Number.isFinite))
    for(const b of grid){
      for(let j=0;j<144;j++)b.step(1/p.hz,p,[0,-981,0])
      assert.ok(b.x.every(Number.isFinite))
    }
    const ratio=tissueMass(p,shape(p,1))/tissueMass(start,shape(start,1))
    assert.ok(Math.abs(ratio-breastSize/100)<.00001)
  }
  source.dispose()
})
