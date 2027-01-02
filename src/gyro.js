import {Euler,Quaternion,Vector3} from 'three'

const rad=Math.PI/180
const valid=v=>Number.isFinite(v)&&Math.abs(v)<1e5
const zAxis=new Vector3(0,0,1)

// Use a relative rotation, so any comfortable holding angle can be neutral.
// Screen rotation changes the basis of both tilt and linear acceleration.
export class PhoneMotion {
  reference=new Quaternion()
  screen=new Quaternion()
  inverse=new Quaternion()
  rotation=new Quaternion()
  target=new Quaternion()
  current=new Quaternion()
  limited=new Quaternion()
  angles=new Euler(0,0,0,'YXZ')
  input=new Vector3()
  filtered=new Vector3()
  gravity=new Vector3()
  _raw=new Vector3()
  _world=new Vector3()
  _local=new Vector3()
  pose=new Float64Array(6)
  constructor(){this.center(0)}
  center(degrees){
    this.screen.setFromAxisAngle(zAxis,degrees*rad)
    this.inverse.copy(this.screen).invert()
    this.oriented=this.rates=this.linear=this.hasDirectLinear=this.hasGravity=false
    this.lastRate=this.lastInput=this.lastGravity=null
    this.rotation.identity()
    this.target.identity()
    this.input.set(0,0,0)
    this.filtered.set(0,0,0)
    this.gravity.set(0,0,0)
  }
  orientation({alpha,beta,gamma}){
    if(!valid(beta)||!valid(gamma))return
    const q=new Quaternion().setFromEuler(new Euler(beta*rad,gamma*rad,valid(alpha)?alpha*rad:0,'ZXY'))
    if(!this.oriented)this.reference.copy(q).invert()
    this.oriented=true
    this.rotation.multiplyQuaternions(this.reference,q)
    this.updateTarget()
  }
  motion({rotationRate:r,acceleration:a,accelerationIncludingGravity:g},now){
    // Fall back to integrating the phone's local angular rates when
    // orientation events are unavailable. Never apply both rotations.
    if(!this.oriented&&r&&[r.beta,r.gamma,r.alpha].every(valid)){
      const dt=this.lastRate===null?0:Math.min(.08,Math.max(0,now-this.lastRate)*.001)
      this.lastRate=now
      this.rates=true
      const axis=new Vector3(r.beta,r.gamma,r.alpha)
      const angle=axis.length()*dt*rad
      if(angle>.0001)this.rotation.multiply(new Quaternion().setFromAxisAngle(axis.normalize(),angle)).normalize()
      this.updateTarget()
    }
    // Prefer OS-fused linear acceleration (without gravity). Fall back to
    // high-pass filtering accelerationIncludingGravity only when linear
    // acceleration is absent, so static gravity is never added twice.
    if(a&&[a.x,a.y,a.z].every(valid)){
      this.hasDirectLinear=true
      this.input.set(a.x,a.y,a.z).applyQuaternion(this.screen).clampLength(0,18)
      this.lastInput=now
      this.linear=true
    }else if(!this.hasDirectLinear&&g&&[g.x,g.y,g.z].every(valid)){
      this._raw.set(g.x,g.y,g.z)
      if(!this.hasGravity){
        this.gravity.copy(this._raw)
        this.hasGravity=true
        this.lastGravity=now
        this.input.set(0,0,0)
      }else{
        const dt=Math.min(.08,Math.max(0,now-this.lastGravity)*.001)
        this.lastGravity=now
        if(dt>0)this.gravity.lerp(this._raw,1-Math.exp(-dt/.32))
        this.input.copy(this._raw).sub(this.gravity).applyQuaternion(this.screen).clampLength(0,18)
      }
      this.lastInput=now
      this.linear=true
    }
  }
  updateTarget(){
    this.target.copy(this.screen).multiply(this.rotation).multiply(this.inverse)
  }
  drivePose(manual,dt,p,now){
    this.current.rotateTowards(this.target,Math.min(12*dt,this.current.angleTo(this.target)*(1-Math.exp(-24*dt))))
    // Limit the relative tilt before extracting Euler angles, avoiding
    // a sudden half-turn when the phone passes the vertical.
    const angle=this.limited.identity().angleTo(this.current)
    this.limited.rotateTowards(this.current,Math.min(1.3,angle*p.tiltGain/100))
    this.angles.setFromQuaternion(this.limited,'YXZ')
    this.pose.set(manual)
    this.pose[3]+=this.angles.x
    this.pose[4]+=this.angles.y
    this.pose[5]+=this.angles.z
    if(this.lastInput===null||now-this.lastInput>180)this.input.set(0,0,0)
    this.filtered.lerp(this.input,1-Math.exp(-28*dt))
    return this.pose
  }
  applyAcceleration(frame,gain,camera=null,worldToLocal=null){
    if(!gain)return
    const world=this._world.copy(this.filtered)
    if(camera)world.applyQuaternion(camera)
    // m/s² inertial load (-a * gain%) in world coordinates for PhysX.
    const scale=gain*.01
    if(!frame.extraGravity)frame.extraGravity=[0,0,0]
    frame.extraGravity[0]-=world.x*scale
    frame.extraGravity[1]-=world.y*scale
    frame.extraGravity[2]-=world.z*scale
    // m/s² to cm/s², rotated into the torso/hip frame for Volume / Lab / Cloth solvers.
    const local=this._local.copy(world)
    if(worldToLocal)local.applyMatrix3(worldToLocal)
    for(let j=0;j<3;j++){
      const load=local.getComponent(j)*gain
      frame.drive[j]-=load
      frame.translation[j]-=load
    }
  }
}

export function bindPhone(sensor,box,hooks={}){
  const toggle=box.querySelector('#enableGyro'),center=box.querySelector('#recenter')
  const statusEl=box.querySelector('[role=status]')
  let listening=false,pending=false,connected=false,session=0,timeout
  const subscribers=new Set()
  const idle='Hold your phone steady, then enable motion sensors.'
  let state={status:'idle',listening:false,pending:false,active:false,canRecenter:false,detail:'',message:idle}
  const angle=()=>window.screen.orientation?.angle??window.orientation??0
  function emit(next){
    const changed=Object.keys(next).some(k=>state[k]!==next[k])
    if(!changed)return
    state={...state,...next}
    if(statusEl&&statusEl.textContent!==state.message)statusEl.textContent=state.message
    if(toggle){
      toggle.disabled=state.pending
      toggle.textContent=state.listening?'Disable Sensors':state.pending?'Requesting…':'Enable Sensors'
    }
    if(center)center.disabled=!state.canRecenter
    for(const fn of subscribers)fn(state)
  }
  function stop(text=idle,status='idle'){
    session++
    clearTimeout(timeout)
    window.removeEventListener('deviceorientation',orientation)
    window.removeEventListener('devicemotion',motion)
    window.screen.orientation?.removeEventListener('change',calibrate)
    window.removeEventListener('orientationchange',calibrate)
    pending=listening=connected=false
    sensor.center(0)
    sensor.current.identity()
    emit({status,listening:false,pending:false,active:false,canRecenter:false,detail:'',message:text})
  }
  function calibrate(){
    if(!listening)return
    sensor.center(angle())
    clearTimeout(timeout)
    emit({status:'waiting',listening:true,pending:false,active:false,canRecenter:false,detail:'',message:'Waiting for sensor data…'})
    timeout=setTimeout(()=>{
      const text='No sensor data received. Open on a phone over HTTPS and check motion permissions.'
      stop(text,'error')
      hooks.onError?.(text)
    },4500)
  }
  function report(){
    if(!listening||(!sensor.oriented&&!sensor.rates&&!sensor.linear))return
    clearTimeout(timeout)
    const tilt=sensor.oriented||sensor.rates
    const detail=tilt&&sensor.linear?'Tilt & Shake':tilt?'Tilt only':'Shake only'
    const message='Connected · '+detail
    const first=!connected
    connected=true
    emit({status:'active',listening:true,pending:false,active:true,canRecenter:true,detail,message})
    if(first)hooks.onConnected?.(detail)
  }
  function orientation(e){sensor.orientation(e);report()}
  function motion(e){sensor.motion(e,performance.now());report()}
  async function enable(){
    if(listening||pending)return true
    if(!window.isSecureContext){
      const text='Open JiggleScope over HTTPS to enable motion sensors.'
      stop(text,'error')
      hooks.onError?.(text)
      return false
    }
    const types=[window.DeviceOrientationEvent,window.DeviceMotionEvent].filter(Boolean)
    if(!types.length){
      const text='Motion sensors are not available in this browser.'
      stop(text,'error')
      hooks.onError?.(text)
      return false
    }
    const ticket=++session
    pending=true
    // Start iOS permission requests first in the same user gesture before any UI work.
    let grantPromise
    try{
      grantPromise=Promise.all(types.map(type=>type.requestPermission?.()??'granted'))
    }catch{
      const text='Motion sensor permission denied. Check site permissions and try again.'
      stop(text,'error')
      hooks.onError?.(text)
      return false
    }
    emit({status:'requesting',listening:false,pending:true,active:false,canRecenter:false,detail:'',message:'Allow the browser to access motion sensors.'})
    hooks.onActivate?.()
    try{
      const grants=await grantPromise
      if(ticket!==session)return false
      if(grants.some(g=>g!=='granted'))throw new Error('Denied')
      pending=false
      listening=true
      connected=false
      calibrate()
      window.addEventListener('deviceorientation',orientation)
      window.addEventListener('devicemotion',motion)
      window.screen.orientation?.addEventListener('change',calibrate)
      window.addEventListener('orientationchange',calibrate)
      return true
    }catch{
      if(ticket===session){
        const text='Motion sensor permission denied. Check site permissions and try again.'
        stop(text,'error')
        hooks.onError?.(text)
      }
      return false
    }
  }
  function toggleSensors(){
    if(listening||pending){stop();return false}
    return enable()
  }
  toggle.onclick=toggleSensors
  center.onclick=calibrate
  window.addEventListener('pagehide',()=>stop())
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&listening)stop('Motion sensors paused in background. Enable them again to resume.')
  })
  stop()
  function setActive(active){
    box.hidden=!active
    if(!active&&(pending||listening))stop()
  }
  return Object.assign(setActive,{
    enable,
    disable:stop,
    toggle:toggleSensors,
    recenter:calibrate,
    getState:()=>state,
    subscribe(fn){
      subscribers.add(fn)
      fn(state)
      return ()=>subscribers.delete(fn)
    }
  })
}
