// Stable material domains on the two native surfaces. Distances in cm in the
// moving torso frame, averages per side unless labelled "separation"/"span".
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
export const rd=x=>+x.toFixed(5)
function normal(x,a,b,c){
 const u=x[b]-x[a],v=x[b+1]-x[a+1],w=x[b+2]-x[a+2]
 const i=x[c]-x[a],j=x[c+1]-x[a+1],k=x[c+2]-x[a+2]
 return [v*k-w*j,w*i-u*k,u*j-v*i]
}
function patch(rest,indices,sets){
 const tip=3*sets.find(s=>s.group===3).target
 const ids=new Set(sets.flatMap(s=>[s.target,s.anchor,...s.influence]))
 const vertices=Array.from(ids,i=>3*i)
 const edges=new Map(),tris=[]
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  if(!ids.has(a)||!ids.has(b)||!ids.has(c))continue
  const [u,v,w]=normal(rest,3*a,3*b,3*c),a2=u*u+v*v+w*w
  tris.push([3*a,3*b,3*c,u/a2,v/a2,w/a2,Math.sqrt(a2)])
  for(const [s,t] of [[a,b],[b,c],[c,a]]){
   const key=Math.min(s,t)*65536+Math.max(s,t)
   if(edges.has(key))edges.delete(key);else edges.set(key,[3*s,3*t])
  }
 }
 if(vertices.length!==243||tris.length!==456||edges.size!==28)throw Error('Unexpected patch topology')
 // Use a fixed plate at the perimeter centre, with normal from oriented
 // polygon area. It approximates the wall solely for relative comparisons.
 const origin=[0,1,2].map(k=>avg([...edges.values()].map(([i])=>rest[i+k])))
 const N=[0,0,0]
 for(const [a,b] of edges.values())for(let k=0;k<3;k++){
   const i=(k+1)%3,j=(k+2)%3
   N[k]+=(rest[a+i]-origin[i])*(rest[b+j]-origin[j])-(rest[a+j]-origin[j])*(rest[b+i]-origin[i])
 }
 const L=Math.hypot(...N)
 for(let k=0;k<3;k++)N[k]/=L
 if(N[2]<0)for(let k=0;k<3;k++)N[k]*=-1
 const depth=(x,i)=>N[0]*(x[i]-origin[0])+N[1]*(x[i+1]-origin[1])+N[2]*(x[i+2]-origin[2])
 // Exact area fraction of a planar triangle under a linear threshold.
 function below(a,b,c,t){
   if(t<=a)return 0
   if(t>=c)return 1
   return t<b?(t-a)**2/((b-a)*(c-a)):1-(c-t)**2/((c-b)*(c-a))
 }
 // A fan from every boundary edge to this fixed origin closes the patch.
 // Its triangles have zero tetrahedral volume about that same origin.
 const [cx,cy,cz]=origin
 return x=>{
  const baseZ=(rest[3*2593+2]+rest[3*7217+2])*.5
  let peak=-Infinity,outer=-Infinity,inner=Infinity,close=0,area=0,volume=0,min=Infinity,turned=0
  const side=sets[0].side
  for(const i of vertices){peak=Math.max(peak,x[i+2]);outer=Math.max(outer,side*x[i]);inner=Math.min(inner,side*x[i])}
  const half=.5*(peak+baseZ)
  let lo=Infinity,hi=-Infinity,high=0
  for(const [a,b,c,nx,ny,nz,m] of tris){
   const [u,v,w]=normal(x,a,b,c)
   const det=(x[a]-cx)*u+(x[a+1]-cy)*v+(x[a+2]-cz)*w
   volume+=det/6
   const proj=u*nx+v*ny+w*nz
   min=Math.min(min,proj);if(proj<=0)turned++
   const [d1,d2,d3]=[depth(x,a),depth(x,b),depth(x,c)].sort((a,b)=>a-b)
   // Weight by rest material area, not dense sampling at the front.
   close+=m*(below(d1,d2,d3,2)-below(d1,d2,d3,-2))
   area+=m
   for(const [i,j] of [[a,b],[b,c],[c,a]]){
    const z=x[i+2]-half,s=x[j+2]-half
    if((z>=0)===(s>=0))continue
    const t=z/(z-s),q=side*(x[i]+t*(x[j]-x[i]))
    lo=Math.min(lo,q);hi=Math.max(hi,q);high++
   }
  }
  return {tipX:side*x[tip],tipHeight:x[tip+2]-baseZ,tipY:x[tip+1],peakHeight:peak-baseZ,
    outer,inner,width:outer-inner,crownWidth:high?hi-lo:0,crownInner:lo,crownOuter:hi,
    nearWallPct:100*close/area,volumeMl:Math.abs(volume),turned,minArea:min}
 }
}
export function measures(ref,rest){
 const sides=ref.bySide.map(sets=>patch(rest,ref.indices,sets))
 return x=>{
   const [a,b]=sides.map(fn=>fn(x)),r={}
   for(const k of Object.keys(a))r[k]=rd((a[k]+b[k])*.5)
   r.tipSeparation=rd(a.tipX+b.tipX)
   r.outerSpan=rd(a.outer+b.outer)
   r.minArea=rd(Math.min(a.minArea,b.minArea));r.turned=a.turned+b.turned
   return r
 }
}
