import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {Object3D,Quaternion,Vector3} from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'
import {torsoReference} from '../src/studyAsset.js'
import {studyStart,aofieStart} from '../src/settings.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'

const asset=createAofieAsset(),plain=torsoReference(asset,false)
after(()=>asset.dispose())

function setup(breastSize){
  const p={...studyStart,breastSize}
  const pair=[-1,1].map(side=>new VamTissue(p,side,plain))
  const model=createSculpture(pair,prepareVamSurface(plain,pair,p))
  const {position,original}=model.geo.attributes
  return {pair,p,model,pos:position.array,rest:original.array}
}

test('the study motion field follows the same targets and anchors in live playback and replay',()=>{
  assert.equal(new VamTissue(aofieStart,1,torsoReference(asset,true)).motion,null)
  const {pair,p,model,pos}=setup(750)
  for(const b of pair){
    b.slide.set([b.form.side*2,-7,.9])
    b.driveSurface(p,0)
    b.x.set(b.aim)
  }
  model.update(false)
  for(const b of pair)for(const [n,s] of b.sets.entries()){
    for(let axis=0;axis<3;axis++){
      assert.ok(Math.abs(pos[3*s.target+axis]-b.x[3*n+axis])<.00001)
      assert.ok(Math.abs(pos[3*s.anchor+axis]-b.anchorPose[3*n+axis])<.00001)
    }
  }
  const expected=pos.slice()
  const frame=pair.map(b=>({x:Float32Array.from(b.x),slide:b.slide.slice()}))
  for(const b of pair)b.resetSlide()
  model.update(false)
  for(const [i,b] of pair.entries()){
    b.slide.set(frame[i].slide)
    b.x.set(frame[i].x)
  }
  model.update(true)
  let error=0
  for(let i=0;i<pos.length;i++)error=Math.max(error,Math.abs(pos[i]-expected[i]))
  assert.ok(error<.0001,'maximum replay deviation in cm '+error)
  model.geo.dispose()
})

test('takeoff leaves active triangles facing forward at small, reference and enlarged sizes',()=>{
  const mode='takeoff',dt=1/120,count=Math.round(torsoClips[mode].duration/dt)
  const pose=new Float64Array(6),turn=new Quaternion(),root=new Object3D()
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),f=plain.indices
  function normal(array,i){
    a.fromArray(array,3*f[i])
    b.fromArray(array,3*f[i+1])
    c.fromArray(array,3*f[i+2])
    return b.sub(a).cross(c.sub(a))
  }
  let previous=0
  for(const size of [55,99,100,101,150,750]){
    const {pair,p,model,pos,rest}=setup(size)
    const frame=new TorsoFrame(),reference=[]
    for(let i=0;i<f.length;i+=3){
      if(!plain.attach[f[i]]&&!plain.attach[f[i+1]]&&!plain.attach[f[i+2]])continue
      const n=normal(rest,i)
      if(n.lengthSq()>1e-10)reference.push([i,n.clone()])
    }
    for(const body of pair)for(let i=0;i<96;i++)body.step(dt,p,[0,-981,0])
    let rangeLow=Infinity,rangeHigh=-Infinity,peakError=0
    for(let tick=0;tick<2*count;tick++){
      sampleTorso(mode,tick*dt,pose)
      positionRig(root,null,pose,turn,p)
      const drive=frame.sample(root.matrix,dt,p)
      for(const body of pair)body.step(dt,p,drive.drive,[],drive)
      if(tick<count)continue
      const y=pair[1].x[pair[1].tip+1]
      rangeLow=Math.min(rangeLow,y)
      rangeHigh=Math.max(rangeHigh,y)
      if(tick%12)continue
      model.update(tick%24===0)
      for(const [i,n] of reference)if(!(normal(pos,i).dot(n)>0)){
        assert.fail('invalid triangle '+i/3+' at size '+size+', step '+tick)
      }
      for(const body of pair)for(const [j,s] of body.sets.entries()){
        for(let k=0;k<3;k++)peakError=Math.max(peakError,Math.abs(pos[3*s.target+k]-body.x[3*j+k]))
      }
    }
    assert.ok(peakError<.00001)
    const range=rangeHigh-rangeLow
    assert.ok(range>previous&&range>5,'retained motion at size '+size)
    if(size===750)assert.ok(range>15)
    previous=range
    model.geo.dispose()
  }
})
