import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion,Vector3} from 'three'
import {nativeTorso} from '../src/nativeTorso.js'
import {displayFilter} from '../src/nativeView.js'
import {galleryStart} from '../src/settings.js'
import {softnessValues} from '../src/softness.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {chestInspection} from '../tools/native-inspection.mjs'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {AOFIE_Y} from '../src/aofieBinding.js'
import {createAofiePosture} from '../src/aofiePosture.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'
import {createChecker} from '../tools/triangle-check.mjs'

const loose={quickness:-100,excursion:135,rotationDamping:40,depthDamping:40}

// Crossing X=0 is permitted. Check for actual intersections on both meshes,
// preserving the position of the shared sternum throughout the release.
function checkRelease(figure,mode,hz,settings){
  const p={...galleryStart,figure,mode,hz,breastSize:750,garment:'fitted',
    compression:37,...softnessValues(200),jointSoftness:200,skinSoftness:200,...settings}
  const ref=nativeTorso(figure,p.breastSize)
  const bodies=[-1,1].map(side=>new VamTissue(p,side,ref))
  const model=createSculpture(bodies,prepareVamSurface(ref,bodies,p))
  const posture=createAofiePosture(ref,AOFIE_Y),filter=displayFilter(ref)
  const check=createChecker(ref.indices,ref.rest)
  check.select(Uint8Array.from(ref.attach,w=>+(w>0)))
  const sternum=chestInspection(ref,model.geo.attributes.original.array)
  const dt=1/hz,n=Math.round(torsoClips[mode].duration/dt)
  const frame=new TorsoFrame(),root=new Object3D(),pose=new Float64Array(6),turn=new Quaternion()
  function orient(i){
    sampleTorso(mode,i*dt,pose)
    positionRig(root,null,pose,turn,p)
    return frame.sample(root.matrix,dt,p)
  }
  for(let i=-2;i<=0;i++)orient(i)
  const g=new TorsoFrame().sample(root.matrix,dt,p).drive
  for(let i=0;i<Math.ceil(.8*hz);i++)stepBreasts(bodies,dt,p,g)
  for(let i=1;i<=2*n;i++){
    const inertia=orient(i)
    stepBreasts(bodies,dt,p,inertia.drive,[],inertia)
  }
  function inspect(step){
    model.update(step%2===0)
    const x=model.geo.attributes.position.array.slice()
    posture(x,mode,4*Math.PI)
    for(const b of bodies)for(const [k,s] of b.sets.entries()){
      for(let j=0;j<3;j++)if(Math.abs(b.x[3*k+j]-x[3*s.target+j])>1e-5){
        assert.fail(figure+' detached target '+s.target+' on step '+step)
      }
    }
    for(const surface of ['control','display']){
      if(surface==='display')filter(x)
      sternum.observe(x,surface==='display')
      assert.ok(sternum.metrics.sternumDriftCm<1e-5)
      assert.deepEqual(check.test(x),[],figure+' '+surface+' '+step)
    }
    return x
  }
  try{
    const probe=bodies[1],tip=probe.tip
    const origin=new Vector3().fromArray(inspect(0),3*probe.sets[tip/3].target)
    const normal=new Vector3().fromArray(probe.normal,tip)
    const ball=origin.addScaledVector(normal,p.radius-1.5-p.push-.025*p.pressure).toArray()
    for(let i=1;i<=85;i++){
      stepBreasts(bodies,dt,p,g,i<=25?[{ball}]:[])
      inspect(i)
    }
  }finally{
    model.geo.dispose()
  }
}

test('extended softness preserves the sternum and prevents intersections during release',()=>{
  for(const figure of ['olympia','lorraine'])checkRelease(figure,'sample',120,{...loose,cloth:true})
})

test('the displayed surface stays clear inside tight folds at 240 Hz',()=>{
  checkRelease('aofie','takeoff',240,{})
  checkRelease('aofie','sample',240,loose)
})
