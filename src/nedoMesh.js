import {Vector3} from 'three'

// Coarsen in the original cut pattern's face order. Spatial neighbours
// across a gap or an open clasp must never acquire a synthetic edge.
export function nedoMesh({rest,owner,layer}){
  const index=layer.geo.index.array,n=rest.length/3
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  const edges=new Set(),faces=new Set(),triangles=[],nodes=[],ids=new Int32Array(n).fill(-1)
  for(let i=0;i<index.length;i+=3){
    const u=owner[index[i]],v=owner[index[i+1]],w=owner[index[i+2]]
    if(u===v||v===w||u===w)continue
    // A directed edge can be used once. Also reject a second copy of
    // a triangle in reverse winding, which would otherwise pass this test.
    const ab=u*n+v,bc=v*n+w,ca=w*n+u
    if(edges.has(ab)||edges.has(bc)||edges.has(ca))continue
    const lo=Math.min(u,v,w),hi=Math.max(u,v,w),mid=u+v+w-lo-hi
    const key=(lo*n+mid)*n+hi
    if(faces.has(key))continue
    a.fromArray(rest,3*u);b.fromArray(rest,3*v);c.fromArray(rest,3*w)
    const longest2=Math.max(a.distanceToSquared(b),a.distanceToSquared(c),b.distanceToSquared(c))
    const twiceArea=b.sub(a).cross(c.sub(a)).length()
    // Reject tiny elements (cm²) and slivers whose minimum altitude is
    // under 8% of the longest side, before inverting the rest matrices.
    if(!(twiceArea>Math.max(.01,.08*longest2)))continue
    faces.add(key)
    edges.add(ab);edges.add(bc);edges.add(ca)
    for(const id of [u,v,w]){
      if(ids[id]<0)ids[id]=nodes.push(id*3)-1
      triangles.push(ids[id])
    }
  }
  // Omit zero-mass nodes and keep retained source offsets for scatter/gather.
  const positions=new Float32Array(nodes.length*3)
  for(let i=0;i<nodes.length;i++)for(let k=0;k<3;k++)positions[3*i+k]=rest[nodes[i]+k]*.01
  return {positions,triangles:Uint32Array.from(triangles),nodes:Uint32Array.from(nodes)}
}
