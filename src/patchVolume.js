// Closed surface constraint in centimetres. Select the 243 material points
// per side from the Person sets. Close the 28 boundary edges to a fixed
// reference centre. Their contribution to the determinant is then zero.
export function patchVolume(body,asset,binding){
  const selected=new Set(body.sets.flatMap(s=>[s.target,s.anchor,...s.influence]))
  const ids=Uint32Array.from(selected),local=new Map(Array.from(ids,(v,k)=>[v,3*k]))
  const tri=[],edges=new Map(),ix=asset.indices
  for(let f=0;f<ix.length;f+=3){
    const a=ix[f],b=ix[f+1],c=ix[f+2]
    if(!selected.has(a)||!selected.has(b)||!selected.has(c))continue
    tri.push(local.get(a),local.get(b),local.get(c))
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(u,v)*65536+Math.max(u,v)
      if(!edges.delete(key))edges.set(key,u)
    }
  }
  if(ids.length!==243||tri.length!==456*3||edges.size!==28)throw Error('Unexpected Person volume topology')
  const centre=[0,0,0]
  for(const v of edges.values())for(let k=0;k<3;k++)centre[k]+=asset.rest[3*v+k]/edges.size
  const rest=new Float64Array(3*ids.length),x=rest.slice(),mode=x.slice()
  for(const [index,id] of ids.entries())for(let k=0;k<3;k++)rest[index*3+k]=asset.rest[id*3+k]-centre[k]

  // Two smooth displacement modes. Use the original binding for all surface
  // derivatives. The axial mode lets the rib cage resist further compression
  // when there is insufficient space for in-plane expansion.
  const node=new Float64Array(body.rest.length)
  const {weight}=body.motion,{center,radius}=body.joint
  for(let i=0;i<node.length;i+=3){
    node[i]=weight[i]*(body.rest[i]-center[0])/radius
    node[i+1]=weight[i]*(body.rest[i+1]-center[1])/radius
    node[i+2]=weight[i]
  }
  const {starts,coeff,influence}=binding
  for(let h=0;h<binding.ids.length;h++){
    const i=local.get(binding.ids[h]/3)
    if(i===undefined)continue
    for(let q=starts[h];q<starts[h+1];q++)for(let k=0;k<3;k++)mode[i+k]+=coeff[q]*node[influence[q]+k]
  }
  const faces=Uint16Array.from(tri)
  // Each determinant is affine in the depth displacement and quadratic
  // in the in-plane displacement. Evaluate its exact two derivatives.
  let planar,axial
  function volume6(v){
    let sum=0,dxy=0,dz=0
    for(let h=0;h<faces.length;h+=3){
      const a=faces[h],b=faces[h+1],c=faces[h+2]
      const ax=v[a],ay=v[a+1],az=v[a+2],bx=v[b],by=v[b+1],bz=v[b+2],cx=v[c],cy=v[c+1],cz=v[c+2]
      const za=bx*cy-by*cx,zb=cx*ay-cy*ax,zc=ax*by-ay*bx
      sum+=az*za+bz*zb+cz*zc
      dz+=mode[a+2]*za+mode[b+2]*zb+mode[c+2]*zc
      dxy+=mode[a]*(by*cz-bz*cy)+mode[a+1]*(bz*cx-bx*cz)
          +mode[b]*(cy*az-cz*ay)+mode[b+1]*(cz*ax-cx*az)
          +mode[c]*(ay*bz-az*by)+mode[c+1]*(az*bx-ax*bz)
    }
    planar=dxy;axial=dz
    return sum
  }
  const target=volume6(rest)
  function project(offsets,shift){
    for(let j=0;j<ids.length;j++){
      const i=ids[j]*3
      for(let k=0;k<3;k++)x[j*3+k]=rest[j*3+k]+offsets[i+k]
    }
    let spread=0,support=0
    for(let iter=0;iter<4;iter++){
      const error=target-volume6(x)
      if(Math.abs(error)<Math.abs(target)*1e-5)break
      const denom=planar*planar+axial*axial
      if(denom<1e-7)break
      const step=Math.sign(error)*Math.min(radius/2/Math.sqrt(denom),Math.abs(error)/denom)
      const q=step*planar,r=step*axial
      for(let i=0;i<x.length;i+=3){
        x[i]+=q*mode[i];x[i+1]+=q*mode[i+1];x[i+2]+=r*mode[i+2]
      }
      spread+=q;support+=r
    }
    for(let i=0;i<node.length;i+=3){
      shift[i]=spread*node[i];shift[i+1]=spread*node[i+1];shift[i+2]=support*node[i+2]
    }
    return spread
  }
  // Re-evaluate on the guarded positions, including any contact correction.
  const result={width:0,ratio:0}
  project.read=offsets=>{
    let lo=Infinity,hi=-Infinity
    for(let j=0;j<ids.length;j++){
      const i=ids[j]*3
      for(let k=0;k<3;k++)x[j*3+k]=rest[j*3+k]+offsets[i+k]
      lo=Math.min(lo,x[3*j]);hi=Math.max(hi,x[3*j])
    }
    result.width=hi-lo
    result.ratio=volume6(x)/target
    return result
  }
  return project
}
