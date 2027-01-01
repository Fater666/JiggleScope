// Use the existing model and motion clock in both runs. The independent
// triangle measures below never feed positions back into either solver.
import {Object3D,Quaternion} from 'three'
import {milkProfile,milkStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {releasePerson} from '../src/personRig.js'
import {stepBreasts,frontPress} from '../src/breastContact.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {measures} from './pressure-metrics.mjs'
import {testRuntime} from './physx/node-runtime.mjs'
import {createChecker} from './triangle-check.mjs'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {createVamSmoother} from '../src/vamWriteback.js'
import {displayFilter} from '../src/nativeView.js'
import {nativeArray} from '../src/nativeTorsoData.js'
import {writeFileSync} from 'node:fs'

export function runStudy(engine,mode,options={},cycles=3,trace=null,check=false){
 const p=milkProfile({...milkStudy,engine,mode,...options})
 const a=nativeTorso(p.figure,p.breastSize,p),dt=1/p.hz
 const bodies=[-1,1].map(s=>new VamTissue(p,s,a))
 const model=createSculpture(bodies,prepareVamSurface(a,bodies,p))
 const rest=model.geo.attributes.original.array
 const metric=measures(a,rest),v0=metric(rest)
 const clip=torsoClips[mode],frame=new TorsoFrame(),root=new Object3D(),q=new Quaternion(),pose=new Float64Array(6)
 const checker=check?createChecker(a.indices,a.neutral):null
 const filter=!check?null:engine==='physx'?createVamSmoother(a,nativeArray('poly_flat'),nativeArray('poly_sizes'),a.smoothPasses):displayFilter(a)
 const mask=new Uint8Array(rest.length/3)
 for(const s of a.sets)for(const id of [s.target,s.anchor,...s.influence])mask[id]=1
 if(checker)checker.select(mask)
 const orient=t=>{
   if(clip)sampleTorso(mode,t,pose)
   for(let k=0;k<3;k++)pose[k]*=p.amplitude/100
   positionRig(root,null,pose,q,p)
   return frame.sample(root.matrix,dt,p)
 }
 for(let i=-2;i<=0;i++)orient(i*dt)
 const hold=new TorsoFrame().sample(root.matrix,dt,p)
 hold.settling=true
 for(let i=0;i<Math.ceil(.8*p.hz);i++)stepBreasts(bodies,dt,p,hold.drive,[],hold)
 const rows=[]
 let guards=0,crossings=0,shown=0,inspected=0,maxNode=0,peakForce=0,excess=0
 const duration=clip?.duration??1
 try{
  for(let i=1;i<=Math.floor(cycles*duration/dt+1e-7);i++){
   const time=i*dt,rot=orient(time),phase=time/duration%1
   const force=mode==='frontPress'?frontPress(bodies,2*Math.PI*phase,p.radius,clip.depth*p.amplitude/100):[]
   stepBreasts(bodies,dt,p,rot.drive,force,rot)
   const b=bodies[1]
   model.update(false)
   const v=model.geo.attributes.position.array
   if(!b.x.every(Number.isFinite)||!v.every(Number.isFinite))throw Error('Diverged at '+i)
   const m=metric(v)
   const row={time,phase,width:m.width,volume:m.volumeMl,percent:100*m.volumeMl/v0.volumeMl,
     y:m.tipY,z:m.tipHeight,peak:m.peakHeight,axial:b.joint.state[2],impact:b.impact,back:b.px?.force.length()??0}
   if(trace)trace(row,v)
   if(time<=(cycles-1)*duration+1e-8)continue
   if(checker&&i%3===0){
     inspected++
     crossings+=+(checker.test(v).length>0)
     shown+=+(checker.test(filter(v.slice())).length>0)
   }
   rows.push(row)
   if(b.joint.protected)guards++
   for(const half of bodies){
    if(half.px)peakForce=Math.max(peakForce,half.px.force.length())
    for(let j=0;j<half.x.length;j+=3){
      const d=Math.hypot(half.delta[j],half.delta[j+1],half.delta[j+2])
      maxNode=Math.max(maxNode,d)
      excess=Math.max(excess,d-half.limit[j])
    }
   }
  }
 }finally{model.geo.dispose();releasePerson(bodies)}
 const ranges=k=>[Math.min,Math.max].map(fn=>+fn(...rows.map(v=>v[k])).toFixed(3))
 return {engine,mode,samples:rows.length,width:ranges('width'),volumePct:ranges('percent'),y:ranges('y'),z:ranges('z'),
   axial:ranges('axial'),impact:ranges('impact'),peakForce:+peakForce.toFixed(3),maxNode:+maxNode.toFixed(3),
   overshoot:+excess.toFixed(3),guards,inspected,crossings,shown}
}
if(import.meta.main){
 globalThis.jigglePhysX=await testRuntime()
 const csv=['engine,mode,time_s,phase,width_cm,patch_cm3,relative_pct,tip_y_cm,tip_z_cm,peak_cm,axial_cm,impact,back_N_left']
 for(const mode of ['rest','frontPress','milk','supine','takeoff','sample'])for(const engine of ['physx','lab']){
   const summary=runStudy(engine,mode,{},3,row=>csv.push([engine,mode,...Object.values(row).map(v=>v.toFixed(6))].join(',')),true)
   console.log(JSON.stringify(summary))
 }
 if(process.argv[2])writeFileSync(process.argv[2],csv.join('\n')+'\n')
}
