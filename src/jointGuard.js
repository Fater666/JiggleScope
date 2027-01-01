import {patchVolume} from './patchVolume.js'
import {AOFIE_Y} from './aofieBinding.js'
import {motionResiduals,rotationOffset} from './studyMotion.js'

// Test the actual projected area on the native, unfiltered control faces.
// Moving a node independently of its assigned vertices can open a crease.
// Shorten the joint stroke, its anchor displacements and the local response
// together, and leave the morph and the surface correspondence untouched.
export function jointGuard(body,asset,binding){
  const {ids,starts,influence,coeff}=binding
  const {indices}=asset,rest=asset.rest.slice(),offsets=new Float32Array(rest.length)
  const active=new Uint8Array(asset.attach.length)
  for(const i of ids)active[i/3]=1
  for(let i=1;i<rest.length;i+=3)rest[i]+=AOFIE_Y
  const {shifts,lateralShifts,arms,shape,lift}=motionResiduals(rest,body,binding)
  const faces=[]
  for(let f=0;f<indices.length;f+=3){
    const a=indices[f],b=indices[f+1],c=indices[f+2]
    if(!active[a]&&!active[b]&&!active[c])continue
    const i=a*3,j=b*3,k=c*3
    const x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
    const u=rest[k]-rest[i],v=rest[k+1]-rest[i+1],w=rest[k+2]-rest[i+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const d=nx*nx+ny*ny+nz*nz
    if(d>1e-12)faces.push(i,j,k,x,y,z,u,v,w,nx/d,ny/d,nz/d)
  }
  const t=new Float64Array(faces)
  function updateOffsets(){
    const {x,slide,joint}=body
    const r=joint.transform(slide)
    for(let k=0;k<ids.length;k++)for(let j=0;j<3;j++){
      let d=(j===0?lateralShifts[k]:shifts[k])*slide[j]+rotationOffset(r,arms,3*k,j)
      if(body.flatten)d+=body.flatten*shape[3*k+j]
      if(slide[1]>0)d+=slide[1]*lift[3*k+j]
      for(let q=starts[k];q<starts[k+1];q++){
        const i=influence[q]+j
        d+=coeff[q]*(x[i]-body.rest[i])
      }
      offsets[ids[k]+j]=d
    }
  }
  // Correct a small local collapse in the original node coordinates first.
  // Pull the area gradient back through the exact skin binding. A target
  // shared by two corners has one combined gradient, never two impulses.
  const row=new Int32Array(active.length).fill(-1)
  for(let h=0;h<ids.length;h++)row[ids[h]/3]=h
  const grad=new Float64Array(body.rest.length),shift=grad.slice(),sum=grad.slice()
  const used=new Set()
  function addCorner(id,gx,gy,gz){
    const r=row[id/3]
    if(r<0)return
    for(let q=starts[r];q<starts[r+1];q++){
      const i=influence[q],w=coeff[q]
      grad[i]+=w*gx;grad[i+1]+=w*gy;grad[i+2]+=w*gz
      used.add(i)
    }
  }
  function relax(i,j,k,u,v,w,l,m,n,nx,ny,nz,end){
    const bx=m*nz-n*ny,by=n*nx-l*nz,bz=l*ny-m*nx
    const cx=ny*w-nz*v,cy=nz*u-nx*w,cz=nx*v-ny*u
    addCorner(i,-bx-cx,-by-cy,-bz-cz)
    addCorner(j,bx,by,bz)
    addCorner(k,cx,cy,cz)
    let norm=0
    for(const p of used)norm+=body.mobile[p]*(grad[p]**2+grad[p+1]**2+grad[p+2]**2)
    const scale=.78*(.215-end)/Math.max(norm,1e-7)
    for(const p of used){
      for(let a=p;a<p+3;a++){
        shift[a]+=scale*body.mobile[p]*grad[a]
        grad[a]=0
      }
    }
    used.clear()
  }
  const volume=body.usePatchVolume?patchVolume(body,asset,binding):null
  function applyLocal(conserve=false){
    const {x,aim,mobile,sets,anchorPose,origins,anchorMap}=body
    for(let i=0;i<x.length;i+=3){
      const d=Math.hypot(shift[i],shift[i+1],shift[i+2])
      if(!d)continue
      const left=.56*Math.sqrt(mobile[i])-sum[i]
      const amount=conserve?d:Math.min(Math.max(left,0),d,.16)
      for(let j=i;j<i+3;j++){
        shift[j]*=amount/d
        x[j]+=shift[j];aim[j]+=shift[j]
      }
      if(!conserve)sum[i]+=amount
    }
    for(let h=0;h<sets.length;h++)for(let axis=0;axis<3;axis++){
      const i=h*3+axis
      for(let j=anchorMap.starts[h];j<anchorMap.starts[h+1];j++){
        anchorPose[i]+=anchorMap.coeff[j]*shift[anchorMap.influence[j]+axis]
      }
      origins[i]=sets[h].center ? .5*(aim[i]+anchorPose[i]):aim[i]
    }
    shift.fill(0)
  }
  function safeFraction(local){
    updateOffsets()
    const o=offsets
    let fraction=1
    for(let h=0;h<t.length;h+=12){
      const i=t[h],j=t[h+1],k=t[h+2]
      const a=o[j]-o[i],b=o[j+1]-o[i+1],c=o[j+2]-o[i+2]
      const d=o[k]-o[i],e=o[k+1]-o[i+1],f=o[k+2]-o[i+2]
      const u=t[h+3]+a,v=t[h+4]+b,w=t[h+5]+c
      const l=t[h+6]+d,m=t[h+7]+e,n=t[h+8]+f
      const nx=t[h+9],ny=t[h+10],nz=t[h+11]
      const end=(v*n-w*m)*nx+(w*l-u*n)*ny+(u*m-v*l)*nz
      if(end>.16)continue
      if(local){
        relax(i,j,k,u,v,w,l,m,n,nx,ny,nz,end)
        fraction=0
        continue
      }
      // Area under uniform displacement scaling is a quadratic.
      const q=(b*f-c*e)*nx+(c*d-a*f)*ny+(a*e-b*d)*nz
      let lo=0,hi=1
      for(let j=0;j<10;j++){
        const s=.5*(lo+hi)
        if(1+s*(end-1-q+s*q)>.17)lo=s
        else hi=s
      }
      fraction=Math.min(fraction,lo)
    }
    return fraction
  }
  function project(){
    if(!volume||!body.joint.surfaceTravel||(body.magic&&!body.magic.settings.pressure))return
    updateOffsets()
    body.spread+=volume(offsets,shift)
    // Move targets, anchors and the current points together. A correction
    // to the bulk shape is not an elastic stretch of the local springs.
    applyLocal(true)
  }
  function protect(){
    const {x,rest:r,slide,joint,anchorPose,anchorRest,aim,origins}=body
    if(volume)project()
    if(volume||slide[1]>0){
      sum.fill(0)
      for(let k=0;k<4;k++){
        if(safeFraction(true)===1)return
        joint.redistributed=true
        applyLocal()
      }
    }
    for(let it=0;it<3;it++){
      const s=safeFraction()
      if(s===1)return
      joint.protected=true
      body.flatten*=s
      for(let j=0;j<3;j++){
        slide[j]*=s
        if(joint.velocity[j]*joint.state[j]>0)joint.velocity[j]*=.45
        joint.state[j]*=s
      }
      for(let i=0;i<x.length;i++){
        x[i]=r[i]+s*(x[i]-r[i])
        aim[i]=r[i]+s*(aim[i]-r[i])
        anchorPose[i]=anchorRest[i]+s*(anchorPose[i]-anchorRest[i])
        origins[i]=body.sets[Math.floor(i/3)].center ? .5*(anchorPose[i]+aim[i]):aim[i]
      }
    }
    updateOffsets()
  }
  if(volume){
    protect.project=project
    protect.readVolume=()=>volume.read(offsets)
  }
  protect.offsets=offsets
  return protect
}
