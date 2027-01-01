import {Euler,Quaternion,Vector3} from 'three'
import {milk} from './milk.js'
import {tracks} from './torsoData.js'

export const torsoClips=Object.fromEntries(Object.entries(tracks).map(([id,{count,rate,track}])=>{
  const data=new Float32Array(Uint8Array.from(atob(track),c=>c.charCodeAt(0)).buffer)
  return [id,{count,rate,duration:count/rate,data}]
}))
// Analytic test stroke, independent of the six recorded motions. A fixed
// -90° pitch puts the chest normal along world +Y and the head along -Z.
torsoClips.supine={duration:1,halfStroke:7.5}
if(milk){
  torsoClips.milk=milk.motion
  torsoClips.frontPress={duration:3.2,depth:2.6}
}

// The two rigs share axes and units. Interpolate the recorded channels before
// normalizing the quaternion and applying the original level-spine override.
const frame=new Float64Array(7),rotation=new Quaternion(),angles=new Euler(),spine=new Vector3()
export function sampleTorso(mode,seconds,out){
  if(mode==='frontPress')return out.fill(0)
  if(mode==='milk'){
    // Transfer only the phase lengths and endpoint distances to a single
    // upright torso. Neither a recorded Sam trajectory nor an actor pose.
    const {duration,first,height,stroke}=torsoClips.milk
    const t=((seconds%duration)+duration)%duration
    const u=t<first?t/first:(duration-t)/(duration-first)
    const w=.5*Math.cos(Math.PI*u)
    out[0]=out[3]=out[4]=out[5]=0
    out[1]=height*w
    out[2]=stroke*w
    return out
  }
  if(mode==='supine'){
    const {duration,halfStroke}=torsoClips.supine
    out[0]=out[1]=out[4]=out[5]=0
    out[2]=-halfStroke*Math.sin(2*Math.PI*seconds/duration)
    out[3]=-Math.PI/2
    return out
  }
  const {count,rate,data}=torsoClips[mode]
  const t=((seconds*rate)%count+count)%count,i=Math.floor(t),s=t-i
  const a=7*((i+count-1)%count),b=7*i,c=7*((i+1)%count),d=7*((i+2)%count)
  for(let k=0;k<7;k++){
    const l=data[a+k],v=data[b+k],w=data[c+k],r=data[d+k]
    frame[k]=v+.5*s*(w-l+s*(2*l-5*v+4*w-r+s*(3*(v-w)+r-l)))
  }
  for(let k=0;k<3;k++)out[k]=frame[k]
  rotation.fromArray(frame,3).normalize()
  if(mode==='sample'){
    spine.set(0,1,0).applyQuaternion(rotation)
    angles.set(Math.PI/2,Math.atan2(spine.x,spine.z),0,'YXZ')
  }else angles.setFromQuaternion(rotation,'YXZ')
  out[3]=angles.x;out[4]=angles.y;out[5]=angles.z
  return out
}

// Playback runs on JiggleLab's fixed simulation clock. Filtering the entire
// track a second time would change the amplitude and timing of its reversals.
export class TorsoPlayer {
  offset=new Float64Array(6)
  velocity=new Float64Array(6)
  from=new Quaternion()
  to=new Quaternion()
  angles=new Euler()

  start(p,manual,pose,blend){
    this.time=0
    this.mix=blend?0:1
    this.startPosition=pose.slice(0,3)
    this.from.setFromEuler(this.angles.set(pose[3],pose[4],pose[5],'YXZ'))
    this.offset.set(manual)
    this.velocity.fill(0)
    this.gain=p.amplitude/100
    this.speed=p.speed
  }

  read(mode,seconds,pose){
    sampleTorso(mode,seconds,pose)
    for(let k=0;k<6;k++)pose[k]=this.offset[k]+pose[k]*(k<3?this.gain:1)
  }

  advance(p,manual,dt,pose){
    const {mode}=p
    const duration=torsoClips[mode].duration
    const fade=mode==='supine'?1.1:['sample','v121','bounce'].includes(mode)?.64:.46
    const u=this.mix=Math.min(1,this.mix+dt/fade)
    const blend=u*u*u*(10+u*(-15+6*u))
    this.speed+=(p.speed-this.speed)*(1-Math.exp(-11*dt))
    this.gain+=(p.amplitude/100-this.gain)*(1-Math.exp(-10*dt))
    this.time=(this.time+dt*this.speed*blend)%duration
    // The Move tool remains a smooth additive control.
    const f=Math.exp(-39*dt)
    for(let k=0;k<6;k++){
      const d=this.offset[k]-manual[k],v=this.velocity[k]+39*d
      this.offset[k]=manual[k]+(d+v*dt)*f
      this.velocity[k]=(this.velocity[k]-39*v*dt)*f
    }
    this.read(mode,this.time,pose)
    if(u<1){
      for(let k=0;k<3;k++)pose[k]=this.startPosition[k]+blend*(pose[k]-this.startPosition[k])
      this.to.setFromEuler(this.angles.set(pose[3],pose[4],pose[5],'YXZ')).slerp(this.from,1-blend)
      this.angles.setFromQuaternion(this.to,'YXZ')
      pose[3]=this.angles.x;pose[4]=this.angles.y;pose[5]=this.angles.z
    }
    return 2*Math.PI*this.time/duration
  }
}
