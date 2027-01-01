// Numeric reconstruction of the Person breast HardCopy path. No textures,
// controls or engine dependencies. All index offsets are XYZ component offsets.
// 'sets' may be the body's one-side list or the full native array.
export function createVamWriteback(asset,body,slots) {
  const sets=Array.isArray(body)?body:body.sets
  if(!asset?.rest||!sets?.length)throw Error('Need a native asset and soft sets')
  const count=sets.length,components=3*count
  // Tagged source indices are available even on entries from vamNodesData.
  // A slot's anchor flag is authoritative. Both flag sources agree in a_per.
  const rows=new Map(),centers=new Uint8Array(count),anchors=new Uint32Array(count)
  const targets=anchors.slice()
  const sorted=Array.from(sets.keys()).sort((a,b)=>sets[a].slot-sets[b].slot)
  function assign(v,i){
    if(!Number.isInteger(v)||v<0||3*v>=asset.rest.length)throw Error('Invalid source vertex')
    rows.set(3*v,i*3)
  }
  for(const i of sorted){
    const s=sets[i],slot=slots?.[s.slot]
    if(slot&&slot.influenceType!==2)throw Error('Expected Person HardCopy slots')
    const t=s.sourceTarget??s.target,a=s.sourceAnchor??s.anchor
    centers[i]=Number(slot?.centerBetweenTargetAndAnchor??s.center)
    anchors[i]=3*a;targets[i]=3*t
    assign(t,i)
    if(slot?.autoInfluenceAnchor??s.autoInfluenceAnchor)assign(a,i)
    for(const v of s.sourceInfluence??s.influence)assign(v,i)
  }
  const ids=Uint32Array.from(rows.keys()),influence=Uint16Array.from(rows.values())
  const starts=Uint32Array.from({length:ids.length+1},(_,i)=>i)
  const coeff=new Float32Array(ids.length).fill(1)
  const displacement=new Float32Array(components)

  // Unsmoothed output. With no destination the other side remains zero.
  // Use separate non-overlapping destinations per body or pass one shared
  // freshly cleared array to both writers. No implicit surface-wide spread.
  function scatter(move,out=new Float32Array(asset.rest.length)){
    if(move.length!==components||out.length<asset.rest.length)throw Error('Invalid XYZ buffer')
    for(let j=0;j<ids.length;j++){
      const k=ids[j],i=influence[j]
      out[k]=move[i];out[k+1]=move[i+1];out[k+2]=move[i+2]
    }
    return out
  }
  // Apply only to the current skeletally skinned surface, before smoothing.
  function apply(raw,move,out=raw.slice()){
    if(raw.length<asset.rest.length||move.length!==components||out.length!==raw.length)throw Error('Invalid XYZ buffer')
    // This method writes its OWN points only. Prime a reusable out with raw
    // before applying both sides, so one side never erases the previous one.
    for(let j=0;j<ids.length;j++){
      const k=ids[j],i=influence[j]
      out[k]=raw[k]+move[i];out[k+1]=raw[k+1]+move[i+1];out[k+2]=raw[k+2]+move[i+2]
    }
    return out
  }
  function origins(raw,out=new Float32Array(components)){
    for(let n=0;n<count;n++)for(let c=0;c<3;c++){
      const v=raw[targets[n]+c]
      out[n*3+c]=centers[n]?(v+raw[anchors[n]+c])*.5:v
    }
    return out
  }
  // The native threaded path interpolates both positions in world space.
  // Pass joint and driver in ONE common frame. On a rotating torso transform
  // the resulting vector into render-local space only after interpolation.
  function sample(joint,driver,previousJoint,previousDriver,alpha=1,out=displacement){
    if(joint.length!==components||driver.length!==components||out.length!==components)throw Error('Invalid joint buffers')
    const t=Math.max(0,Math.min(alpha,1))
    if(t<1&&(!previousJoint||!previousDriver))throw Error('Interpolation requires both previous endpoints')
    for(let i=0;i<components;i++){
      const end=joint[i]-driver[i]
      out[i]=t===1?end:(1-t)*(previousJoint[i]-previousDriver[i])+t*end
    }
    return out
  }
  return {ids,starts,influence,coeff,scatter,apply,origins,sample}
}

// Reconstruct one or more HC passes using DAZ polygon co-membership.
// Pass the original quad/triangle corners (poly_flat / poly_sizes). On an
// upper-body extraction, rim is the set of cut edges' vertices held fixed.
// No special attenuation by freedom, midline, anatomy or edited body size.
export function createVamSmoother(asset,corners,sizes,passes=2,beta=.5) {
  const rim=new Set((asset.rings??[]).flat()),rows=new Map()
  let start=0
  for(const n of sizes){
    for(let a=start;a<start+n;a++){
      const id=corners[a]
      if(rim.has(id))continue
      if(!rows.has(id))rows.set(id,new Set())
      const neighbors=rows.get(id)
      for(let b=start;b<start+n;b++)if(corners[b]!==id)neighbors.add(3*corners[b])
    }
    start+=n
  }
  if(start!==corners.length)throw Error('Unexpected polygon table')
  const offsets=[],adjacent=[],starts=[0]
  for(const [id,set] of rows)if(set.size){
    offsets.push(3*id);adjacent.push(...Array.from(set).slice(0,16));starts.push(adjacent.length)
  }
  const d=new Float32Array(asset.rest.length)
  function step(v,result,correct){
    for(let j=0;j<offsets.length;j++){
      const p=offsets[j],a=starts[j],b=starts[j+1]
      let x=0,y=0,z=0
      for(let k=a;k<b;k++){
        const i=adjacent[k]
        x+=v[i];y+=v[i+1];z+=v[i+2]
      }
      const inv=1/(b-a)
      if(!correct){
        d[p]=x*inv-v[p];d[p+1]=y*inv-v[p+1];d[p+2]=z*inv-v[p+2]
      }else{
        result[p]+=(1-beta)*(v[p]-x*inv)
        result[p+1]+=(1-beta)*(v[p+1]-y*inv)
        result[p+2]+=(1-beta)*(v[p+2]-z*inv)
      }
    }
  }
  return positions=>{
    for(let i=0;i<passes;i++){
      step(positions,d,false)
      step(d,positions,true)
    }
    return positions
  }
}
