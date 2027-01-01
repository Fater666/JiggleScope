// Three-axis skinning for the local f_c GenesisFemale pectorals.
// Caller coordinates are X-reflected cm. Relative angles are radians in
// reflected XYZ order. Use the orientation of the morphed *rest* bone.
import {bulgeScale,pectoralBulges} from './pectoralBulgeData.js'

const cache=new WeakMap()
function prepare(weights,side){
  const previous=cache.get(weights)
  if(previous?.side===side)return previous
  const {factors,sparse}=pectoralBulges[side>0?'lPectoral':'rPectoral']
  const bx=new Float32Array(weights.length/3),by=bx.slice()
  for(let i=0;i<sparse.length;i+=3){
    const id=sparse[i]
    bx[id]=sparse[i+1];by[id]=sparse[i+2]
  }
  const entry={side,bx,by,factors}
  cache.set(weights,entry)
  return entry
}

export function skinPectoral(x,ids,weights,pivot,orientation,angles,translation,side){
  const {x:a,y:b,z:c,w:d}=orientation
  const m00=1-2*(b*b+c*c),m01=2*(a*b-c*d),m02=2*(a*c+b*d)
  const m10=2*(a*b+c*d),m11=1-2*(a*a+c*c),m12=2*(b*c-a*d)
  const m20=2*(a*c-b*d),m21=2*(b*c+a*d),m22=1-2*(a*a+b*b)
  const [px,py,pz]=pivot,[rx,ry,rz]=angles
  const {bx,by,factors}=prepare(weights,side)
  // Mirroring X leaves the X angle unchanged and negates Y/Z angles.
  // Choose source positive/negative bulge factors in the unreflected axes.
  const sx=(rx>.01?factors[0]:rx<-.01?factors[1]:0)*rx*bulgeScale
  const sy=(-ry>.01?factors[2]:-ry<-.01?factors[3]:0)*(-ry)*bulgeScale
  for(let i=0;i<ids.length;i++){
    const id=ids[i],k=3*id,wx=weights[k],wy=weights[k+1],wz=weights[k+2]
    if(!(wx||wy||wz||bx[id]||by[id]))continue
    const dx=x[k]-px,dy=x[k+1]-py,dz=x[k+2]-pz
    let u=m00*dx+m10*dy+m20*dz
    let v=m01*dx+m11*dy+m21*dz
    let w=m02*dx+m12*dy+m22*dz
    // The serialized XYZ enum applies Z, then Y, then X to a column vector.
    // This sample has no rigid pectoral vertices. Keep the rigid branch
    // separate because it alone carries full joint translation.
    const rigid=wx>.99999&&wy>.99999&&wz>.99999
    if(wz>0){
      const angle=rigid?rz:rz*wz,C=Math.cos(angle),S=Math.sin(angle)
      const p=u*C-v*S
      v=u*S+v*C;u=p
    }
    if(wy>0){
      const angle=rigid?ry:ry*wy,C=Math.cos(angle),S=Math.sin(angle)
      const p=u*C+w*S
      w=w*C-u*S;u=p
    }
    if(!rigid&&sy&&by[id]){
      const q=1+sy*by[id]
      u*=q;w*=q
    }
    if(wx>0){
      const angle=rigid?rx:rx*wx,C=Math.cos(angle),S=Math.sin(angle)
      const p=v*C-w*S
      w=v*S+w*C;v=p
    }
    if(!rigid&&sx&&bx[id]){
      const q=1+sx*bx[id]
      v*=q;w*=q
    }
    x[k]=px+m00*u+m01*v+m02*w+(rigid?translation[0]:0)
    x[k+1]=py+m10*u+m11*v+m12*w+(rigid?translation[1]:0)
    x[k+2]=pz+m20*u+m21*v+m22*w+(rigid?translation[2]:0)
  }
  return x
}
