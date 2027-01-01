import {Quaternion,Vector3} from 'three'
import {postures} from './aofiePostureData.js'

const clips=Object.fromEntries(Object.entries(postures).map(([mode,encoded])=>{
  const data=new Float32Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer)
  return [mode,{count:data.length/10,data}]
}))
const restArms=[-1,1].map(sign=>new Vector3(.342*sign,-.94,.070).normalize())
const pivots=[[-15.7,13.4,-5.3],[15.7,13.4,-5.3],[0,-12,-1]]
const cycle=Math.PI*2

// Sample the same four frames as TorsoPlayer. Sampling stays independent of
// frame rate, seeking direction, and the number of times a frame is rendered.
function sample(mode,phase,frame,direction,turns){
  const {count,data}=clips[mode]
  const t=((phase/cycle*count)%count+count)%count,i=Math.floor(t),s=t-i
  const a=10*((i+count-1)%count),b=10*i,c=10*((i+1)%count),d=10*((i+2)%count)
  for(let k=0;k<10;k++){
    const l=data[a+k],v=data[b+k],w=data[c+k],r=data[d+k]
    frame[k]=v+.5*s*(w-l+s*(2*l-5*v+4*w-r+s*(3*(v-w)+r-l)))
  }
  for(let k=0;k<2;k++){
    direction.fromArray(frame,k*3).normalize()
    turns[k].setFromUnitVectors(restArms[k],direction)
  }
  if(mode==='sample')turns[2].identity()
  else turns[2].fromArray(frame,6).normalize()
}

function waistWeight(y){
  const t=Math.min(1,Math.max(0,(-9.3-y)/10))
  return t*t*(3-2*t)
}

// The solver protects the chest before the secondary arm track runs.
// During a large swing, that track can still turn a face at the armhole
// through its anchored neighbour. Keep the solver positions and shorten
// only the additional motion on that side of the shoulder blend.
function armhole({rest,indices,shoulder,attach}){
  // Two adjacent faces can overlap before either reaches zero area.
  // Leave room for the hinge between the arm track and the moving skin.
  const minArea=.13
  const faces=[[],[]],moving=[[],[]]
  const before=new Float32Array(rest.length)
  const live=i=>shoulder[i]>.0001&&attach[i]>.0005
  const pinned=i=>!shoulder[i]&&attach[i]>0
  for(let h=0;h<indices.length;h+=3){
    const a=indices[h],b=indices[h+1],c=indices[h+2]
    if(!(live(a)||live(b)||live(c))||!(pinned(a)||pinned(b)||pinned(c)))continue
    const i=3*a,j=3*b,k=3*c
    const x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
    const u=rest[k]-rest[i],v=rest[k+1]-rest[i+1],w=rest[k+2]-rest[i+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const area2=nx*nx+ny*ny+nz*nz
    if(area2>1e-12)faces[+(rest[i]>0)].push(i,j,k,nx/area2,ny/area2,nz/area2)
  }
  for(let i=0;i<shoulder.length;i++)if(live(i))moving[+(rest[3*i]>0)].push(3*i)
  function save(p,side){
    for(const i of moving[side])for(let q=i;q<i+3;q++)before[q]=p[q]
  }
  function limit(p,side){
    let amount=1
    const t=faces[side]
    for(let h=0;h<t.length;h+=6){
      const i=t[h],j=t[h+1],k=t[h+2],nx=t[h+3],ny=t[h+4],nz=t[h+5]
      const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2]
      const u=p[k]-p[i],v=p[k+1]-p[i+1],w=p[k+2]-p[i+2]
      const area=nx*(y*w-z*v)+ny*(z*u-x*w)+nz*(x*v-y*u)
      if(area>=minArea)continue
      const a=live(i/3)?before:p,b=live(j/3)?before:p,c=live(k/3)?before:p
      const dx=b[j]-a[i],dy=b[j+1]-a[i+1],dz=b[j+2]-a[i+2]
      const du=c[k]-a[i],dv=c[k+1]-a[i+1],dw=c[k+2]-a[i+2]
      // Projected area is quadratic along a linear blend of the two poses.
      let lo=0,hi=amount
      for(let l=0;l<10;l++){
        const s=(lo+hi)/2,r=1-s
        const X=dx*r+x*s,Y=dy*r+y*s,Z=dz*r+z*s
        const U=du*r+u*s,V=dv*r+v*s,W=dw*r+w*s
        if(nx*(Y*W-Z*V)+ny*(Z*U-X*W)+nz*(X*V-Y*U)>minArea)lo=s
        else hi=s
      }
      amount=lo
    }
    if(amount<1)for(const i of moving[side])for(let q=i;q<i+3;q++){
      p[q]=before[q]+amount*(p[q]-before[q])
    }
  }
  return {save,limit}
}

export function createAofiePosture(asset,yOffset=0){
  const {rest,shoulder,attach,pivots:rig=pivots,ids}=asset
  const guard=asset.native?armhole(asset):null
  const lists=[[],[],[]]
  for(let j=0;j<(ids?.length??rest.length/3);j++){
    const i=3*(ids?ids[j]:j)
    const active=attach[i/3]>.0005?1:0
    const w=shoulder[i/3]
    if(w>.0001)lists[rest[i]<0?0:1].push(i,w,active)
    else{
      const waist=ids&&attach[i/3]>0?0:waistWeight(rest[i+1])
      if(waist>.0001)lists[2].push(i,waist,active)
    }
  }
  const bones=lists.map(list=>Float64Array.from(list))
  const frame=new Float64Array(10),direction=new Vector3()
  const turns=pivots.map(()=>new Quaternion())
  const previous=pivots.map(()=>new Quaternion())

  // Input is the current deformed welded surface, copied afresh each frame.
  // An optional transition uses another sample, never the last displayed mesh.
  return function apply(positions,mode,phase,transition){
    if(!Object.hasOwn(clips,mode)||!Number.isFinite(phase))return
    sample(mode,phase,frame,direction,turns)
    if(transition?.blend<1){
      const {fromMode,fromPhase,blend}=transition
      if(Object.hasOwn(clips,fromMode)&&Number.isFinite(fromPhase)){
        sample(fromMode,fromPhase,frame,direction,previous)
      }else for(const q of previous)q.identity()
      for(let k=0;k<3;k++)turns[k].slerp(previous[k],1-Math.max(0,blend))
    }
    for(let k=0;k<3;k++){
      const q=turns[k],ids=bones[k],[cx,cy,cz]=rig[k]
      const theta=Math.acos(Math.min(1,Math.abs(q.w)))
      if(theta<1e-6)continue
      if(guard&&k<2)guard.save(positions,k)
      const inv=(q.w<0?-1:1)/Math.sin(theta)
      for(let j=0;j<ids.length;j+=3){
        const i=ids[j],angle=theta*ids[j+1],w=Math.cos(angle),s=Math.sin(angle)*inv
        const u=q.x*s,v=q.y*s,t=q.z*s
        const live=ids[j+2],src=live?positions:rest
        const x=src[i]-cx,y=src[i+1]-cy-(live?yOffset:0),z=src[i+2]-cz
        const xx=2*(v*z-t*y),yy=2*(t*x-u*z),zz=2*(u*y-v*x)
        positions[i]=x+cx+w*xx+v*zz-t*yy
        positions[i+1]=y+cy+w*yy+t*xx-u*zz+yOffset
        positions[i+2]=z+cz+w*zz+u*yy-v*xx
      }
      if(guard&&k<2)guard.limit(positions,k)
    }
  }
}
