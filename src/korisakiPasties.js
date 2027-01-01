// Korisaki · Pasties v2 (CC BY), https://hub.virtamate.com/resources/pasties.19880/
// Preserve both meshes, their UV charts and the material presets. Bind once
// in Genesis space so that changing pose never changes the attachment points.
import * as T from 'three'
import {garmentArray as unpack,garmentGeometry,garmentTexture} from './vamGarment.js'
import {fabricTangents,vamClothMaterial} from './vamClothMaterial.js'
import {pastiePreset,pastiesPack} from './pastieStyles.js'
import {peel,sideBit} from './fasteners.js'

const V=T.Vector3
let template
function referenceSkin(indices){
  if(template)return template
  const {reference}=pastiesPack()
  const ids=unpack(reference.ids,Uint16Array),xyz=unpack(reference.xyz)
  const points=[],faces=[[],[]]
  for(const [i,id] of ids.entries())points[id]=new V().fromArray(xyz,3*i)
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(!points[a]||!points[b]||!points[c])continue
    faces[+(points[a].x>0)].push({tri:new T.Triangle(points[a],points[b],points[c]),ids:[a,b,c]})
  }
  return template={points,faces}
}

// Recover VaM's local tangent offsets (including bevel thickness). Some wrap
// coordinates extrapolate beyond their triangle. Reproject on the reference
// skin before deformation, keeping the live weights convex even on sharp bends.
function bind(part,indices,scale){
  const {points,faces}=referenceSkin(indices)
  const body=unpack(part.body,Uint16Array),projection=unpack(part.projection)
  const raw=unpack(part.raw),centers=[new V(),new V()],counts=[0,0]
  const point=new V(),b=new V(),c=new V(),n=new V(),t=new V(),closest=new V()
  for(let j=0;j<raw.length;j+=3){
    const side=+(raw[j]>0)
    centers[side].add(point.fromArray(raw,j))
    counts[side]++
  }
  centers.forEach((center,i)=>center.divideScalar(counts[i]))
  const weights=new Float32Array(body.length),lift=new Float32Array(body.length/3)
  for(let j=0;j<body.length;j+=3){
    const a=points[body[j]],side=+(raw[j]>0)
    b.subVectors(points[body[j+1]],a)
    c.subVectors(points[body[j+2]],a)
    n.crossVectors(b,c).normalize()
    t.addVectors(b,c).multiplyScalar(1/3)
    point.copy(a).addScaledVector(t,projection[j+1]).addScaledVector(t.cross(n),projection[j+2])
    point.sub(centers[side]).multiplyScalar(scale).add(centers[side])
    let best=Infinity,hit
    for(const face of faces[side]){
      const distance=face.tri.closestPointToPoint(point,closest).distanceToSquared(point)
      if(distance<best){best=distance;hit=face}
    }
    hit.tri.closestPointToPoint(point,closest)
    hit.tri.getBarycoord(closest,t).toArray(weights,j)
    body.set(hit.ids,j)
    lift[j/3]=Math.abs(projection[j])
  }
  return {body,weights,lift,raw}
}

const materials=new Map()
function style(preset){
  if(!materials.has(preset.key)){
    const mat=vamClothMaterial(preset.slots[0],(file,srgb)=>garmentTexture(pastiesPack(),file,srgb))
    mat.name=preset.key
    materials.set(preset.key,mat)
  }
  return materials.get(preset.key)
}

// Raycaster hits the whole underlying disk, including holes in a star or X.
let sampler
function opaque(material,uv){
  const map=material.alphaMap
  if(!map?.image)return true
  if(!sampler){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1
    sampler=canvas.getContext('2d',{willReadFrequently:true})
  }
  const img=map.image
  sampler.drawImage(img,Math.floor(uv.x*img.width),Math.floor((1-uv.y)*img.height),1,1,0,0,1,1)
  return sampler.getImageData(0,0,1,1).data[1]>=255*material.alphaTest
}

export function korisakiPasties(skin,p,apex){
  const preset=pastiePreset(p.pasties),part=pastiesPack().parts[preset.part]
  const {geo,seam}=garmentGeometry(part),material=style(preset)
  const {body,weights,lift,raw}=bind(part,skin.index.array,p.patchSize/5.5)
  const {original,position,normal}=skin.attributes
  const rest=new Float32Array(seam.length*3),live=rest.slice()
  const attr=new T.BufferAttribute(live,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',attr)
  geo.setAttribute('original',new T.BufferAttribute(rest,3))
  if(p.peeled){
    const faces=geo.index.array
    // The source's single draw group spans both sides. Tangent generation
    // must use only the indices that remain after a side is removed.
    geo.clearGroups()
    geo.setIndex(new T.BufferAttribute(faces.filter(id=>!(sideBit(raw[3*seam[id]])&p.peeled)),1))
  }
  const v=new V(),n=new V(),tmp=new V()
  function project(xyz,out,normals){
    for(let i=0;i<seam.length;i++){
      const j=3*seam[i]
      v.set(0,0,0);n.set(0,0,0)
      for(let k=j;k<j+3;k++){
        v.addScaledVector(tmp.fromArray(xyz,3*body[k]),weights[k])
        if(normals)n.addScaledVector(tmp.fromArray(normals,3*body[k]),weights[k])
      }
      v.addScaledVector(n.normalize(),lift[seam[i]]).toArray(out,3*i)
    }
  }
  project(original.array,rest)
  live.set(rest)
  geo.computeVertexNormals()
  const tangents=fabricTangents(geo)
  function follow(params,action){
    material.color.set(params.patchTint)
    // Keep an opaque disk while the browser decodes a new cutout mask.
    if(material.alphaMap)material.uniforms.cutoff.value=material.alphaMap.image?material.alphaTest:-1
    project(position.array,live,normal.array)
    if(action?.kind==='peel')peel(geo,action,apex,params.patchSize)
    attr.needsUpdate=true
    geo.computeVertexNormals()
    tangents()
    geo.boundingSphere=null
  }
  return {geo,material,follow,contains:uv=>opaque(material,uv)}
}
