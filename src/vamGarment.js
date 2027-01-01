import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'

export function garmentArray(data,Type=Float32Array){
  const bytes=inflateSync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
  return new Type(bytes.buffer,bytes.byteOffset,bytes.byteLength/Type.BYTES_PER_ELEMENT)
}

export function garmentGeometry(part){
  const geo=new T.BufferGeometry(),seam=garmentArray(part.seam,Uint16Array)
  geo.setAttribute('uv',new T.BufferAttribute(garmentArray(part.uv),2))
  geo.setIndex(new T.BufferAttribute(garmentArray(part.index,Uint16Array),1))
  let start=0
  for(const [slot,count] of part.groups.entries()){
    geo.addGroup(start,count,slot)
    start+=count
  }
  return {geo,seam}
}

// The UV charts and every material preset that uses a file share a texture.
const textures=new Map()
export function garmentTexture(pack,file,srgb){
  if(typeof Image==='undefined')return null
  const key=pack.package+'/'+file
  if(!textures.has(key)){
    const mime=file.endsWith('.png')?'png':'jpeg'
    const map=new T.TextureLoader().load('data:image/'+mime+';base64,'+pack.maps[file])
    map.name=file
    if(srgb)map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    map.wrapS=map.wrapT=T.RepeatWrapping
    textures.set(key,map)
  }
  return textures.get(key)
}
