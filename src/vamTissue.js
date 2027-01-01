// Surface dynamics for the fitted torso. Coordinates in cm, time in seconds.
// VaM supplies the point correspondence and Aofie material coefficients.
// The integration, strain limiting and motion coupling here are browser code.
import {createStudyMotion,createNativeMotion,rotationOffset} from './studyMotion.js'
import {BreastJoint} from './breastJoint.js'
import {resistance} from './softness.js'
import {initPersonBody} from './personRig.js'
import {milk,samArray} from './milk.js'
import {isTorsoOnly} from './figureLibrary.js'
import {jointGuard} from './jointGuard.js'
import {calibrateMagic} from './tittyMagic.js'
import {Vector3} from 'three'
import {scaleSurface} from './sizeProfile.js'
import {Tissue,shape,tissueMass,clamp} from './physics.js'
import {vamNodes} from './vamNodesData.js'
import {vamAnchorBindings,vamNeighbors,vamSkinBinding} from './vamBinding.js'
import {AOFIE_Y} from './aofieBinding.js'
import {aofieStart} from './settings.js'
import {outfit,garmentWeights} from './wardrobe.js'
import {restraint} from './fasteners.js'

const bySide=[-1,1].map(side=>vamNodes.sets.filter(s=>s.side===side))
const basis=new Vector3()
function position(asset,id,out,i){
  out[i]=asset.rest[3*id]
  out[i+1]=asset.rest[3*id+1]+AOFIE_Y
  out[i+2]=asset.rest[3*id+2]
}

// Minimum surface spacing between neighbouring explicit assignments. A
// finger pushes the patch as a whole before it can invert a small face at
// the boundary of two assignments. These are strain limits, not new nodes.
function materialSpans(asset,sets){
  const owner=new Map(),spans=new Map(),v=asset.rest
  for(const [j,s] of sets.entries()){
    for(const id of [s.target,...s.influence])owner.set(id,j)
    if(s.autoInfluenceAnchor)owner.set(s.anchor,j)
  }
  for(let k=0;k<asset.indices.length;k++){
    const a=asset.indices[k],b=asset.indices[k%3===2?k-2:k+1]
    const i=owner.get(a),j=owner.get(b)
    if(i===undefined||j===undefined||i===j)continue
    const u=3*a,w=3*b,key=Math.min(i,j)*sets.length+Math.max(i,j)
    const d=Math.hypot(v[u]-v[w],v[u+1]-v[w+1],v[u+2]-v[w+2])
    spans.set(key,Math.min(spans.get(key)??Infinity,d))
  }
  return Float64Array.from(Array.from(spans,([key,len])=>[3*Math.floor(key/sets.length),3*(key%sets.length),len]).flat())
}
export class VamTissue {
  constructor(p,side,asset){
    const material=this.material=asset.physics??vamNodes.aofie
    this.native=asset.native?asset:null
    this.form=this.dimensions(p,side)
    this.neutralShape=shape(aofieStart,side)
    const sets=this.sets=(asset.bySide??bySide)[+(side>0)]
    this.count=sets.length
    this.tip=3*sets.findIndex(s=>s.group===3)
    const xyz=()=>new Float64Array(3*sets.length)
    this.rest=xyz()
    this.anchorRest=xyz()
    this.anchorPose=xyz()
    this.origins=xyz()
    this.anchorMap=vamAnchorBindings(asset,sets)
    this.skin=xyz()
    this.weight=xyz()
    this.mobile=xyz()
    this.normal=xyz()
    if(asset.native)this.colliderRadius=xyz()
    this.spring=xyz()
    this.damper=xyz()
    this.limit=xyz()
    this.mass=xyz()
    for(let n=0;n<sets.length;n++){
      const s=sets[n],i=3*n,slot=vamNodes.slots[s.slot]
      position(asset,s.target,this.rest,i)
      position(asset,s.anchor,this.anchorRest,i)
      basis.fromArray(asset.normals,3*s.target).normalize().toArray(this.normal,i)
      this.mobilityForPoint(asset,s,i)
      this.skin[i]=1
      this.mass[i]=material.mass*(slot.multiplyMassByLimitMultiplier?s.limit:1)
      this.weight[i]=material.mass/this.mass[i]
      // Keep the shared topology immutable. Explicit links index the original
      // set objects, while spring and damping factors belong to this person.
      const group=material.groups?.[s.group]
      this.spring[i]=material.spring*(group?group.spring*s.localSpring:s.spring)
      this.damper[i]=material.damper*(group?group.damper:s.damper)
      this.limit[i]=material.travel*s.limit
      if(asset.native){
        this.colliderRadius[i]=s.size*(slot.useParentColliderSettings?asset.radius:slot.colliderRadius)
        const clearance=asset.freedom[s.target]
        this.mobile[i]*=clearance
        this.limit[i]*=clearance
      }
    }
    this.sourceRest=this.rest.slice()
    if(!this.native){
      scaleSurface(this.rest,this.form.growth)
      scaleSurface(this.anchorRest,this.form.growth)
    }
    this.usePatchVolume=!!this.native&&p.milkLock!==undefined&&p.engine!=='physx'
    this.impact=0
    if(this.usePatchVolume&&asset.figure==='sam'&&!asset.samImprint){
      const left=side>0,driver=milk.drivers[left?'lPectoral':'rPectoral']
      const channel=samArray(left?'impactLeft':'impactRight')
      this.impactTravel=driver.fullTravelCm*milk.scale
      this.impactDelta=xyz()
      for(const [n,s] of sets.entries())for(let j=0;j<3;j++)
        this.impactDelta[n*3+j]=channel[s.target*3+j]*asset.freedom[s.target]
    }
    this.joint=this.native&&p.jointMode!=='classic'?new BreastJoint(asset,this):null
    if(this.joint)this.syncControls(p)
    this.motion=this.native?createNativeMotion(this,asset):p.cloth?null:createStudyMotion(this)
    this.stress=xyz()
    this.x=this.rest.slice()
    this.prev=this.rest.slice()
    this.vel=xyz()
    this.speed=xyz()
    this.delta=xyz()
    this.aim=xyz()
    this.correction=xyz()
    this.offset=xyz()
    this.slide=new Float64Array(3)
    this.flatten=0
    this.slideSpeed=new Float64Array(3)
    this.force=[0,0,0]
    this.edges=this.connections(asset,sets)
    if(this.native)this.spans=materialSpans(asset,sets)
    if(this.joint&&p.engine==='physx')initPersonBody(this)
    else if(this.joint)this.protect=jointGuard(this,asset,vamSkinBinding(asset,sets))
    this.degree=xyz()
    for(let i=0;i<this.edges.length;i+=5){
      this.degree[this.edges[i]]++
      this.degree[this.edges[i+1]]++
    }
    this.marker=(nodes=this.x)=>new Vector3().fromArray(nodes,this.tip)
  }

  dimensions(p,side){
    if(!this.native)return shape(p,side)
    const seed=shape({...p,breastSize:100},side)
    const k=this.native.radius/this.native.referenceRadius
    return {...seed,seed,r:seed.r*k,h:seed.h*k,d:seed.d*k}
  }

  syncControls(p){
    const tm=this.magic=p.TittyMagic?.enabled?calibrateMagic(this.native,p.TittyMagic,p.hz):null
    const mesh=tm?.mesh??p.BreastPhysicsMesh
    if(mesh&&mesh!==this.meshControls)this.setMeshControls(mesh)
  }

  // VaM stores metres for collider and travel distances. Material arrays
  // and coordinates are in cm in this solver. Apply group factors once.
  setMeshControls(mesh){
    this.meshControls=mesh
    if(isTorsoOnly(this.native.figure)){
      this.material={spring:mesh.softVerticesCombinedSpring,damper:mesh.softVerticesCombinedDamper,
        mass:mesh.softVerticesMass,travel:100*mesh.softVerticesDistanceLimit,
        groups:[...'ABCD'].map(name=>({name,spring:mesh['group'+name+'SpringMultiplier'],damper:mesh['group'+name+'DamperMultiplier']}))}
    }
    const radius=mesh.softVerticesUseAutoColliderRadius?this.native.radius:100*mesh.softVerticesColliderRadius
    const tm=this.magic
    this.colliderInset=100*(tm?tm.value.inset:(mesh.softVerticesColliderAdditionalNormalOffset??0))
    this.colliderOffset??=new Float64Array(this.count*3)
    const limitFactors=[1,.80,.80,.86],radiusFactors=[1,1.10,1.25,.33]
    for(let n=0;n<this.count;n++){
      const i=3*n,s=this.sets[n],slot=vamNodes.slots[s.slot],group='group'+'ABCD'[s.group]
      this.mass[i]=mesh.softVerticesMass*(tm&&s.group===1 ? .65:1)*(slot.multiplyMassByLimitMultiplier?s.limit:1)
      this.weight[i]=mesh.softVerticesMass/this.mass[i]
      this.spring[i]=mesh.softVerticesCombinedSpring*mesh[group+'SpringMultiplier']*s.localSpring
      this.damper[i]=mesh.softVerticesCombinedDamper*mesh[group+'DamperMultiplier']
      this.limit[i]=100*mesh.softVerticesDistanceLimit*s.limit*this.native.freedom[s.target]*(tm?limitFactors[s.group]:1)
      this.colliderRadius[i]=s.size*(tm?radius*radiusFactors[s.group]:slot.useParentColliderSettings?radius:slot.colliderRadius)
      // Only slots inheriting the parent collider participate in the depth
      // setting. The two tip slots have their own normals and second spheres.
      this.colliderOffset[i]=tm||slot.useParentColliderSettings?this.colliderRadius[i]+s.size*this.colliderInset:
        s.size*(slot.colliderNormalOffset+slot.colliderAdditionalNormalOffset)
      this.joint.regionalK[i]=this.joint.regionalD[i]=1
    }
  }

  mobilityForPoint(asset,s,i){
    // Attachment controls the excursion of the frame, never the correspondence
    // of a target vertex. An outer target is still driven 1:1 by its own node.
    // Fade near the sternum. A laterally moving strip between two fixed
    // midline vertices would otherwise be able to turn the seam inside out.
    const t=clamp(Math.abs(this.rest[i])/4,0,1)
    this.mobile[i]=clamp(asset.attach[s.target],.08,1)*t*t*(3-2*t)
  }

  connections(asset,sets){
    const map=new Map()
    const add=(a,b,source)=>{
      if(a<0||b<0||a===b)throw Error('Invalid Aofie connection')
      const i=Math.min(a,b)*3,j=Math.max(a,b)*3,r=this.rest
      const len=Math.hypot(r[j]-r[i],r[j+1]-r[i+1],r[j+2]-r[i+2])
      if(len>.0001)map.set(i*1000+j,[i,j,len,source,0])
    }
    // Additional surface neighbours provide shear resistance. Imported links
    // override any coincident edge and keep their own stronger constraint.
    for(const [a,b] of vamNeighbors(asset,sets))add(a,b,0)
    for(const [k,s] of sets.entries())for(const id of s.links)add(k,sets.indexOf((asset.sets??vamNodes.sets)[id]),1)
    if(this.joint){
      for(const key of ['regionalK','regionalD']){
        const values=this.joint[key],blend=values.slice(),deg=values.slice().fill(0)
        for(const [i,j] of map.values()){
          blend[i]+=values[j];blend[j]+=values[i]
          deg[i]++;deg[j]++
        }
        for(let i=0;i<values.length;i+=3)values[i]=.58*values[i]+.42*blend[i]/(1+deg[i])
      }
    }
    return Float64Array.from(Array.from(map.values()).flat())
  }

  resetSlide(){
    this.flatten=0
    this.joint?.reset()
    for(const arr of [this.slide,this.slideSpeed,this.speed,this.delta,this.vel])arr.fill(0)
    this.prev.set(this.rest);this.x.set(this.rest)
  }

  driveSurface(p,support){
    const f=this.form.seed||this.form,base=this.neutralShape,r=this.rest,a=this.aim,source=this.sourceRest
    const {side}=f
    const slide=this.motion?.sample(this.slide)??this.slide
    const rot=this.joint?.transform(slide)
    // BreastInOut is driven by translation in the pectoral parent frame.
    // Rotation and torso translation must never become a second impact.
    this.impact=rot&&this.impactDelta?clamp(-this.joint.state[2]/this.impactTravel,0,1):0
    this.spread=0
    for(let i=0;i<r.length;i+=3){
      const w=this.mobile[i],u=source[i]*side-base.c
      const h=source[i+1]-base.y,d=clamp((source[i+2]-6+.22*u)/base.d,0,1)
      // Reference asset was fitted in upright gravity with the sports top.
      const referenceSupport=this.native?0:.55
      const hold=(support-referenceSupport)*d
      const growth=(f.d-base.d)*d
      const m=this.motion?.weight[i]??w
      a[i]=r[i]+(this.motion?.lateral?.[i]??m)*slide[0]+w*side*(f.c-base.c+(f.r/base.r-1)*u+.11*growth)
      a[i+1]=r[i+1]+m*slide[1]+w*(f.y-base.y+(f.h/base.h-1)*h
        -.56*base.h*(f.sag-base.sag)*d+.86*hold-(f.fullness-base.fullness)*d*1.8)
      a[i+2]=r[i+2]+m*slide[2]+w*(growth-.021*d*(p.compression*support-48*referenceSupport)
        +.95*(f.fullness-base.fullness)*d*clamp(-h/4,0,1))
      // The reference includes the same sizing edits and garment compression.
      if(i===this.tip)this.referenceDepth=a[i+2]-m*slide[2]
      if(this.impact)for(let j=i;j<i+3;j++)a[j]+=this.impact*this.impactDelta[j]
      if(this.flatten)for(let j=i;j<i+3;j++)a[j]+=this.flatten*this.motion.pressure.target[j]
      if(rot&&slide[1]>0)for(let j=i;j<i+3;j++)a[j]+=slide[1]*this.motion.rise.target[j]
      if(rot)for(let j=0;j<3;j++)a[i+j]+=rotationOffset(rot,this.motion.lever,i,j)
    }
    // Transfer the moving *pre-simulation* geometry onto the anchor. Do not pin
    // anchors that are themselves target vertices, or feed final displacements
    // back into their own reference frame.
    const {starts,influence,coeff}=this.anchorMap
    for(let n=0;n<this.count;n++){
      const i=n*3,center=this.sets[n].center
      for(let j=0;j<3;j++){
        let v=this.anchorRest[i+j]
        for(let k=starts[n];k<starts[n+1];k++){
          const q=influence[k]+j
          v+=coeff[k]*(a[q]-r[q])
        }
        if(this.motion)v+=(j===0&&this.motion.lateral?this.motion.lateralAnchor[i]:this.motion.anchorCorrection[i])*slide[j]
        if(rot)v+=rotationOffset(rot,this.motion.anchorLever,i,j)
        if(this.flatten)v+=this.flatten*this.motion.pressure.anchor[i+j]
        if(rot&&slide[1]>0)v+=slide[1]*this.motion.rise.anchor[i+j]
        this.anchorPose[i+j]=v
        this.origins[i+j]=center ? .5*(v+a[i+j]) : a[i+j]
      }
    }
  }

  step(dt,p,acc,contacts=[],rotation=null,supportScale=1){
    const {x,prev,vel,delta,speed,sets,aim}=this
    if(this.joint)this.syncControls(p)
    if(this.magic){
      // Reweight gravity in the torso frame without scaling the acceleration
      // of the recorded clip, user forces or contact. Input arrays are shared.
      const g=rotation?.gravity??acc,m=this.magic.gravity
      this.localGravity??=new Float64Array(3)
      this.localLoad??=new Float64Array(3)
      this.localGravity[0]=g[0]*m.side
      this.localGravity[1]=g[1]*(g[1]>0?m.up:m.down)
      this.localGravity[2]=g[2]*(g[2]>0?m.front:m.back)
      for(let j=0;j<3;j++)this.localLoad[j]=acc[j]+this.localGravity[j]-g[j]
      acc=this.localLoad
    }
    const f=this.form=this.dimensions(p,this.form.side)
    if(contacts.some(c=>c.side&&c.side!==f.side))contacts=contacts.filter(c=>!c.side||c.side===f.side)
    const item=outfit(p),support=item?p.support*.01*supportScale*restraint(p,f.side):0
    this.lastSupport=support
    if(this.worn!==item){
      this.worn=item
      this.coverage=item&&item.id!==1?garmentWeights(this,item):null
    }
    const area=f.r*f.h/56.25
    const stiffness=(.48+p.elastic/80+p.gland/350)*clamp((.5*area/tissueMass(p,f))**.8,.32,2.6)*resistance(p)
    // This is the only shared whole-body motion term; no regular volume cage
    // is constructed for the surface mode.
    const joint=this.joint
    const collective=joint?joint.advance(this,dt,p,acc,rotation,support):
      Tissue.prototype.advanceSlide.call(this,dt,p,rotation,stiffness,support)
    this.driveSurface(p,support)
    if(joint)joint.localResponse(this)
    prev.set(x)
    const rate=rotation?.rate,accel=rotation?.accel
    const h2=dt*dt,force=this.force
    force.fill(0)
    for(let n=0;n<sets.length;n++){
      const i=n*3,s=sets[n],m=this.mass[i]*(joint?.surfaceMass??1),w=this.mobile[i]
      const hold=support*(this.coverage?this.coverage[i]:1)
      const k=joint?this.spring[i]*joint.stiffness*joint.surfaceK*joint.regionalK[i]*joint.strain[i]/m:
        this.spring[i]*stiffness/1.35/m
      const c=this.damper[i]*(.42+.58*p.viscosity/35)/m*(joint?joint.surfaceD*joint.regionalD[i]:1)
      const tether=(1-w)*410+hold*550+p.ligament*1.3+(joint?.bearing??0)*(1-w)*280
      const damping=c+4+.1*p.drag+hold*8
      const denominator=1+dt*damping+h2*(k+tether)
      for(let j=0;j<3;j++){
        const id=i+j
        // Acceleration about the authored joint centre, expressed in the
        // torso's moving frame. Remove the upright 1 g already in the asset.
        let a=acc[j]+(j===1?981:0)
        if(rotation){
          for(let axis=0;axis<3;axis++){
            const q=3*axis+j
            a-=accel[q]*(this.origins[i+axis]+delta[i+axis])+2*rate[q]*vel[i+axis]
          }
        }
        const g=clamp(a-collective[j],-4300,4300)
        const load=w*(joint ? .60*g+.27*collective[j]+joint.pressure*this.normal[id]*p.volume*.01:
          .83*g+.16*collective[j])
        const dv=(speed[id]+dt*(load-(k+tether)*delta[id]))/denominator
        x[id]=aim[id]+delta[id]+dt*dv
        force[j]+=m*.01*(load-k*delta[id])/this.count
      }
    }
    this.pressing=false
    // Keep the contact query on the volume-corrected surface as well.
    if(contacts.length&&this.protect?.project)this.protect.project()
    const iters=p.iterations
    for(let iter=0;iter<iters;iter++){
      this.constrain(dt,p)
      for(const contact of contacts){
        if(this.native&&contact.ball)this.press(contact,p)
        else Tissue.prototype.contact.call(this,contact,p,dt)
      }
      for(let i=0;i<x.length;i+=3){
        const r=Math.hypot(x[i]-aim[i],x[i+1]-aim[i+1],x[i+2]-aim[i+2])
        const limit=this.limit[i]*(joint?.surfaceTravel??1)
        if(r>limit)for(let j=i;j<i+3;j++)x[j]=aim[j]+(x[j]-aim[j])*limit/r
        if(!joint)x[i]=f.side*Math.max(this.native?Math.min(.075,Math.abs(this.rest[i])):.075,f.side*x[i])
      }
      if(this.spans){
        this.limitShear()
        if(contacts.length&&iter===iters-1)for(let j=0;j<6;j++)this.limitShear()
      }
    }
    if(joint){
      this.protect(p)
      const feedback=joint.feedback
      feedback.fill(0)
      const mesh=this.meshControls
      const threshold=mesh?100*mesh.softVerticesBackForceThresholdDistance:0
      const pressed=!p.geometry||this.pressing||contacts.some(c=>!c.ball)
      if(contacts.length&&pressed)for(let i=0;i<x.length;i+=3){
        let w=this.mobile[i]
        if(threshold){
          const d=Math.hypot(x[i]-aim[i],x[i+1]-aim[i+1],x[i+2]-aim[i+2])
          w*=d>threshold?1-threshold/d:0
        }
        for(let j=0;j<3;j++)feedback[j]+=w*(x[i+j]-aim[i+j])
      }
      const transfer=mesh?5.5*mesh.softVerticesBackForce:11
      const max=mesh?100*mesh.softVerticesBackForceMaxForce/joint.massKg:330
      for(let j=0;j<3;j++)feedback[j]=clamp(feedback[j]*transfer,-max,max)
      if(p.geometry?.useAuxBreastColliders&&!this.magic){
        // Optional rigid press proxy. Project an outer-ring sized sphere
        // onto the primary joint independently of local spring stroke.
        const r=joint.radius
        for(const {ball,radius} of contacts)if(ball){
          const d=[x[this.tip]-ball[0],x[this.tip+1]-ball[1],x[this.tip+2]-r-ball[2]]
          const dist=Math.hypot(...d),overlap=r+(radius||p.radius)-dist
          if(overlap>0&&dist>1e-5)for(let j=0;j<3;j++)
            feedback[j]+=d[j]/dist*Math.min(1800,overlap*p.pressure*3/joint.massKg)
        }
      }
      // A grip can continue to pull on the whole joint when the local
      // springs run out of stroke. Use only the unfulfilled lateral drag.
      for(const c of contacts)if(c.anchor&&c.target&&c.side===f.side){
        const remaining=c.target[0]-c.anchor[0]-this.slide[0]
        const gain=(c.hold??1)*p.grip*.01*clamp((c.radius||p.radius)/8,0,1)
        feedback[0]+=clamp(gain*(remaining*105-9*joint.velocity[0]*joint.lever),-1300,1300)
      }
    }
    for(let i=0;i<x.length;i++){
      const d=x[i]-aim[i]
      speed[i]=clamp((d-delta[i])/dt,-180,180)
      vel[i]=clamp((x[i]-prev[i])/dt,-350,350)
      delta[i]=d
    }
  }

  // Approximate each native collider by the tangent sphere at its target.
  // Positive depth places inheriting colliders further inside the surface.
  press({side,ball,radius},p){
    if(side&&side!==this.form.side)return
    const {x,normal,colliderRadius,prev}=this
    for(let i=0;i<x.length;i+=3){
      const r=colliderRadius[i],R=r+(radius||p.radius)
      const offset=this.colliderOffset?.[i]??r
      const dx=x[i]-normal[i]*offset-ball[0],dy=x[i+1]-normal[i+1]*offset-ball[1],dz=x[i+2]-normal[i+2]*offset-ball[2]
      const d2=dx*dx+dy*dy+dz*dz
      if(d2>=R*R||d2<1e-8)continue
      const dist=Math.hypot(x[i]-ball[0],x[i+1]-ball[1],x[i+2]-ball[2])
      const edge=clamp(1+(R-offset-dist)/Math.max(.25,r*.55),0,1)
      if(edge>0)this.pressing=true
      const scale=(R/Math.sqrt(d2)-1)*p.pressure*.0092*edge*edge*(3-2*edge)
      x[i]+=dx*scale;x[i+1]+=dy*scale;x[i+2]+=dz*scale
      for(let k=i;k<i+3;k++)x[k]+=(prev[k]-x[k])*p.friction*.001
    }
  }

  limitShear(){
    const {spans:s,x,aim:a,mobile}=this
    for(let k=0;k<s.length;k+=3){
      const i=s[k],j=s[k+1],max=.27*s[k+2]
      const u=x[j]-a[j]-x[i]+a[i],v=x[j+1]-a[j+1]-x[i+1]+a[i+1],w=x[j+2]-a[j+2]-x[i+2]+a[i+2]
      const d=u*u+v*v+w*w
      if(d<=max*max)continue
      const step=(1-max/Math.sqrt(d))/Math.max(1e-8,mobile[i]+mobile[j])
      const l=step*mobile[i],r=step*mobile[j]
      x[i]+=u*l;x[i+1]+=v*l;x[i+2]+=w*l
      x[j]-=u*r;x[j+1]-=v*r;x[j+2]-=w*r
    }
  }

  constrain(dt,p){
    const {x,aim,edges,correction:g,weight,normal}=this
    g.fill(0)
    const scale=(dt*120)**2
    const shear=(.10+.19*p.rigidity*.01+.13*p.skin*.01)*(1.1-.6*p.stretch*.01)
    const smooth=clamp(shear*scale,.03,.45)
    // Jacobi corrections on surface gradients, including the short explicit
    // inter-group spring links. Regularization uses relative material motion.
    for(let k=0;k<edges.length;k+=5){
      const i=edges[k],j=edges[k+1],link=edges[k+3]
      const strength=link ? .105 : .17*smooth
      const share=1/(weight[i]+weight[j])
      for(let q=0;q<3;q++){
        const err=(x[j+q]-aim[j+q])-(x[i+q]-aim[i+q])
        const correction=err*strength*share
        g[i+q]+=correction*weight[i]
        g[j+q]-=correction*weight[j]
      }
    }
    // Linearized surface-volume correction: cancel part of the mean normal
    // displacement. Anchored boundaries have proportionally less leverage.
    let flux=0,weightSum=0
    for(let i=0;i<x.length;i+=3){
      const w=this.mobile[i]
      weightSum+=w*w
      for(let j=i;j<i+3;j++)flux+=w*(x[j]-aim[j])*normal[j]
    }
    const pressure=this.magic&&!this.magic.settings.pressure?0:flux/Math.max(1,weightSum)*p.volume*.004*(1-p.compress*.008)
    for(let i=0;i<x.length;i+=3)for(let j=i;j<i+3;j++){
      x[j]+=clamp(g[j]*Math.min(1,8/this.degree[i]),-.28,.28)-pressure*this.mobile[i]*normal[j]
    }
  }

  measureStress(){Tissue.prototype.measureStress.call(this)}
}
