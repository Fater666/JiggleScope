import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'

// Impose a ceiling on uploads, never enlarge a smaller source. In particular
// the scene explicitly overrides the inherited limb specular map with Blank.
const imageSizes={torsoD:4096,limbsD:4096,decal:4096,veins:4096,limbsS:160,mask:1024,torsoCompare:1024,limbsCompare:2048}
const bcFormats={torsoN:'DXT5',limbsN:'DXT5',torsoS:'DXT1',torsoG:'DXT1',limbsG:'DXT1'}
const masks=new Set(['mask','torsoCompare','limbsCompare'])
// Clean synthetic 1×1 fallbacks when optional proprietary game maps or compare
// masks are omitted (e.g. the public CC-only texture pack).
const solidFallbacks={
  mask:[255,255,255,255],torsoCompare:[255,255,255,255],limbsCompare:[255,255,255,255],
  torsoN:[128,128,128,255],limbsN:[128,128,128,255],
  torsoS:[64,64,64,255],torsoG:[36,36,36,255],limbsG:[36,36,36,255]
}

function bytes(str){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(str)
  const binary=atob(str),out=new Uint8Array(binary.length)
  for(let i=0;i<out.length;i++)out[i]=binary.charCodeAt(i)
  return out
}

function rgb565(colors,i,code){
  const r=code>>11,g=code>>5&63,b=code&31
  colors[i]=(r<<3)|(r>>2)
  colors[i+1]=(g<<2)|(g>>4)
  colors[i+2]=(b<<3)|(b>>2)
}

// Portable fallback for devices without WEBGL_compressed_texture_s3tc.
// BC1 is the RGB variant here. BC3 stores the normal's X channel in alpha.
export function decodeSamBlocks(data,size,bc3){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const out=new Uint8Array(size*size*4),colors=new Uint8Array(12),alpha=new Uint8Array(8)
  let offset=0
  for(let y=0;y<size;y+=4)for(let x=0;x<size;x+=4){
    if(bc3){
      const a=alpha[0]=data[offset],b=alpha[1]=data[offset+1]
      const end=a>b?7:5
      alpha[6]=0;alpha[7]=255
      for(let j=1;j<end;j++)alpha[j+1]=Math.floor(((end-j)*a+j*b)/end)
      offset+=8
    }
    const c0=view.getUint16(offset,true),c1=view.getUint16(offset+2,true)
    rgb565(colors,0,c0);rgb565(colors,3,c1)
    for(let k=0;k<3;k++){
      const a=colors[k],b=colors[k+3]
      if(bc3||c0>c1){
        colors[k+6]=Math.floor((a*2+b)/3)
        colors[k+9]=Math.floor((a+b*2)/3)
      }else{
        colors[k+6]=(a+b)>>1
        colors[k+9]=0
      }
    }
    let rgb=view.getUint32(offset+4,true),indices=0
    for(let row=0;row<4;row++){
      // Refresh the 3-bit indices in two 24-bit groups to avoid 32-bit overflow.
      if(bc3&&(row&1)===0)indices=view.getUint32(offset-6+(row>>1)*3,true)
      for(let col=0;col<4;col++){
        const i=3*(rgb&3)
        if(x+col<size&&y+row<size){
          const j=((y+row)*size+x+col)*4
          out[j]=colors[i];out[j+1]=colors[i+1];out[j+2]=colors[i+2]
          out[j+3]=bc3?alpha[indices&7]:255
        }
        rgb>>>=2;indices>>>=3
      }
    }
    offset+=8
  }
  return out
}

function readSurface(entry,format,resolution,native){
  if(entry.format!==format||entry.size!==4096||entry.levels.length!==13)throw Error('Invalid BC surface')
  const bc3=format==='DXT5'
  const levels=entry.levels.slice(Math.log2(entry.size/resolution)).map((str,i)=>{
    const size=resolution>>i,expected=Math.ceil(size/4)**2*(bc3?16:8)
    const compressed=inflateSync(bytes(str),{out:new Uint8Array(expected)})
    if(compressed.length!==expected)throw Error('Invalid BC mip')
    const data=native?compressed:decodeSamBlocks(compressed,size,bc3)
    return {data,width:size,height:size}
  })
  return {levels,format:bc3?T.RGBA_S3TC_DXT5_Format:T.RGB_S3TC_DXT1_Format}
}

function closeBitmaps(sources){
  for(const item of Object.values(sources))item.bitmap?.close()
}

async function decodeImage(entry,resolution,key){
  const {data,mime,linear,size=imageSizes[key]}=entry
  const blob=new Blob([bytes(data)],{type:mime})
  // SCAMP's transparent texels are black. Filter premultiplied sRGB bytes
  // through resize and mip generation, then decode the color in the shader.
  const params={colorSpaceConversion:'none',imageOrientation:'flipY',premultiplyAlpha:key==='veins'?'premultiply':'none'}
  if(resolution<size)Object.assign(params,{resizeWidth:resolution,resizeHeight:resolution,resizeQuality:'high'})
  return {bitmap:await createImageBitmap(blob,params),linear}
}

// The Geoshell atlas is independent of the base skin. Defer both parsing
// and the 8K PNG decode until a view actually requests the Oily preset.
async function decodeOil(store,resolution){
  const pack=store.oilPack??=JSON.parse(store.oil.textContent)
  const uv=store.oilUV??=new Float32Array(bytes(pack.uv).buffer)
  if(uv.length!==25830*2)throw Error('Unexpected Geoshell UV chart')
  const source=await decodeImage(pack.normal,resolution,'oilNormal')
  return {...source,uv,params:pack.params}
}

async function decode(pack,resolution,native){
  const sources={}
  try{
    // Decode sequentially to bound temporary memory during JPEG/PNG upload.
    for(const key of Object.keys(imageSizes)){
      const entry=pack.images?.[key]
      if(entry)sources[key]=await decodeImage(entry,resolution,key)
      else if(solidFallbacks[key])sources[key]={solid:solidFallbacks[key]}
      else throw Error('Missing skin image: '+key)
    }
    for(const [key,format] of Object.entries(bcFormats)){
      const entry=pack.compressed?.[key]
      if(entry){
        sources[key]=readSurface(entry,format,resolution,native)
        if(!native||resolution>=4096)await new Promise(resolve=>setTimeout(resolve,0))
      }else sources[key]={solid:solidFallbacks[key]}
    }
    return sources
  }catch(e){
    closeBitmaps(sources)
    throw e
  }
}

function sampler(key,source,resolution,native){
  let texture
  if(source.solid){
    texture=new T.DataTexture(new Uint8Array(source.solid),1,1)
    texture.colorSpace=T.NoColorSpace
    texture.name=key
    texture.magFilter=T.LinearFilter
    texture.minFilter=T.LinearFilter
    if(!masks.has(key))texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.needsUpdate=true
    return texture
  }
  if(source.bitmap){
    texture=new T.Texture(source.bitmap)
    texture.colorSpace=source.linear||key==='veins'?T.NoColorSpace:T.SRGBColorSpace
    texture.generateMipmaps=!masks.has(key)
  }else if(native){
    texture=new T.CompressedTexture(source.levels,resolution,resolution,source.format)
  }else{
    texture=new T.DataTexture(source.levels[0].data,resolution,resolution)
    texture.mipmaps=source.levels
  }
  texture.name=key
  // BC streams are already bottom-up. ImageBitmap applies the flip at decode.
  texture.flipY=false
  texture.magFilter=T.LinearFilter
  texture.minFilter=masks.has(key)?T.LinearFilter:T.LinearMipmapLinearFilter
  if(!masks.has(key))texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.needsUpdate=true
  return texture
}

// The initial bitmap belongs to the shared map cache. Each view keeps only
// its current alternate and coalesces repeated requests for pending styles.
function veinSelector(pack,texture,initial,resolution){
  const base=pack.defaultVeinStyle??1,pending=new Map()
  let current=base,wanted=base,disposed=false
  function replace(style,{bitmap}){
    const previous=texture.image
    // WebGL2 uses immutable storage. Free it when switching source sizes,
    // preserving the Texture object referenced by both shader passes.
    if(previous.width!==bitmap.width||previous.height!==bitmap.height)texture.dispose()
    texture.image=bitmap
    texture.needsUpdate=true
    current=style
    if(previous!==initial.bitmap)previous.close()
  }
  async function load(style,entry){
    try{
      const source=await decodeImage(entry,resolution,'veins')
      if(disposed||wanted!==style){source.bitmap.close();return false}
      replace(style,source)
      return true
    }catch(error){
      if(disposed||wanted!==style)return false
      throw error
    }finally{
      pending.delete(style)
    }
  }
  async function select(value){
    const style=Number(value),entry=pack.veinStyles?.[style]
    if(disposed||(style!==base&&!entry))return false
    wanted=style
    if(style===current)return true
    if(style===base){replace(style,initial);return true}
    // A rapid sweep of the selector must not decode eleven 4K images at once.
    while(pending.size>=2&&!pending.has(style)){
      // A failed decode reports to its own caller. Here we only need a slot.
      await Promise.race(pending.values()).catch(()=>{})
      if(disposed||wanted!==style)return false
    }
    if(!pending.has(style))pending.set(style,load(style,entry))
    return pending.get(style)
  }
  function dispose(){
    disposed=true
    if(texture.image!==initial.bitmap)texture.image.close()
  }
  return {select,dispose}
}

// The comparison frame can share decoded CPU buffers with A. Each WebGL
// context owns its own samplers. Closing B must leave A's bitmaps valid.
export async function loadSamMaps(renderer,quality='auto'){
  const store=globalThis.jiggleMaps
  if(!store?.node)throw Error('Missing embedded Sam textures')
  const pack=store.pack??=JSON.parse(store.node.textContent)
  const limit=quality==='fine'?4096:quality==='auto'?2048:1024
  const resolution=Math.min(limit,2**Math.floor(Math.log2(renderer.capabilities.maxTextureSize)))
  const native=renderer.extensions.has('WEBGL_compressed_texture_s3tc')
  const cache=store.decoded??=new Map(),key=resolution+'/'+native
  let item=cache.get(key)
  if(!item){
    item={ready:decode(pack,resolution,native),refs:0}
    // A peer-only request may be interrupted if the iframe is removed.
    if(store.node.ownerDocument===globalThis.document)cache.set(key,item)
  }
  item.refs++
  const textures={}
  let disposed=false,sources,veins
  const oil=store.oil?{load:loadOil}:undefined
  async function loadOil(){
    if(disposed||oil.texture)return
    const ready=item.oil??=decodeOil(store,resolution)
    try{
      const source=await ready
      if(disposed||oil.texture)return
      oil.texture=sampler('oilNormal',source,resolution,native)
      oil.uv=source.uv
      oil.params=source.params
    }catch(error){
      if(item.oil===ready)delete item.oil
      throw error
    }
  }
  function release(event){
    if(disposed||event?.persisted)return
    disposed=true
    globalThis.removeEventListener?.('pagehide',release)
    veins?.dispose()
    oil?.texture?.dispose()
    for(const tex of Object.values(textures))tex.dispose()
    if(--item.refs===0){
      if(cache.get(key)===item)cache.delete(key)
      item.oil?.then(source=>source.bitmap.close(),()=>{})
      if(sources)closeBitmaps(sources)
      else item.ready.then(closeBitmaps,()=>{})
    }
  }
  globalThis.addEventListener?.('pagehide',release)
  try{
    sources=await item.ready
    if(disposed)throw Error('Inactive texture view')
    for(const [name,source] of Object.entries(sources))textures[name]=sampler(name,source,resolution,native)
    veins=veinSelector(pack,textures.veins,sources.veins,resolution)
    const hasNormals=Boolean(pack.compressed?.torsoN&&pack.compressed?.limbsN)
    const hasCompareMasks=Boolean(pack.images?.torsoCompare&&pack.images?.limbsCompare)
    return {textures,profile:pack.profile,resolution,oil,hasNormals,hasCompareMasks,selectVeinStyle:veins.select,dispose:release}
  }catch(e){
    release()
    throw e
  }
}
