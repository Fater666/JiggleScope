// node tools/measure-stroke.mjs [victoria,aofie] [supine,takeoff,jump]
// Positive local Y is headward. Positive local Z is away from the chest.
// World-up is the same relative displacement projected onto world Y.
import {Object3D,Quaternion} from 'three'
import {TorsoPlayer,torsoClips} from '../src/torsoClips.js'
import {TorsoFrame,advancePose} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {supineStudy,nativeProfile} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts} from '../src/breastContact.js'
import {wear} from '../src/wardrobe.js'

export function measureStroke(p,cycles=5){
  const {mode,figure,breastSize,hz,speed}=p,clip=torsoClips[mode]
  if(!clip&&mode!=='jump')throw Error('Select a torso clip or jump')
  const source=nativeTorso(figure,breastSize,p),dt=1/hz,turn=new Quaternion()
  const pair=()=>[-1,1].map(side=>new VamTissue(p,side,source))
  const bodies=pair(),probe=bodies[1],i=probe.tip
  const rig=new Object3D(),player=new TorsoPlayer(),frame=new TorsoFrame()
  const pose=new Float64Array(6),v=pose.slice(),manual=pose.slice(),transition={}
  const orient=()=>{
    positionRig(rig,null,pose,turn,p)
    return frame.sample(rig.matrix,dt,p)
  }
  const settle=(bodies,seconds)=>{
    const hold=new TorsoFrame().sample(rig.matrix,dt,p)
    hold.settling=true
    for(let n=0;n<Math.ceil(seconds*hz);n++)stepBreasts(bodies,dt,p,hold.drive,[],hold)
  }
  if(clip){
    player.start(p,manual,pose,false)
    for(let t=-2;t<=0;t++){player.read(mode,t*dt*speed,pose);orient()}
  }else orient()
  settle(bodies,.8)
  const reference=pair()
  settle(reference,3)
  const rest=reference[1].x.slice(i,i+3)
  const steps=Math.round((clip?clip.duration:2/p.freq)*hz/speed)
  let upper=-Infinity,lower=Infinity,away=-Infinity,inward=Infinity,worldUp=-Infinity
  let high=0,low=0,upHits=0,downHits=0,depthHits=0,guarded=0,local=0
  let phase=0
  for(let t=0;t<cycles*steps;t++){
    if(clip)phase=player.advance(p,manual,dt,pose)
    else{
      phase+=Math.PI*2*dt*p.freq*speed
      advancePose(phase,p,manual,dt,pose,v,transition)
    }
    const rot=orient()
    stepBreasts(bodies,dt,p,rot.drive,[],rot)
    if(t<(cycles-1)*steps)continue
    const b=probe,j=b.joint,m=rig.matrix.elements
    const dx=b.x[i]-rest[0],dy=b.x[i+1]-rest[1],dz=b.x[i+2]-rest[2]
    upper=Math.max(upper,dy);lower=Math.min(lower,dy)
    away=Math.max(away,dz);inward=Math.min(inward,dz)
    worldUp=Math.max(worldUp,m[1]*dx+m[5]*dy+m[9]*dz)
    high=Math.max(high,j.state[1]);low=Math.min(low,j.state[1])
    upHits+=Number(!!(j.stopMask&2))
    downHits+=Number(!!(j.stopMask&8))
    depthHits+=Number(!!(j.stopMask&4))
    guarded+=Number(j.protected)
    local+=Number(j.redistributed)
  }
  return {upper,lower,away,inward,worldUp,high:high*180/Math.PI,low:low*180/Math.PI,
    upHits,downHits,depthHits,guarded,local,steps}
}

if(import.meta.main){
  const profiles={unchanged:{},spring:{spring:22},damper:{damper:.25},
    inOut:{positionSpringZ:350,positionDamperZ:3},target:{targetRotationX:10}}
  const options=JSON.parse(process.env.SETTINGS||'{}')
  for(const figure of (process.argv[2]||'victoria,aofie').split(',')){
    for(const mode of (process.argv[3]||'supine,takeoff,jump').split(',')){
      for(const [profile,override] of Object.entries(profiles)){
        const p=nativeProfile({...supineStudy,figure,mode,freq:mode==='jump'?1.25:supineStudy.freq})
        if(process.env.GARMENT)wear(p,process.env.GARMENT)
        Object.assign(p.BreastControl,override,options)
        const result=measureStroke(p)
        const rounded=Object.fromEntries(Object.entries(result).map(([k,v])=>[k,+v.toFixed(4)]))
        console.log(JSON.stringify({figure,mode,profile,...rounded}))
      }
    }
  }
}
