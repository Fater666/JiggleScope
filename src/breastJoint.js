// Browser-side primary joint, separate from the 111 local springs on each
// side. Angles are radians, length is cm, time is seconds. This is an
// independent solver, not the VaM or Naturalis runtime.
import {jointCalibration} from './jointCalibration.js'
import {settlePressure} from './chestPressure.js'
import {softnessLimit,softnessMultiplier,resistance} from './softness.js'
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const sq=x=>x*x
const springGroup=[1,2,1.5,2.25],dampingGroup=[1,2.3,1.5,1.8]

export class BreastJoint {
  constructor(asset,body){
    this.calibration=jointCalibration(asset)
    const {rest,tip,sets}=body
    const center=this.center=new Float64Array(3)
    let count=0
    for(const [i,s] of sets.entries())if(s.group===1){
      for(let k=0;k<3;k++)center[k]+=rest[3*i+k]
      count++
    }
    for(let k=0;k<3;k++)center[k]/=count
    this.bone=asset.bones?.[+(body.form.side>0)]
    this.radius=asset.radius
    // Use a pivot within the chest. The mean outer ring is on the skin.
    this.lever=clamp(.5*(rest[tip+2]-center[2])+1.17*asset.radius,5.6,11.5)
    this.state=new Float64Array(3) // yaw, elevation, outward extension
    this.velocity=new Float64Array(3)
    this.matrix=new Float64Array(9)
    this.drive=new Float64Array(3)
    this.load=new Float64Array(3)
    this.k=new Float64Array(3)
    this.damp=new Float64Array(3)
    this.travel=new Float64Array(3)
    this.feedback=new Float64Array(3)
    this.equilibrium=0
    this.initial=true
    this.strain=new Float64Array(rest.length)
    this.regionalK=this.strain.slice()
    this.regionalD=this.strain.slice()
    // Diffuse material coefficients only. Retain the original per-preset
    // springs, explicit links and the correspondence of every vertex.
    for(const [n,s] of sets.entries()){
      this.regionalK[3*n]=springGroup[s.group]
      this.regionalD[3*n]=dampingGroup[s.group]
    }
  }

  reset(){
    this.state.fill(0);this.velocity.fill(0)
    this.equilibrium=0
    this.initial=true
    this.feedback.fill(0);this.strain.fill(0)
  }

  // Convert the endpoint vector to a shortest-arc rotation about the pivot.
  // This transform is reconstructed from the recorded slide during replay.
  transform(slide){
    const x=slide[0],y=slide[1],z=this.lever+slide[2]
    const d=Math.max(.1,Math.hypot(x,y,z)),u=x/d,v=y/d,w=z/d
    const a=.35,b=a/Math.max(.1,1+w),m=this.matrix
    m[0]=-b*u*u;m[1]=m[3]=-b*u*v;m[2]=a*u
    m[4]=-b*v*v;m[5]=a*v
    m[6]=-a*u;m[7]=-a*v;m[8]=a*(w-1)
    // A roll target twists the weighted patch around its forward axis.
    if(this.roll){
      const c=Math.cos(this.roll),s=Math.sin(this.roll)
      for(let j=0;j<3;j++){
        const u=m[j]+(j===0?1:0),v=m[j+3]+(j===1?1:0)
        m[j]=c*u-s*v-(j===0?1:0)
        m[j+3]=s*u+c*v-(j===1?1:0)
      }
    }
    return m
  }

  getMass(p){
    if(p.BreastControl)return p.BreastControl.mass
    if(p.jointMassOverride>0)return clamp(p.jointMassOverride,.01,20)
    // Continue from the calibrated value at either edge of the old range,
    // even on figures that already saturated at the old 3 kg maximum.
    const m=clamp(p.mass,.15,1.8),d=clamp(p.density,700,1300)
    const base=clamp(this.calibration.massKg*m/.5*d/950,.15,3)
    return clamp(base*(p.mass/m)*(p.density/d),.01,20)
  }

  advance(body,dt,p,acc,rotation,support){
    const {state:s,velocity:v,drive,load,k,damp,travel,center,lever:L}=this
    this.atLimit=false
    this.stopMask=0
    this.protected=false
    this.redistributed=false
    const tm=body.magic,control=tm?.controls??p.BreastControl
    const mass=this.massKg=tm?tm.value.mass:this.getMass(p)
    const quick=control?1:2**((p.quickness??0)*.0055)
    const soft=tm?tm.settings.joint:control?70:clamp(p.jointSoftness??70,0,softnessLimit)
    const skin=control?70:p.skinSoftness??70
    const ease=control?1:resistance(p)
    const requested=control?1:(p.excursion??100)*.01
    // Preserve the old linear scale through 135%. Above it ease into
    // separate angular and depth bounds before the pivot can turn inside out.
    const extra=Math.max(0,requested-1.35)
    const angle=Math.min(requested,1.35)+.83*Math.tanh(extra/.83)
    const reach=Math.min(requested,1.35)+1.05*Math.tanh(extra/1.05)
    const gain=clamp((.46+.009*p.elastic+.003*(p.gland-40))*(.65+.35*p.ligament/52),.23,40)
    // In the Person panel the absolute joint mass drives the spring and
    // damping ratios. Geometry still contributes the original moment arm.
    const geomMass=control?this.calibration.massKg:mass
    const invMass=control ? .4/mass : 1
    const response=(.5/geomMass)**.31*(control?1:gain*softnessMultiplier(soft,1.91,1.3)*quick*quick*ease)
    const damping=(4.3+.154*(control?35:p.viscosity)+.05*p.drag)*(.5/geomMass)**.12*quick*Math.sqrt(ease)
    const angleDamping=control?invMass*control.damper/.4:(p.rotationDamping??100)*.01
    const axialDamping=control?invMass*control.positionDamperZ/5:(p.depthDamping??100)*.01
    // The joint's centre of mass moves as the surface extends. Evaluate
    // torso translation and angular acceleration at that point.
    const cog=control?control.centerOfGravityPercent:clamp(.63+.09*s[2]/L,.53,.74)
    const {rest,tip,form:{side}}=body
    const bx=this.bone?.[0]??center[0],by=this.bone?.[1]??center[1],bz=this.bone?.[2]??(rest[tip+2]-L)
    const px=bx+cog*(rest[tip]-bx+body.slide[0])
    const py=by+cog*(rest[tip+1]-by+body.slide[1])
    const pz=this.bone?bz+cog*(rest[tip+2]-bz+body.slide[2]):bz+cog*(L+body.slide[2])
    this.roll=side*(control?.targetRotationZ??0)*Math.PI/180
    // Only actual gravity should change the posture-dependent equilibrium.
    // Translation, angular acceleration and the user's external forces must
    // not be amplified as if they were a change of orientation.
    const gravityZ=tm?body.localGravity[2]:rotation?.gravity?.[2]??(acc[2]-(rotation?.translation[2]??0))
    const pull=tm?tm.settings.shape*tm.settings.shapeFront:control?1:(p.gravityPull??100)*.01
    const forward=p.previousGravity?0:Math.max(0,gravityZ)
    const fraction=clamp(forward/981,0,1)
    const lean=fraction*fraction*(3-2*fraction)*Math.min(1,pull)
    const posterior=clamp(-gravityZ/981,0,1)
    const back=p.previousGravity?0:posterior*posterior*(3-2*posterior)*(control?1:(p.gravitySpread??100)*.01)
    const bearing=Math.min(1,back)
    settlePressure(body,this,dt,tm?back*tm.settings.shape*tm.settings.shapeBack:back,support)
    for(let j=0;j<3;j++){
      const t=rotation?.translation[j]??0,a=rotation?.accel
      drive[j]=clamp(t-(a?a[j]*px+a[j+3]*py+a[j+6]*pz:0),-4200,4200)
      // Account for the gravity already present in the upright reference.
      const gravity=acc[j]-t+(j===1?981:0)
      load[j]=drive[j]+.24*(gravity-(j===2?forward:0))+this.feedback[j]
    }
    // In compression the chest wall carries part of the load. Fade out
    // upright pretension as the unsupported tissue becomes more compliant.
    const compliance=clamp((.72-response)/.72,0,1)
    load[2]+=.045*bearing*gravityZ
    load[1]-=(.045+.075*compliance)*bearing*981
    const yaw=s[0],pitch=s[1],extension=s[2]
    const cx=Math.cos(yaw),sx=Math.sin(yaw),cy=Math.cos(pitch),sy=Math.sin(pitch)
    const radial=load[0]*sx+load[2]*cx
    const vertical=load[1],lever=Math.max(.65*L,L+extension)
    // Project acceleration onto tangents and normal of the moving joint.
    // Side-to-side movement is coupled weakly to vertical loading.
    load[0]=(cx*load[0]-sx*load[2]-.10*(1-bearing)*side*vertical)*.82/lever
    load[1]=(cy*vertical-sy*radial+.08*side*drive[0]+.10*drive[2])*1.12/lever
    load[2]=(cy*radial+sy*vertical)*.94+.13*vertical
    // Clothing restrains rotation and depth separately. Soft tissue contacts
    // additionally use the garment's local coverage below.
    const angular=control?invMass*control.spring/30:(p.rotationSpring??100)*.01
    const axial=control?invMass*control.positionSpringZ/500:(p.depthSpring??100)*.01
    k[0]=245*response*angular+315*support
    k[1]=184*response*angular+230*support
    k[2]=225*response*(1-.18*lean-.06*bearing)*axial+180*support
    damp[0]=1.10*damping*angleDamping+10*support
    damp[1]=damping*angleDamping*(1+.13*lean)+8*support
    damp[2]=(1.17*damping+1.4*lean)*axialDamping*(1+.18*clamp(-extension/this.radius,-1,1))+6*support
    // The material may be very soft, but its support against the rib cage
    // still resists inward travel and the associated overturning torque.
    if(bearing){
      if(!control)k[1]+=bearing*Math.max(0,103-k[1])
      if(extension<0)k[2]+=bearing*Math.max(0,148-k[2])*(control?sq(clamp(-extension/(.5*this.radius),0,1)):1)
      damp[1]+=bearing*(1.5+3*compliance)
      damp[2]+=bearing*(1.5+4*compliance)
    }
    this.bearing=bearing
    if(tm){
      const a=tm.value,rad=Math.PI/180
      const xInertia=tm.base.inertiaX/a.inertiaX,yInertia=tm.base.inertiaY/a.inertiaY
      // Angular inertia and linear restraint are distinct. The web rig has
      // one lateral degree of freedom, so project its two springs onto yaw.
      k[0]=(.5*k[0]+.5*invMass*a.lateralK*.22)*yInertia
      damp[0]=(.5*damp[0]+.5*invMass*a.lateralD/tm.rate)*yInertia
      k[1]*=xInertia
      damp[1]*=xInertia
      load[0]=yInertia*cog/.7*load[0]-side*k[0]*a.yaw*rad
      load[1]=xInertia*cog/.7*load[1]+k[1]*a.target*rad
    }else if(control){
      // The saved upright skin includes the 5-degree reference target.
      // Apply a signed spring torque to each side, independent of pose.
      const leverRatio=cog/.7,rad=Math.PI/180
      load[0]=leverRatio*load[0]-side*k[0]*control.targetRotationY*rad
      load[1]=leverRatio*load[1]+k[1]*(control.targetRotationX-5)*rad
      // Project optional linear drives on the two local angular axes.
      // Milk Truck explicitly stores zero on all four of these channels.
      k[0]+=(control.positionSpringX??0)/mass
      k[1]+=(control.positionSpringY??0)/mass
      damp[0]+=(control.positionDamperX??0)/mass
      damp[1]+=(control.positionDamperY??0)/mass
    }
    travel[0]=tm?tm.value.yawLimit*Math.PI/180:Math.min(.78,(.32+.24*clamp((soft-70)/130,0,1))*angle)
    const up=this.upLimit=tm?tm.value.up*Math.PI/180:.64*angle
    const down=this.downLimit=tm?-tm.value.down*Math.PI/180:.64*angle
    travel[1]=pitch<0?down:up
    // A forward-facing joint hangs on its depth spring. The response is
    // bounded by its calibrated size, with separate reserve for oscillation.
    // The loaded rest position is the zero of the progressive stop. Never
    // feed this offset directly into the render mesh.
    const weightResponse=soft<=100?soft*.01:1+(soft-100)/soft
    const axialGain=(.58+.64*weightResponse)*(.45+.78*mass/(mass+.52)+.23*Math.min(1,mass))
    const depthCap=1.12*this.radius*reach
    const preload=forward*pull*axialGain/(1+.85*support)
    const staticK=(k[2]-180*support)/(quick*quick)+180*support
    const equilibrium=this.equilibrium=depthCap&&preload?
      depthCap*Math.tanh(preload/Math.max(1e-9,staticK*depthCap)):0
    // During the initial gravity-only settle, start the spring close to its
    // equilibrium. Subsequent changes of pose always go through integration.
    if(this.initial&&(!rotation||rotation.settling)&&equilibrium>0)s[2]=equilibrium
    this.initial=false
    const reserve=this.radius*.86*reach
    const inward=Math.min(.68*L,this.radius*.55*reach)
    travel[2]=extension<0?inward:reserve+.70*equilibrium
    for(let j=0;j<3;j++){
      if(j===1&&!travel[j]&&(up||down)){
        s[j]=0
        if(!up)v[j]=Math.min(v[j],0)
        if(!down)v[j]=Math.max(v[j],0)
        travel[j]=up||down
      }
      if(!travel[j]){s[j]=v[j]=0;this.atLimit=true;this.stopMask|=1<<j;continue}
      // A live edit can move the end stop past the current angle. Do not
      // convert the new overrun into an unrequested return impulse.
      if(j===1&&Math.abs(s[j])>travel[j]){
        s[j]=Math.sign(s[j])*travel[j]
        if(v[j]*s[j]>0)v[j]=0
        this.atLimit=true
        this.stopMask|=s[j]<0?8:2
      }
      const offset=j===2?equilibrium:0
      const span=offset>0?(s[j]<offset?offset+inward:reserve):travel[j]
      const q=(s[j]-offset)/span,softStop=sq(sq(q))
      const stiffness=k[j]+(j===2?170:210)*softStop
      // Backward spring step with a progressively damped end stop.
      const visc=damp[j]+9*softStop
      const max=j===2?3800:410
      v[j]=(v[j]+dt*(clamp(load[j],-max,max)-stiffness*(s[j]-offset)))/(1+dt*visc+dt*dt*stiffness)
      s[j]+=dt*v[j]
      if(j===1)travel[j]=s[1]<0?down:up
      if(j===2)travel[j]=s[j]<0?inward:reserve+.70*equilibrium
      if(Math.abs(s[j])>travel[j]){
        this.atLimit=true
        this.stopMask|=j===1&&s[1]<0?8:1<<j
        s[j]=Math.sign(s[j])*travel[j]
        if(v[j]*s[j]>0)v[j]=0
      }
    }
    const ax=Math.sin(s[0]),ay=Math.sin(s[1]),az=Math.cos(s[1]),length=L+s[2]
    body.slide[0]=length*ax*az
    body.slide[1]=length*ay
    body.slide[2]=length*Math.cos(s[0])*az-L
    if(tm){
      // The base-angle morph is outside the joint's mechanical stroke.
      // The upward shape response follows the measured angular excursion.
      const base=(tm.value.base-9)*Math.PI/180
      const lift=tm.settings.shape*tm.settings.shapeUp
      const pitchGain=(.65+.81*tm.s)*(1-.37*clamp(Math.abs(gravityZ)/981,0,1))
      const extra=lift*pitchGain*Math.max(0,s[1])*.54
      body.slide[1]+=L*(Math.sin(base)+Math.sin(extra))
      body.slide[2]+=L*(Math.cos(base)-1)
    }
    if(control){
      this.surfaceK=this.surfaceD=this.surfaceMass=this.stiffness=1
      this.surfaceTravel=body.meshControls.on?1:0
      return drive
    }
    this.surfaceK=softnessMultiplier(skin,1.79,1.13)*quick*quick*ease*((p.surfaceSpring??100)*.01)
    this.surfaceD=softnessMultiplier(skin,1.55,.79)*quick*Math.sqrt(ease)*((p.surfaceDamping??100)*.01)
    this.surfaceMass=Math.max(.01,(p.surfaceMass??100)*.01)
    this.surfaceTravel=(p.surfaceTravel??100)*.01
    this.stiffness=clamp(gain*(.5/mass)**.18,.45,2.2)
    return drive
  }

  // Neighbour distortion and inward displacement are measured relative to the
  // moving target, so a rigid swing by itself does not pump up the surface.
  localResponse(body){
    const {edges:e,aim,delta:d,degree,normal,rest,mobile}=body
    const strain=this.strain
    strain.fill(0)
    for(let k=0;k<e.length;k+=5){
      const i=e[k],j=e[k+1]
      const x=aim[j]-aim[i],y=aim[j+1]-aim[i+1],z=aim[j+2]-aim[i+2]
      const compression=clamp(((d[i]-d[j])*x+(d[i+1]-d[j+1])*y+(d[i+2]-d[j+2])*z)/Math.max(.02,x*x+y*y+z*z),0,.55)
      strain[i]+=compression;strain[j]+=compression
    }
    let sum=0,total=0
    for(let i=0;i<rest.length;i+=3){
      const depth=clamp(-(normal[i]*d[i]+normal[i+1]*d[i+1]+normal[i+2]*d[i+2])/this.radius,0,.9)
      const tm=body.magic
      const strainGain=!tm||tm.settings.distortion?1.2*strain[i]/Math.max(1,degree[i])+1.35*depth:0
      const axial=tm?.settings.depth?clamp(-this.state[2]/this.radius,-1,1):0
      strain[i]=1+strainGain+axial*(axial>0?1.2:.5)
      sum+=mobile[i]*depth**3;total+=mobile[i]
    }
    this.pressure=body.magic&&!body.magic.settings.pressure?0:clamp(5800*sum/Math.max(total,1),0,550)
  }
}
