// Same two tangent contacts and marker paths at every comparison.
import {milkStudy,milkProfile} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts,frontPress} from '../src/breastContact.js'
import {measures} from './pressure-metrics.mjs'
import {TorsoFrame} from '../src/motion.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'
import {Object3D,Quaternion} from 'three'
import {positionRig} from '../src/hips.js'
export function pressureTrace(mode,options={},cycles=5){
  const p=milkProfile({...milkStudy,...options,mode}),a=nativeTorso(p.figure,p.breastSize,p)
  const bs=[-1,1].map(s=>new VamTissue(p,s,a)),dt=1/p.hz
  const x=a.rest.slice(),measure=measures(a,a.rest),raw=measure(a.original),ref=measure(a.rest)
  const rig=new Object3D(),q=new Quaternion(),f=new TorsoFrame(),pose=new Float64Array(6)
  const clip=torsoClips[mode]
  const orient=t=>{
    if(clip)sampleTorso(mode,t,pose)
    positionRig(rig,null,pose,q,p)
    return f.sample(rig.matrix,dt,p)
  }
  for(let n=-2;n<=0;n++)orient(n*dt)
  const hold=new TorsoFrame().sample(rig.matrix,dt,p)
  hold.settling=true
  const update=()=>{
    for(const id of a.ids)for(let i=id*3;i<id*3+3;i++)
      x[i]=a.rest[i]+bs[0].protect.offsets[i]+bs[1].protect.offsets[i]
    const v=measure(x)
    return {...v,ratio:v.volumeMl/ref.volumeMl,axial:bs[1].joint.state[2],spread:bs[1].spread,impact:bs[1].impact,guard:bs[1].joint.protected}
  }
  for(let n=0;n<Math.ceil(.8*p.hz);n++)stepBreasts(bs,dt,p,hold.drive,[],hold)
  const initial=update()
  for(let i=0;!clip&&i<Math.round(.2*p.hz);i++)stepBreasts(bs,dt,p,hold.drive)
  const start=update(),rows=[]
  const contacts=bs.map(b=>({side:b.form.side,ball:[0,1,2].map(j=>b.x[b.tip+j]+b.normal[b.tip+j]*(p.radius-2.6))}))
  for(let i=1;i<=Math.round((clip?cycles*clip.duration:2)*p.hz);i++){
    const rot=orient(i*dt)
    const input=mode==='frontPress'?frontPress(bs,2*Math.PI*((i*dt/clip.duration)%1),p.radius,clip.depth):
      mode==='press'&&i<=.4*p.hz?contacts:[]
    stepBreasts(bs,dt,p,rot.drive,input,rot)
    rows.push(update())
  }
  return {ref,raw,initial,start,rows}
}
export function summarize(mode,options,cycles){
  const {ref,raw,start,rows}=pressureTrace(mode,options,cycles)
  const min=rows.reduce((a,b)=>a.ratio<b.ratio?a:b)
  const max=rows.reduce((a,b)=>a.ratio>b.ratio?a:b)
  const summary=v=>[v.volumeMl,v.crownWidth,v.width,v.peakHeight,v.ratio,v.axial,v.spread,v.impact].map(x=>x==null?null:+x.toFixed(3))
  return {mode,ref:summary(ref),start:summary(start),min:summary(min),max:summary(max),step12:summary(rows[11]),end:summary(rows.at(-1)),
    guarded:rows.filter(x=>x.guard).length,turned:Math.max(...rows.map(x=>x.turned))}
}
if(import.meta.main)for(const mode of (process.argv[2]||'press,milk,takeoff,supine,sample').split(','))
  console.log(JSON.stringify(summarize(mode,JSON.parse(process.argv[3]||'{}'),+(process.argv[4]||5))))
