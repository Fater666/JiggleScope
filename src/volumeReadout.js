// Observation only. Integrate the skinned control patch with a fixed fan
// to its rest boundary centre, using the same convention as pressure-metrics.
export function observeVolume(indices,base,writer){
  const ids=writer.ids,mark=new Set(ids),faces=[],edge=new Map()
  for(let f=0;f<indices.length;f+=3){
    const i=indices[f]*3,j=indices[f+1]*3,k=indices[f+2]*3
    if(!mark.has(i)||!mark.has(j)||!mark.has(k))continue
    faces.push(i,j,k)
    for(const [a,b] of [[i,j],[j,k],[k,i]]){
      const key=Math.min(a,b)*65536+Math.max(a,b)
      if(!edge.delete(key))edge.set(key,a)
    }
  }
  const c=[0,0,0]
  for(const i of edge.values())for(let j=0;j<3;j++)c[j]+=base[i+j]/edge.size
  const t=Uint32Array.from(faces)
  function volume(x){
    let sum=0
    for(let h=0;h<t.length;h+=3){
      const i=t[h],j=t[h+1],k=t[h+2]
      const a=x[i]-c[0],b=x[i+1]-c[1],d=x[i+2]-c[2]
      const u=x[j]-x[i],v=x[j+1]-x[i+1],w=x[j+2]-x[i+2]
      const r=x[k]-x[i],s=x[k+1]-x[i+1],z=x[k+2]-x[i+2]
      sum+=a*(v*z-w*s)+b*(w*r-u*z)+d*(u*s-v*r)
    }
    return sum/6
  }
  const ref=volume(base)
  return x=>{
    let lo=Infinity,hi=-Infinity
    for(const i of ids){lo=Math.min(lo,x[i]);hi=Math.max(hi,x[i])}
    return {width:hi-lo,ratio:volume(x)/ref}
  }
}
