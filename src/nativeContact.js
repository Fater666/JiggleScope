import {nativeArray} from './nativeTorsoData.js'

// The input may already be self-intersecting before the first simulation
// step. Solve only that initial contact on a copy of the posed control mesh.
// This is a discrete, local relaxation, not a modification of the morph bank.
const topologyCaches=[new WeakMap(),new WeakMap()]
function topology(indices,count,whole){
  const topologyCache=topologyCaches[+whole]
  let result=topologyCache.get(indices)
  if(result)return result
  const rows=[],movable=new Uint8Array(count),faces=[]
  const native=count===nativeArray('size').length/3
  const edge=(a,b)=>{
    const row=rows[a]??=[]
    if(!row.includes(b))row.push(b)
  }
  if(native){
    // Use the polygon one-ring, never the diagonal that splits a quad.
    const flat=nativeArray('poly_flat'),delta=nativeArray('size')
    const left=nativeArray('lShldr'),right=nativeArray('rShldr')
    let j=0
    for(const n of nativeArray('poly_sizes')){
      for(let k=0;k<n;k++){
        const a=flat[j+k],b=flat[j+(k+1)%n]
        edge(a,b);edge(b,a)
      }
      j+=n
    }
    const active=[]
    for(const i of nativeArray('ids')){
      const k=3*i
      if(whole||delta[k]||delta[k+1]||delta[k+2])active.push(i)
    }
    for(const i of active){
      movable[i]=1
      for(const j of rows[i])movable[j]=1
    }
    for(const i of nativeArray('ids'))if(Math.max(left[3*i+2],right[3*i+2])>.12)movable[i]=0
  }else{
    movable.fill(1)
    for(let j=0;j<indices.length;j+=3)for(let k=0;k<3;k++){
      const a=indices[j+k],b=indices[j+(k+1)%3]
      edge(a,b);edge(b,a)
    }
  }
  for(let h=0;h<indices.length;h+=3){
    const a=indices[h],b=indices[h+1],c=indices[h+2]
    if(movable[a]||movable[b]||movable[c])faces.push(3*a,3*b,3*c)
  }
  result={rows,movable,faces:Uint32Array.from(faces)}
  topologyCache.set(indices,result)
  return result
}

// A strict segment crossing excludes touching endpoints. The endpoint test
// matters at shared corners, where an opposite edge can still pierce a face.
function pierces(p,i,j,a,b,c){
  if(i===a||i===b||i===c||j===a||j===b||j===c)return false
  const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2]
  const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2]
  const r=p[c]-p[a],s=p[c+1]-p[a+1],t=p[c+2]-p[a+2]
  const nx=y*t-z*s,ny=z*r-x*t,nz=x*s-y*r
  const det=u*nx+v*ny+w*nz
  if(Math.abs(det)<1e-13)return false
  const l=p[i]-p[a],m=p[i+1]-p[a+1],n=p[i+2]-p[a+2]
  const h=(l*nx+m*ny+n*nz)/det
  if(h< -1e-8||h>1+1e-8)return false
  const dx=m*w-n*v,dy=n*u-l*w,dz=l*v-m*u
  const k=(x*dx+y*dy+z*dz)/det
  if(k< -1e-8||h+k>1+1e-8)return false
  const d=(r*dx+s*dy+t*dz)/det
  return d>1e-8&&d<1-1e-8
}

function overlap(p,a,b,c,d,e,f){
  const shared=+(d===a||d===b||d===c)+(e===a||e===b||e===c)+(f===a||f===b||f===c)
  if(shared>=2)return false
  return pierces(p,a,b,d,e,f)||pierces(p,b,c,d,e,f)||pierces(p,c,a,d,e,f)||
    pierces(p,d,e,a,b,c)||pierces(p,e,f,a,b,c)||pierces(p,f,d,a,b,c)
}

// Sweep the posed triangle bounds along X. Keep all three bounds exact on
// each pass. Only a triangle incident to a moved vertex can make new contact.
function contacts(p,{faces:f,movable},sideReference){
  const box=new Float32Array(f.length*2),order=Uint32Array.from({length:f.length/3},(_,i)=>i)
  const dirty=new Uint8Array(order.length)
  return changed=>{
    const hits=new Set()
    for(let h=0;h<f.length;h+=3){
      const a=f[h],b=f[h+1],c=f[h+2]
      const t=h/3
      dirty[t]=!changed||changed[a/3]||changed[b/3]||changed[c/3]
      if(!dirty[t])continue
      for(let j=0;j<3;j++){
        box[h*2+j]=Math.min(p[a+j],p[b+j],p[c+j])
        box[h*2+j+3]=Math.max(p[a+j],p[b+j],p[c+j])
      }
    }
    order.sort((a,b)=>box[6*a]-box[6*b])
    for(let i=0;i<order.length;i++){
      const t=order[i],u=t*6,a=f[3*t],b=f[3*t+1],c=f[3*t+2]
      for(let j=i+1;j<order.length;j++){
        const k=order[j],v=k*6
        if(box[u+3]<box[v])break
        if(!dirty[k]&&!dirty[t])continue
        if(box[u+4]<box[v+1]||box[u+1]>box[v+4]||box[u+5]<box[v+2]||box[u+2]>box[v+5])continue
        const d=f[3*k],e=f[3*k+1],g=f[3*k+2]
        if(overlap(p,a,b,c,d,e,g))for(const q of [a,b,c,d,e,g])if(movable[q/3])hits.add(q/3)
      }
    }
    for(let i=0;i<movable.length;i++){
      if(movable[i]&&Math.abs(sideReference[i*3])>.085&&p[i*3]*sideReference[i*3]<=0)hits.add(i)
    }
    return hits
  }
}

export function resolveNativeContact(original,indices,sideReference,whole=false){
  const p=original.slice(),mesh=topology(indices,p.length/3,whole)
  const {rows,movable}=mesh,check=contacts(p,mesh,sideReference)
  const size=whole?nativeArray('size'):null
  let hits=check()
  if(!hits.size)return p
  const free=new Uint8Array(movable.length),tmp=p.slice()
  for(let level=0;level<20&&hits.size;level++){
    // Feather the local correction into two surrounding rings. Simultaneous
    // updates keep the result independent of vertex order and left / right.
    const blend=new Map()
    for(const i of hits){
      blend.set(i,1)
      for(const j of rows[i])if(movable[j]){
        if(!blend.has(j)||blend.get(j)<.5)blend.set(j,.5)
        for(const k of rows[j])if(movable[k]&&!blend.has(k))blend.set(k,.12)
      }
    }
    free.fill(0)
    const passes=Math.min(6,3+level)
    for(let step=0;step<passes;step++){
      for(const [i,w] of blend){
        free[i]=1
        let x=0,y=0,z=0
        for(const j of rows[i]){
          x+=p[3*j];y+=p[3*j+1];z+=p[3*j+2]
        }
        const inv=1/rows[i].length,k=3*i,r=sideReference[k]
        // Preserve lateral span, keeping the narrow seam itself in place.
        // Non-pectoral folds have no bilateral separation constraint.
        // Relax them in all three axes without imposing a midline gap.
        if(size&&!size[k]&&!size[k+1]&&!size[k+2]){
          tmp[k]=p[k]+(x*inv-p[k])*.5*w
          tmp[k+1]=p[k+1]+(y*inv-p[k+1])*.5*w
          tmp[k+2]=p[k+2]+(z*inv-p[k+2])*.5*w
          continue
        }
        const u=p[k]+(x*inv-p[k])*.13*w
        tmp[k]=Math.abs(r)<=.085?original[k]:Math.sign(r)*Math.max(Math.min(.65*Math.abs(r),.44),u*Math.sign(r))
        tmp[k+1]=p[k+1]+(y*inv-p[k+1])*.66*w
        tmp[k+2]=p[k+2]+(z*inv-p[k+2])*.66*w
      }
      p.set(tmp)
    }
    hits=check(free)
  }
  return p
}
