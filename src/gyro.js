import {Euler,Quaternion,Vector3} from 'three'

const rad=Math.PI/180
const valid=v=>Number.isFinite(v)&&Math.abs(v)<1e5
const zAxis=new Vector3(0,0,1)
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const SHAKE_GAIN=3.2
const MAX_LINEAR=34
const MAX_ROT_FORCE=34
const MAX_TOTAL_FORCE=48

// Convert phone tilt, wrist rotation and linear shake into pure physical forces
// acting on soft tissue and cloth — keeping the character's torso upright and still.
export class PhoneMotion {
  reference=new Quaternion()
  screen=new Quaternion()
  inverse=new Quaternion()
  rotation=new Quaternion()
  target=new Quaternion()
  prevTarget=new Quaternion()
  current=new Quaternion()
  limited=new Quaternion()
  invLimited=new Quaternion()
  angles=new Euler(0,0,0,'YXZ')
  input=new Vector3()
  filtered=new Vector3()
  gyroInput=new Vector3()
  gyroFiltered=new Vector3()
  omega=new Vector3()
  prevOmega=new Vector3()
  gravity=new Vector3()
  _raw=new Vector3()
  _deltaQ=new Quaternion()
  _tiltGravity=new Vector3()
  _world=new Vector3()
  _local=new Vector3()
  pose=new Float64Array(6)
  level=0
  constructor(){this.center(0)}
  center(degrees){
    this.screen.setFromAxisAngle(zAxis,degrees*rad)
    this.inverse.copy(this.screen).invert()
    this.oriented=this.rates=this.linear=this.hasDirectLinear=this.hasGravity=this.hasRates=this.hasPrevTarget=false
    this.lastRate=this.lastInput=this.lastGyro=this.lastGravity=this.lastOrient=null
    this.rotation.identity()
    this.target.identity()
    this.prevTarget.identity()
    this.current.identity()
    this.limited.identity()
    this.input.set(0,0,0)
    this.filtered.set(0,0,0)
    this.gyroInput.set(0,0,0)
    this.gyroFiltered.set(0,0,0)
    this.omega.set(0,0,0)
    this.prevOmega.set(0,0,0)
    this.gravity.set(0,0,0)
    this.level=0
  }
  orientation({alpha,beta,gamma},now=performance.now()){
    if(!valid(beta)||!valid(gamma))return
    const q=new Quaternion().setFromEuler(new Euler(beta*rad,gamma*rad,valid(alpha)?alpha*rad:0,'ZXY'))
    if(!this.oriented)this.reference.copy(q).invert()
    this.oriented=true
    this.rotation.multiplyQuaternions(this.reference,q)
    this.updateTarget()
    // Derive wrist angular rate from orientation deltas if hardware rotationRate is absent.
    if(!this.hasRates){
      if(this.hasPrevTarget&&this.lastOrient!==null){
        const dt=Math.min(.08,Math.max(.004,(now-this.lastOrient)*.001))
        this._deltaQ.copy(this.prevTarget).invert().multiply(this.target)
        if(this._deltaQ.w<0)this._deltaQ.set(-this._deltaQ.x,-this._deltaQ.y,-this._deltaQ.z,-this._deltaQ.w)
        const sinHalf=Math.hypot(this._deltaQ.x,this._deltaQ.y,this._deltaQ.z)
        if(sinHalf>1e-6){
          const rate=2*Math.atan2(sinHalf,this._deltaQ.w)/dt
          this._applyAngularRate(this._deltaQ.x/sinHalf*rate,this._deltaQ.y/sinHalf*rate,this._deltaQ.z/sinHalf*rate,dt,now,false)
        }else{
          this._applyAngularRate(0,0,0,dt,now,false)
        }
      }
      this.prevTarget.copy(this.target)
      this.hasPrevTarget=true
      this.lastOrient=now
    }
  }
  _applyAngularRate(wx,wy,wz,dt,now,rotateScreen=true){
    this.omega.set(wx,wy,wz)
    if(rotateScreen)this.omega.applyQuaternion(this.screen)
    const ax=dt>0?clamp((this.omega.x-this.prevOmega.x)/dt,-180,180):0
    const ay=dt>0?clamp((this.omega.y-this.prevOmega.y)/dt,-180,180):0
    const az=dt>0?clamp((this.omega.z-this.prevOmega.z)/dt,-180,180):0
    this.prevOmega.copy(this.omega)
    // Convert wrist pitch/yaw/roll velocity and acceleration into screen-space
    // jiggle acceleration (m/s²), as if flicking the tissue directly.
    const fx=-(this.omega.z*2.6+az*.22)-(this.omega.y*2.1+ay*.17)
    const fy=(this.omega.x*2.7+ax*.22)
    const fz=(this.omega.x*1.3+ax*.11)+(this.omega.y*.9+ay*.08)
    this.gyroInput.set(fx,fy,fz).clampLength(0,MAX_ROT_FORCE)
    this.lastGyro=now
  }
  motion({rotationRate:r,acceleration:a,accelerationIncludingGravity:g},now){
    if(r&&[r.beta,r.gamma,r.alpha].every(valid)){
      const dt=this.lastRate===null?0:Math.min(.08,Math.max(0,now-this.lastRate)*.001)
      this.lastRate=now
      this.rates=true
      this.hasRates=true
      // Always feed gyroscope wrist velocity/acceleration into direct shake force.
      this._applyAngularRate(r.beta*rad,r.gamma*rad,r.alpha*rad,dt,now,true)
      // Also integrate relative tilt when deviceorientation is unavailable.
      if(!this.oriented&&dt>0){
        const axis=new Vector3(r.beta,r.gamma,r.alpha)
        const angle=axis.length()*dt*rad
        if(angle>.0001)this.rotation.multiply(new Quaternion().setFromAxisAngle(axis.normalize(),angle)).normalize()
        this.updateTarget()
      }
    }
    // Prefer OS-fused linear acceleration (without gravity). Fall back to
    // high-pass filtering accelerationIncludingGravity only when linear
    // acceleration is absent, so static gravity is never added twice.
    if(a&&[a.x,a.y,a.z].every(valid)){
      this.hasDirectLinear=true
      this.input.set(a.x,a.y,a.z).applyQuaternion(this.screen).clampLength(0,MAX_LINEAR)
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
        if(dt>0)this.gravity.lerp(this._raw,1-Math.exp(-dt/.30))
        this.input.copy(this._raw).sub(this.gravity).applyQuaternion(this.screen).clampLength(0,MAX_LINEAR)
      }
      this.lastInput=now
      this.linear=true
    }
  }
  updateTarget(){
    this.target.copy(this.screen).multiply(this.rotation).multiply(this.inverse)
  }
  drivePose(manual,dt,p,now){
    this.current.rotateTowards(this.target,Math.min(12*dt,this.current.angleTo(this.target)*(1-Math.exp(-22*dt))))
    const angle=this.limited.identity().angleTo(this.current)
    this.limited.rotateTowards(this.current,Math.min(1.35,angle*p.tiltGain/100))
    this.angles.setFromQuaternion(this.limited,'YXZ')
    // Keep the torso upright and stationary; all phone motion becomes pure forces.
    this.pose.set(manual)
    if(this.lastInput===null||now-this.lastInput>180)this.input.set(0,0,0)
    if(this.lastGyro===null||now-this.lastGyro>160)this.gyroInput.set(0,0,0)
    this.filtered.lerp(this.input,1-Math.exp(-32*dt))
    this.gyroFiltered.lerp(this.gyroInput,1-Math.exp(-30*dt))
    const energy=clamp((this.filtered.length()*SHAKE_GAIN+this.gyroFiltered.length())*(p.shakeGain/100)/24,0,1)
    this.level+=(energy-this.level)*(1-Math.exp(-18*dt))
    return this.pose
  }
  applyAcceleration(frame,gain,camera=null,worldToLocal=null,gravityMag=9.81,tiltGain=100){
    // 1. Dynamic shake force: boosted linear shake + gyroscope wrist-flick force.
    const shake=this._world.set(0,0,0)
    if(gain){
      shake.copy(this.filtered).multiplyScalar(-SHAKE_GAIN).add(this.gyroFiltered)
        .multiplyScalar(gain*.01).clampLength(0,MAX_TOTAL_FORCE)
      if(camera)shake.applyQuaternion(camera)
    }
    // 2. Tilt gravity shift: tilting the phone shifts gravity on the tissue
    // without rotating the character's body.
    const dg=this._tiltGravity.set(0,0,0)
    if(tiltGain&&gravityMag){
      this.invLimited.copy(this.limited).invert()
      dg.set(0,-gravityMag,0).applyQuaternion(this.invLimited)
      dg.y+=gravityMag
      if(camera)dg.applyQuaternion(camera)
    }
    // World-space extra acceleration (m/s²) for PhysX setGravity.
    const totalX=shake.x+dg.x,totalY=shake.y+dg.y,totalZ=shake.z+dg.z
    if(totalX||totalY||totalZ){
      if(!frame.extraGravity)frame.extraGravity=[0,0,0]
      frame.extraGravity[0]+=totalX
      frame.extraGravity[1]+=totalY
      frame.extraGravity[2]+=totalZ
    }
    // Torso-local cm/s² for Volume / Lab / Hip / Cloth solvers.
    if(shake.lengthSq()){
      const localShake=this._local.copy(shake)
      if(worldToLocal)localShake.applyMatrix3(worldToLocal)
      for(let j=0;j<3;j++){
        const load=localShake.getComponent(j)*100
        frame.drive[j]+=load
        frame.translation[j]+=load
      }
    }
    if(dg.lengthSq()){
      const localTilt=this._local.copy(dg)
      if(worldToLocal)localTilt.applyMatrix3(worldToLocal)
      for(let j=0;j<3;j++){
        const load=localTilt.getComponent(j)*100
        frame.drive[j]+=load
        if(frame.gravity)frame.gravity[j]+=load
        // Give lateral/vertical tilt a tactile gravity sag without triggering prone/supine double-count on Z.
        if(j<2)frame.translation[j]+=load*.45
      }
    }
  }
}

export function bindPhone(sensor,box,hooks={}){
  const toggle=box.querySelector('#enableGyro'),center=box.querySelector('#recenter')
  const statusEl=box.querySelector('[role=status]')
  let listening=false,pending=false,connected=false,session=0,timeout
  const subscribers=new Set()
  const idle='Hold your phone steady, then enable Gyro Shake.'
  let state={status:'idle',listening:false,pending:false,active:false,canRecenter:false,detail:'',message:idle}
  const angle=()=>window.screen.orientation?.angle??window.orientation??0
  function emit(next){
    const changed=Object.keys(next).some(k=>state[k]!==next[k])
    if(!changed)return
    state={...state,...next}
    if(statusEl&&statusEl.textContent!==state.message)statusEl.textContent=state.message
    if(toggle){
      toggle.disabled=state.pending
      toggle.textContent=state.listening?'Disable Gyro':state.pending?'Requesting…':'Enable Gyro'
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
    emit({status,listening:false,pending:false,active:false,canRecenter:false,detail:'',message:text})
  }
  function calibrate(){
    if(!listening)return
    sensor.center(angle())
    clearTimeout(timeout)
    emit({status:'waiting',listening:true,pending:false,active:false,canRecenter:false,detail:'',message:'Waiting for sensor data…'})
    timeout=setTimeout(()=>{
      const text='No sensor data received. Open on a phone over HTTPS and allow motion access.'
      stop(text,'error')
      hooks.onError?.(text)
    },4500)
  }
  function report(){
    if(!listening||(!sensor.oriented&&!sensor.rates&&!sensor.linear))return
    clearTimeout(timeout)
    const tilt=sensor.oriented||sensor.rates
    const detail=tilt&&sensor.linear?'Gyro & Shake':tilt?'Gyro Tilt':'Shake'
    const message='Active · '+detail
    const first=!connected
    connected=true
    emit({status:'active',listening:true,pending:false,active:true,canRecenter:true,detail,message})
    if(first)hooks.onConnected?.(detail)
  }
  function orientation(e){sensor.orientation(e,performance.now());report()}
  function motion(e){sensor.motion(e,performance.now());report()}
  async function enable(){
    if(listening||pending)return true
    if(!window.isSecureContext){
      const text='Open JiggleScope over HTTPS to enable phone motion sensors.'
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
    if(document.hidden&&listening)stop('Motion sensors paused in background. Enable again to resume.')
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
