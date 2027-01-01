/* Discrete self-intersection diagnostics for the native control mesh. No renderer required.
   Morton order is chosen once per topology, then every AABB is refit to the *posed* coordinates.
   A triangle is active if it touches a live vertex, or a vertex moved by the new static profile.
   Check active against the entire torso, including the actuated arms, waist and fixed midline. */
function spread(v){
 v &= 1023;v=(v|(v<<16))&0x30000ff;v=(v|(v<<8))&0x300f00f
 v=(v|(v<<4))&0x30c30c3;return (v|(v<<2))&0x9249249
}
const tol=1e-8
// Moller-Trumbore segment / triangle. Shared vertices have already been handled in the caller.
function pierce(x,i,j,a,b,c){
 const rx=x[j]-x[i],ry=x[j+1]-x[i+1],rz=x[j+2]-x[i+2]
 const ux=x[b]-x[a],uy=x[b+1]-x[a+1],uz=x[b+2]-x[a+2]
 const vx=x[c]-x[a],vy=x[c+1]-x[a+1],vz=x[c+2]-x[a+2]
 const px=ry*vz-rz*vy,py=rz*vx-rx*vz,pz=rx*vy-ry*vx,det=px*ux+py*uy+pz*uz
 if(Math.abs(det)<1e-14)return false
 const tx=x[i]-x[a],ty=x[i+1]-x[a+1],tz=x[i+2]-x[a+2]
 const u=(tx*px+ty*py+tz*pz)/det
 if(u< -tol||u>1+tol)return false
 const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux
 const v=(rx*qx+ry*qy+rz*qz)/det
 if(v< -tol||u+v>1+tol)return false
 const t=(vx*qx+vy*qy+vz*qz)/det
 return t>tol&&t<1-tol
}
function coplanarAxis(x,l,m,i,j,a,b,c,d,e,f){
 const u=x[j+m]-x[i+m],v=x[i+l]-x[j+l]
 const A=u*x[a+l]+v*x[a+m],B=u*x[b+l]+v*x[b+m],C=u*x[c+l]+v*x[c+m]
 const D=u*x[d+l]+v*x[d+m],E=u*x[e+l]+v*x[e+m],F=u*x[f+l]+v*x[f+m]
 return Math.min(Math.max(A,B,C),Math.max(D,E,F))-Math.max(Math.min(A,B,C),Math.min(D,E,F))>1e-10
}
function coplanar(x,a,b,c,d,e,f,nx,ny,nz){
 const cut=Math.abs(nx)>Math.abs(ny)?(Math.abs(nx)>Math.abs(nz)?0:2):(Math.abs(ny)>Math.abs(nz)?1:2)
 const l=(cut+1)%3,m=(cut+2)%3
 for(const [i,j] of [[a,b],[b,c],[c,a],[d,e],[e,f],[f,d]])if(!coplanarAxis(x,l,m,i,j,a,b,c,d,e,f))return false
 return true
}
function intersects(x,a,b,c,d,e,f){
 const d1=d===a||d===b||d===c,e1=e===a||e===b||e===c,f1=f===a||f===b||f===c
 if(d1+e1+f1>=2)return false
 const ux=x[b]-x[a],uy=x[b+1]-x[a+1],uz=x[b+2]-x[a+2]
 const vx=x[c]-x[a],vy=x[c+1]-x[a+1],vz=x[c+2]-x[a+2]
 const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
 const pd=nx*(x[d]-x[a])+ny*(x[d+1]-x[a+1])+nz*(x[d+2]-x[a+2])
 const pe=nx*(x[e]-x[a])+ny*(x[e+1]-x[a+1])+nz*(x[e+2]-x[a+2])
 const pf=nx*(x[f]-x[a])+ny*(x[f+1]-x[a+1])+nz*(x[f+2]-x[a+2])
 const lo=Math.min(pd,pe,pf),hi=Math.max(pd,pe,pf)
 if(lo>1e-12||hi< -1e-12)return false
 if(lo>=-1e-12&&hi<=1e-12)return coplanar(x,a,b,c,d,e,f,nx,ny,nz)
 if(d1||e1||f1){
   // Only an edge away from the common endpoint can indicate a crossing.
   if(lo>=-1e-12||hi<=1e-12)return false
   const g=d1?d:e1?e:f
   return pierce(x,d1?e:f1?d:f,d1?f:f1?e:d,a,b,c)||pierce(x,a===g?b:c===g?a:c,a===g?c:c===g?b:a,d,e,f)
 }
 return pierce(x,d,e,a,b,c)||pierce(x,e,f,a,b,c)||pierce(x,f,d,a,b,c)||pierce(x,a,b,d,e,f)||pierce(x,b,c,d,e,f)||pierce(x,c,a,d,e,f)
}
export function createChecker(index,neutral){
 const N=index.length/3
 const offsets=Int32Array.from(index,v=>3*v),morton=new Uint32Array(N)
 for(let t=0;t<N;t++){
  const i=offsets[3*t],j=offsets[3*t+1],k=offsets[3*t+2]
  const z=q=>spread(512+Math.floor((neutral[i+q]+neutral[j+q]+neutral[k+q])*5))
  morton[t]=z(0)|(z(1)<<1)|(z(2)<<2)
 }
 const order=Uint32Array.from({length:N},(_,i)=>i).sort((a,b)=>morton[a]-morton[b])
 const size=2**Math.ceil(Math.log2(N)),active=new Uint8Array(size*2)
 const box=new Float32Array(6*size*2),tri=new Int32Array(3*N)
 for(let i=0;i<N;i++)for(let j=0;j<3;j++)tri[3*i+j]=offsets[3*order[i]+j]
 for(let i=N;i<size;i++){const k=(size+i)*6;box[k]=box[k+1]=box[k+2]=Infinity;box[k+3]=box[k+4]=box[k+5]=-Infinity}
 function select(mark){
  for(let i=0;i<N;i++)active[size+i]=mark[tri[3*i]/3]||mark[tri[3*i+1]/3]||mark[tri[3*i+2]/3]
  for(let i=size-1;i>0;i--)active[i]=active[2*i]|active[2*i+1]
 }
 function refit(x){
  for(let t=0;t<N;t++){
   const i=tri[3*t],j=tri[3*t+1],k=tri[3*t+2],h=(size+t)*6
   for(let q=0;q<3;q++){
    box[h+q]=Math.min(x[i+q],x[j+q],x[k+q]);box[h+q+3]=Math.max(x[i+q],x[j+q],x[k+q])
   }
  }
  for(let t=size-1;t>0;t--){
   const h=6*t,i=2*h,j=i+6
   for(let q=0;q<3;q++){
    box[h+q]=Math.min(box[i+q],box[j+q]);box[h+q+3]=Math.max(box[i+q+3],box[j+q+3])
   }
  }
 }
 let x,hit
 function probe(a,b){
  if(!(active[a]||active[b]))return
  if(a===b){
   if(a>=size)return
   probe(a*2,a*2);probe(a*2+1,a*2+1);probe(a*2,a*2+1)
   return
  }
  const i=a*6,j=b*6
  if(box[i]>box[j+3]||box[i+3]<box[j]||box[i+1]>box[j+4]||box[i+4]<box[j+1]||box[i+2]>box[j+5]||box[i+5]<box[j+2])return
  if(a>=size&&b>=size){
    const u=(a-size)*3,v=(b-size)*3
    if(intersects(x,tri[u],tri[u+1],tri[u+2],tri[v],tri[v+1],tri[v+2])){
      const h=order[a-size],k=order[b-size]
      hit.push(h<k?h*N+k:k*N+h)
    }
    return
  }
  if(a<b){probe(2*a,b);probe(2*a+1,b)}
  else {probe(a,2*b);probe(a,2*b+1)}
 }
 function test(p){x=p;hit=[];refit(x);probe(1,1);return hit}
 const faces=key=>[Math.floor(key/N),key%N]
 const verts=t=>Array.from(index.subarray(t*3,t*3+3))
 return {test,select,faces,verts}
}
