// Local AofieScene clothing, Lox (CC BY-NC-SA). LooseCropTop by xxxa
// (CC BY-ND) and panty014 by maru01 (CC BY). Keep the pack local.
import * as T from 'three'
import {garmentArray as array,garmentGeometry as geometry,garmentTexture} from './vamGarment.js'
import {AOFIE_Y} from './aofieBinding.js'
import {fabricTangents,vamClothMaterial} from './vamClothMaterial.js'

let pack
function garment(key){
  pack??=JSON.parse(globalThis.jiggleMaps.outfit.textContent)
  return pack[key]
}
const attribute=(data,size=3)=>new T.BufferAttribute(data,size)

export function outfitMaterials(key){
  const part=garment(key)
  return part.slots.map(slot=>{
    const material=vamClothMaterial(slot,(file,srgb)=>garmentTexture(part,file,srgb))
    material.name=part.uid
    return material
  })
}

// Smoothing travels along the garment, never across the neckline. UV chart
// duplicates share the same displacement and the same simulation node.
function smoothField(geo,seam,count){
  const adj=Array.from({length:count},()=>new Set()),idx=geo.index.array
  for(let i=0;i<idx.length;i++){
    const a=seam[idx[i]],b=seam[idx[i%3===2?i-2:i+1]]
    adj[a].add(b);adj[b].add(a)
  }
  const row=[0],list=[]
  for(const links of adj){
    for(const j of links)list.push(3*j)
    row.push(list.length)
  }
  const tmp=new Float32Array(count*3)
  return (x,passes)=>{
    for(let k=0;k<passes;k++){
      for(let j=0;j<count;j++){
        let a=0,b=0,c=0
        for(let q=row[j];q<row[j+1];q++){
          const i=list[q]
          a+=x[i];b+=x[i+1];c+=x[i+2]
        }
        const t=.48/(row[j+1]-row[j]),i=3*j
        tmp[i]=.52*x[i]+t*a;tmp[i+1]=.52*x[i+1]+t*b;tmp[i+2]=.52*x[i+2]+t*c
      }
      x.set(tmp)
    }
  }
}

// Resolve VaM's stored tangent frame once on the registered Genesis mesh.
// The nine missing controls lie just below the display section. Continue
// the same torso translation there and keep those hem anchors stationary.
export function looseCropTop({userData:{source,skin}}){
  const part=garment('top'),{geo,seam}=geometry(part)
  const ids=array(part.body,Uint16Array),raw=array(part.raw),proj=array(part.projection)
  const rest=skin.attributes.original.array,live=skin.attributes.position.array
  const ref=rest.slice(),retained=new Set(source.ids)
  const pivot=source.ids.find(id=>!source.shoulder[id])
  const dy=source.original[3*pivot+1]+AOFIE_Y-source.tpose[3*pivot+1]
  for(const id of ids)if(!retained.has(id)){
    ref[3*id+1]+=dy-AOFIE_Y
    ref[3*id+2]-=1.7
  }
  const field=new Float32Array(raw.length),smooth=smoothField(geo,seam,raw.length/3)
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),t=a.clone(),n=a.clone()
  for(let i=0;i<raw.length;i+=3){
    a.fromArray(ref,3*ids[i]);b.fromArray(ref,3*ids[i+1]);c.fromArray(ref,3*ids[i+2])
    b.sub(a);c.sub(a)
    n.crossVectors(b,c).normalize()
    t.addVectors(b,c).multiplyScalar(1/3)
    a.addScaledVector(t,proj[i+1]).addScaledVector(n,proj[i]).addScaledVector(t.cross(n),proj[i+2])
    a.sub(b.fromArray(raw,i)).toArray(field,i)
  }
  smooth(field,18)
  const original=new Float32Array(3*seam.length)
  for(let j=0;j<seam.length;j++)for(let k=0;k<3;k++){
    const q=seam[j]*3+k
    original[3*j+k]=raw[q]+field[q]
  }
  // The study truncates the neck and the waist. Keep the halter below
  // the cut and gather the hanging hem above the platform.
  const neck=source.rings.find(loop=>loop.every(id=>source.neutral[id*3+1]>0))
  const cap=AOFIE_Y+Math.min(21.3,Math.min(...neck.map(id=>source.neutral[3*id+1]))-.5)
  let high=-Infinity,low=Infinity
  for(let j=1;j<original.length;j+=3){
    high=Math.max(high,original[j]);low=Math.min(low,original[j])
  }
  for(let j=1;j<original.length;j+=3){
    const y=original[j]
    if(y>18)original[j]-=Math.max(0,high-cap+1.2)*(y-18)/(high-18)
    if(y< -5)original[j]+=Math.max(0,-14-low)*(y+5)/(low+5)
  }
  geo.setAttribute('original',attribute(original))
  geo.setAttribute('position',attribute(original.slice()))
  geo.setAttribute('tension',attribute(new Float32Array(seam.length),1))
  geo.setAttribute('edge',attribute(new Float32Array(seam.length).fill(1),1))
  geo.computeVertexNormals()
  const base=original.slice(),bindNormal=geo.attributes.normal.array,normal=bindNormal.slice()
  // Preserve the bind normals while Drape refreshes the lighting normals.
  geo.setAttribute('normal',attribute(normal.slice()))
  function follow(){
    for(let i=0;i<ids.length;i+=3){
      const j=3*ids[i]
      for(let k=0;k<3;k++)field[i+k]=live[j+k]-rest[j+k]
    }
    smooth(field,5)
    normal.set(bindNormal)
    for(let i=0;i<seam.length;i++)for(let k=0;k<3;k++)base[3*i+k]=original[3*i+k]+field[3*seam[i]+k]
  }
  // Smooth only the simulated offsets so that the imported pleats survive.
  function relax(x){
    for(let i=0;i<raw.length;i++)field[i]=x[i]-original[i]
    smooth(field,6)
    for(let i=0;i<raw.length;i++)field[i]+=original[i]
    smooth(field,2)
    for(let j=0;j<seam.length;j++)for(let k=0;k<3;k++)x[3*j+k]=field[3*seam[j]+k]
  }
  // Projection against the live torso can invert tiny faces in a pleat.
  // Stabilize outlier lighting normals on the welded fabric only. Keep the
  // actual contact positions and the separate UV tangent charts intact.
  const tangents=fabricTangents(geo)
  function updateTangents(){
    const v=geo.attributes.normal.array
    field.set(v.subarray(0,field.length))
    smooth(field,8)
    for(let i=0;i<seam.length;i++){
      const j=3*i,k=3*seam[i],x=field[k],y=field[k+1],z=field[k+2]
      const w=Math.max(0,1-2*(x*v[j]+y*v[j+1]+z*v[j+2]))
      if(w===0)continue
      const blend=Math.min(1,w)
      v[j]+=(x-v[j])*blend
      v[j+1]+=(y-v[j+1])*blend
      v[j+2]+=(z-v[j+2])*blend
    }
    geo.normalizeNormals()
    tangents()
  }
  // VaM specifies the collision radius in metres. Part of it is already
  // covered by Drape's contact and cloth thickness.
  return {geo,base,normal,follow,relax,updateTangents,margin:60*Number(part.sim.collisionRadius)}
}

// Transfer the full-body rig's four strongest joint weights and the soft
// channel. The clothing and body use the same movingSurface and skeleton.
export function fullOutfit(body,coarse,movingSurface){
  const {skinIndex,skinWeight,soft}=coarse.attributes
  const parts=['top','bottom'].map(key=>{
    const part=garment(key),{geo,seam}=geometry(part)
    const rest=array(part.full),anchors=array(part.anchors,Uint16Array),weights=array(part.weights)
    const pos=new Float32Array(seam.length*3),blend=new Float32Array(11)
    const indices=new Float32Array(seam.length*4),values=indices.slice(),tissue=new Float32Array(seam.length)
    for(let i=0;i<seam.length;i++){
      const a=seam[i]
      for(let q=0;q<3;q++)pos[3*i+q]=rest[3*a+q]
      blend.fill(0)
      for(let q=0;q<4;q++){
        const id=anchors[4*a+q],w=weights[4*a+q]
        tissue[i]+=w*soft.array[id]
        for(let j=4*id;j<4*id+4;j++)blend[skinIndex.array[j]]+=w*skinWeight.array[j]
      }
      let sum=0
      for(let q=0;q<4;q++){
        let bone=0
        for(let j=1;j<blend.length;j++)if(blend[j]>blend[bone])bone=j
        indices[4*i+q]=bone
        sum+=values[4*i+q]=blend[bone]
        blend[bone]=0
      }
      for(let q=0;q<4;q++)values[4*i+q]/=sum
    }
    geo.setAttribute('position',attribute(pos))
    geo.setAttribute('soft',attribute(tissue,1))
    geo.setAttribute('skinIndex',attribute(indices,4))
    geo.setAttribute('skinWeight',attribute(values,4))
    geo.computeVertexNormals()
    const mesh=new T.SkinnedMesh(geo,outfitMaterials(key))
    mesh.bindMode=body.bindMode
    mesh.bind(body.skeleton,body.bindMatrix)
    mesh.name=part.uid
    mesh.frustumCulled=false
    mesh.castShadow=mesh.receiveShadow=true
    body.parent.add(mesh)
    return {mesh,deform:movingSurface(geo),updateTangents:fabricTangents(geo),color:key==='top'?'tint':'bottomTint'}
  })
  return {
    update(show,p,...args){
      for(const {mesh,deform,updateTangents,color} of parts){
        mesh.visible=show
        if(!show)continue
        for(const mat of mesh.material)mat.color.set(p[color])
        deform(p,...args)
        mesh.geometry.computeVertexNormals()
        updateTangents()
      }
    },
    dispose(){
      for(const {mesh} of parts){
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.forEach(m=>m.dispose())
      }
    }
  }
}
