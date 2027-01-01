// Conservative area projection for the fine fitted surface. Only interpolated
// vertices are free. Targets, anchors and influence vertices stay on their bindings.
// The small active queue propagates a correction only to adjacent triangles.
export function fittedGuard(rest,faces,bindings,sets){
  const n=rest.length/3
  const free=new Uint8Array(n),degree=new Uint16Array(n)
  for(const b of bindings)for(const i of b.ids)free[i/3]=1
  for(const s of sets){
    free[s.target]=free[s.anchor]=0
    for(const i of s.influence)free[i]=0
  }
  const tri=[],norm=[]
  for(let f=0;f<faces.length;f+=3){
    const a=faces[f],b=faces[f+1],c=faces[f+2]
    if(!(free[a]||free[b]||free[c]))continue
    const i=3*a,j=3*b,k=3*c
    const x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
    const u=rest[k]-rest[i],v=rest[k+1]-rest[i+1],w=rest[k+2]-rest[i+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const area=Math.hypot(nx,ny,nz)
    if(area<1e-7)continue
    tri.push(i,j,k);norm.push(nx/area,ny/area,nz/area,.16*area)
    degree[a]++;degree[b]++;degree[c]++
  }
  const idx=Uint32Array.from(tri),normal=Float32Array.from(norm)
  const start=new Uint32Array(n+1)
  for(let i=0;i<n;i++)start[i+1]=start[i]+degree[i]
  const next=start.slice(),near=new Uint32Array(idx.length)
  for(let f=0;f<idx.length;f++)near[next[idx[f]/3]++]=Math.floor(f/3)
  const count=idx.length/3,queue=new Uint32Array(count),pending=new Uint8Array(count)
  let head=0,end=0
  function visit(i){
    for(let j=start[i];j<start[i+1];j++){
      const k=near[j]
      if(pending[k])continue
      pending[k]=1
      queue[end++%count]=k
    }
  }
  return p=>{
    head=0;end=count
    for(let t=0;t<count;t++)queue[t]=t
    pending.fill(1)
    const max=count+24000
    while(head<end&&head<max){
      const t=queue[head++%count],f=t*3,h=t*4
      pending[t]=0
      const i=idx[f],j=idx[f+1],k=idx[f+2]
      const nx=normal[h],ny=normal[h+1],nz=normal[h+2]
      const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2]
      const u=p[k]-p[i],v=p[k+1]-p[i+1],w=p[k+2]-p[i+2]
      const gap=normal[h+3]-nx*(y*w-z*v)-ny*(z*u-x*w)-nz*(x*v-y*u)
      if(gap<=normal[h+3]*.045)continue
      const jx=v*nz-w*ny,jy=w*nx-u*nz,jz=u*ny-v*nx
      const kx=ny*z-nz*y,ky=nz*x-nx*z,kz=nx*y-ny*x
      const ix=-jx-kx,iy=-jy-ky,iz=-jz-kz
      const a=free[i/3],b=free[j/3],c=free[k/3]
      const l=a*(ix*ix+iy*iy+iz*iz)+b*(jx*jx+jy*jy+jz*jz)+c*(kx*kx+ky*ky+kz*kz)
      if(l<1e-9)continue
      const step=Math.min(1.2*gap/l,.1/Math.sqrt(l))
      if(a){p[i]+=step*ix;p[i+1]+=step*iy;p[i+2]+=step*iz;visit(i/3)}
      if(b){p[j]+=step*jx;p[j+1]+=step*jy;p[j+2]+=step*jz;visit(j/3)}
      if(c){p[k]+=step*kx;p[k+1]+=step*ky;p[k+2]+=step*kz;visit(k/3)}
    }
  }
}
