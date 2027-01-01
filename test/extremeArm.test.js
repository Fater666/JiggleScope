import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion} from 'three'
import {nativeTorso} from '../src/nativeTorso.js'
import {jumpStudy} from '../src/settings.js'
import {softnessValues} from '../src/softness.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {TorsoPlayer} from '../src/torsoClips.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {AOFIE_Y} from '../src/aofieBinding.js'
import {createAofiePosture} from '../src/aofiePosture.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {createChecker} from '../tools/triangle-check.mjs'

function takeoff(figure,overrides,inspect){
  const p={...jumpStudy,figure,...overrides},dt=1/p.hz
  const ref=nativeTorso(figure,750)
  const pair=[-1,1].map(side=>new VamTissue(p,side,ref))
  const view=createSculpture(pair,prepareVamSurface(ref,pair,p))
  const player=new TorsoPlayer(),frame=new TorsoFrame(),pose=new Float64Array(6),manual=pose.slice()
  const root=new Object3D(),turn=new Quaternion(),apply=createAofiePosture(ref,AOFIE_Y)
  const orient=()=>{
    positionRig(root,null,pose,turn,p)
    return frame.sample(root.matrix,dt,p)
  }
  player.start(p,manual,pose,false)
  for(let i=-2;i<=0;i++){player.read(p.mode,i*dt*p.speed,pose);orient()}
  const load=new TorsoFrame().sample(root.matrix,dt,p).drive
  for(let i=0;i<Math.ceil(.8*p.hz);i++)stepBreasts(pair,dt,p,load)
  try{
    for(let step=1;step<=62;step++){
      const phase=player.advance(p,manual,dt,pose),rotation=orient()
      stepBreasts(pair,dt,p,rotation.drive,[],rotation)
      view.update(false)
      const initial=view.geo.attributes.position.array
      const posed=initial.slice()
      apply(posed,p.mode,phase)
      inspect(ref,initial,posed,phase,step)
    }
  }finally{
    view.geo.dispose()
  }
}

test('extreme takeoff keeps both armholes open after the secondary shoulder track',()=>{
  const settings={...softnessValues(1000),jointSoftness:1000,skinSoftness:1000,
    speed:4,amplitude:500,gravity:100,gravityPull:10000,ax:100,ay:-100,az:100,
    excursion:1000,surfaceTravel:1000,mass:10,density:5000,jointMassOverride:20,surfaceMass:5000}
  for(const figure of ['victoria','olympia']){
    const source=nativeTorso(figure,750),original=source.original.slice()
    const checker=createChecker(source.indices,source.rest)
    checker.select(Uint8Array.from(source.shoulder,(w,id)=>+(w>.0001&&source.attach[id]>.0005)))
    const pinned=new Set(source.sets.flatMap(s=>[s.target,s.anchor,...s.influence]))
    takeoff(figure,settings,(_,initial,posed,phase,step)=>{
      assert.deepEqual(checker.test(posed),[],figure+' intersecting armhole at '+step)
      for(const id of pinned)for(let k=3*id;k<3*id+3;k++){
        if(posed[k]!==initial[k])assert.fail(figure+' unexpected shoulder motion at '+id)
      }
    })
    assert.deepEqual(source.original,original)
  }
})

test('ordinary shoulder animation stays unchanged through the original softness range',()=>{
  const source=nativeTorso('victoria',750)
  const legacy=createAofiePosture({...source,native:false},AOFIE_Y)
  for(const n of [0,100,200]){
    takeoff('victoria',{...softnessValues(n),jointSoftness:n,skinSoftness:n},(_,initial,posed,phase)=>{
      const expected=initial.slice()
      legacy(expected,'takeoff',phase)
      assert.deepEqual(posed,expected)
    })
  }
})
