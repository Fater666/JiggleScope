import {nativeArray} from './nativeTorsoData.js'

// Trim the four open ends in the display pass only. The first 21,556 entries
// keep their original IDs. Only boundary intersections are appended, and
// neither those nor the separate covers enter the physics or overlay sets.
export function displaySections(source){
  const {neutral,figure,indices,lines}=source,tpose=source.tpose??nativeArray(figure)
  const n=neutral.length/3,values=new Float64Array(n)
  // Keep the cap strictly inside the open neck ring on shorter rigs.
  const neck=source.rings?.find(loop=>loop.every(i=>neutral[i*3+1]>0))
  const top=neck?Math.min(21.3,Math.min(...neck.map(i=>neutral[3*i+1]))-.5):21.3
  for(const k of source.ids){
    const i=k*3,x=Math.abs(tpose[i]),y=neutral[i+1]
    values[k]=x>22?38-x:Math.min(y+18.8,top-y)
  }
  const cache=new Map(),cuts=[],tri=[],sourceFaces=[],wire=[],covers=[],rings=[]
  function intersect(a,b){
    const key=Math.min(a,b)*65536+Math.max(a,b)
    if(cache.has(key))return cache.get(key)
    const j=n+cuts.length
    cuts.push({a:3*a,b:3*b,t:values[a]/(values[a]-values[b])})
    cache.set(key,j)
    return j
  }
  for(let i=0;i<lines.length;i+=2){
    const a=lines[i],b=lines[i+1],u=values[a]>=0,v=values[b]>=0
    if(u||v)wire.push(u?a:intersect(a,b),v?b:intersect(a,b))
  }
  const border=new Map()
  for(let i=0;i<indices.length;i+=3){
    const face=[]
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3]
      if(values[a]>=0)face.push(a)
      if((values[a]>=0)!==(values[b]>=0))face.push(intersect(a,b))
    }
    for(let j=1;j+1<face.length;j++){
      tri.push(face[0],face[j],face[j+1]);sourceFaces.push(i)
    }
    for(let j=0;j<face.length;j++){
      const a=face[j],b=face[(j+1)%face.length]
      if(a>=n&&b>=n)border.set(a,b)
    }
  }
  while(border.size){
    const loop=[]
    let v=border.keys().next().value
    while(border.has(v)){
      loop.push(v)
      const next=border.get(v)
      border.delete(v)
      v=next
    }
    if(loop[0]!==v)throw Error('Broken trim loop')
    const center=n+cuts.length+rings.length
    for(let j=0;j<loop.length;j++)covers.push(center,loop[(j+1)%loop.length],loop[j])
    rings.push(loop)
  }
  function extend(x){
    let i=n*3
    for(const {a,b,t} of cuts){
      for(let j=0;j<3;j++)x[i++]=x[a+j]+(x[b+j]-x[a+j])*t
    }
    for(const loop of rings)for(let j=0;j<3;j++){
      let sum=0
      for(const v of loop)sum+=x[3*v+j]
      x[i++]=sum/loop.length
    }
  }
  return {count:n+cuts.length+rings.length,tri,wire,covers,extend,sourceFaces,cuts}
}
