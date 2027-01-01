// Compare the same locked preset on the two figures, at the same cadence.
// Output local D-target excursion in cm. Observe the final complete period
// by continuous phase rather than accumulating a rounded frame count.
import {Object3D,Quaternion} from 'three'
import {milkStudy,milkProfile} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {positionRig} from '../src/hips.js'
import {TorsoFrame} from '../src/motion.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'

export function measureMilk(figure,mode,cycles=10,trace=null){
  const p=milkProfile({...milkStudy,figure,mode})
  const source=nativeTorso(figure,p.breastSize,p)
  const pair=[-1,1].map(s=>new VamTissue(p,s,source))
  const duration=torsoClips[mode].duration,dt=1/p.hz
  const frame=new TorsoFrame(),root=new Object3D(),turn=new Quaternion()
  const pose=new Float64Array(6)
  const orient=t=>{
    sampleTorso(mode,t,pose)
    positionRig(root,null,pose,turn,p)
    return frame.sample(root.matrix,dt,p)
  }
  for(let i=-2;i<=0;i++)orient(i*dt)
  const settle=new TorsoFrame().sample(root.matrix,dt,p)
  settle.settling=true
  for(let i=0;i<Math.ceil(.8*p.hz);i++)stepBreasts(pair,dt,p,settle.drive,[],settle)
  const range=pair.map(()=>[[],[],[]])
  let count=0,hits=0,guard=0,maxSpeed=0
  for(let i=1;i<=Math.floor(cycles*duration/dt+1e-7);i++){
    const time=i*dt,rot=orient(time)
    stepBreasts(pair,dt,p,rot.drive,[],rot)
    for(const [index,b] of pair.entries()){
      if(!b.x.every(Number.isFinite))throw Error('Non-finite point')
      const point=b.marker().toArray()
      if(trace)trace({time,side:b.form.side,point,limit:b.joint.stopMask})
      if(time<=(cycles-1)*duration+1e-8)continue
      count++
      hits+=Number(b.joint.atLimit)
      guard+=Number(b.joint.protected)
      maxSpeed=Math.max(maxSpeed,b.marker(b.vel).length())
      point.forEach((v,ax)=>range[index][ax].push(v))
    }
  }
  const span=set=>Math.max(...set)-Math.min(...set)
  const cm=range[0].map((a,k)=>+(0.5*(span(a)+span(range[1][k]))).toFixed(3))
  return {figure,mode,hz:p.hz,cycles,samplesPerSide:count/2,cm,maxSpeedCmS:+maxSpeed.toFixed(2),hits,guard}
}
if(import.meta.main){
  for(const figure of ['sam','aofie'])for(const mode of ['milk','takeoff','supine','sample']){
    console.log(JSON.stringify(measureMilk(figure,mode)))
  }
}
