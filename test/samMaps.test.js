import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {deflateRawSync} from 'node:zlib'
import {decodeSamBlocks,loadSamMaps} from '../src/samMaps.js'

test('BC1 RGB supports interpolated and black selectors in the low endpoint branch',()=>{
  const blocks=new Uint8Array([0,248,31,0,228,228,228,228])
  const first=decodeSamBlocks(blocks,4,false)
  assert.deepEqual([...first.slice(0,16)],[255,0,0,255,0,0,255,255,170,0,85,255,85,0,170,255])
  blocks.set([31,0,0,248])
  assert.deepEqual([...decodeSamBlocks(blocks,4,false).slice(8,16)],[127,0,127,255,0,0,0,255])
  assert.deepEqual([...decodeSamBlocks(blocks,1,false)],[0,0,255,255])
})

test('BC3 preserves both alpha index groups and four-color order at small mip sizes',()=>{
  const block=new Uint8Array(16)
  block.set([210,0,0x88,0xc6,0xfa,0x77,0x39,0x05,31,0,0,248,255,255,255,255])
  const rgba=decodeSamBlocks(block,4,true)
  assert.deepEqual([...rgba.slice(0,3)],[170,0,85])
  assert.deepEqual([...rgba.filter((_,i)=>i%4===3)],[210,0,180,150,120,90,60,30,30,60,90,120,150,180,0,210])
  block.set([0,100])
  assert.deepEqual([...decodeSamBlocks(block,4,true).filter((_,i)=>i%4===3)].slice(0,8),[0,100,20,40,60,80,0,255])
  assert.deepEqual([...decodeSamBlocks(block,2,true).filter((_,i)=>i%4===3)],[0,100,60,80])
})

function fixture(t){
  let parsed=0,closed=0,images=0
  const pack={images:{},compressed:{},profile:{glossControl:.5494199}}
  for(const key of ['torsoD','limbsD','decal','veins','limbsS','mask','torsoCompare','limbsCompare']){
    pack.images[key]={data:'AA==',mime:'image/png',linear:!['torsoD','limbsD','decal','veins'].includes(key)}
  }
  for(const key of ['torsoN','limbsN','torsoS','torsoG','limbsG']){
    const normal=key.endsWith('N')
    const raw=deflateRawSync(Buffer.alloc(normal?16:8)).toString('base64')
    pack.compressed[key]={format:normal?'DXT5':'DXT1',size:4096,levels:[...Array(10).fill(''),raw,raw,raw]}
  }
  globalThis.jiggleMaps={node:{get textContent(){parsed++;return JSON.stringify(pack)}}}
  globalThis.createImageBitmap=async(_,opts)=>{
    assert.equal(opts.imageOrientation,'flipY')
    assert.equal(opts.colorSpaceConversion,'none')
    images++
    return {width:opts.resizeWidth,height:opts.resizeHeight,alpha:opts.premultiplyAlpha,close(){
      assert.ok(!this.closed,'bitmap closed twice')
      this.closed=true
      closed++
    }}
  }
  t.after(()=>{delete globalThis.jiggleMaps;delete globalThis.createImageBitmap})
  const renderer=native=>({extensions:{has:key=>native&&key==='WEBGL_compressed_texture_s3tc'},capabilities:{maxTextureSize:4}})
  return {pack,counts:()=>[parsed,images,closed],renderer}
}

test('A/B share source bytes and release on last close, with original linear channels and BC mips',async t=>{
  const {renderer,counts}=fixture(t)
  const [a,b]=await Promise.all([loadSamMaps(renderer(true)),loadSamMaps(renderer(true),'fine')])
  assert.deepEqual(counts(),[1,8,0])
  assert.equal(a.resolution,4)
  assert.equal(a.profile.glossControl,.5494199)
  assert.equal(Object.keys(a.textures).length,13)
  const {torsoD,torsoN,limbsS,torsoG,mask,decal,veins}=a.textures
  assert.equal(torsoD.colorSpace,T.SRGBColorSpace)
  assert.equal(decal.colorSpace,T.SRGBColorSpace)
  assert.equal(decal.image.alpha,'none')
  assert.equal(veins.colorSpace,T.NoColorSpace)
  assert.equal(veins.image.alpha,'premultiply')
  assert.equal(veins.image.width,a.resolution)
  assert.equal(veins.image,b.textures.veins.image)
  assert.equal(veins.generateMipmaps,true)
  assert.equal(await a.selectVeinStyle(1),true)
  assert.equal(await a.selectVeinStyle(2),false)
  assert.equal(limbsS.colorSpace,T.NoColorSpace)
  assert.equal(torsoD.flipY,false)
  assert.equal(mask.generateMipmaps,false)
  assert.equal(mask.wrapS,T.ClampToEdgeWrapping)
  assert.equal(torsoN.format,T.RGBA_S3TC_DXT5_Format)
  assert.equal(torsoG.format,T.RGB_S3TC_DXT1_Format)
  assert.deepEqual(torsoN.mipmaps.map(m=>m.width),[4,2,1])
  assert.notEqual(torsoN,b.textures.torsoN)
  assert.equal(torsoN.mipmaps,b.textures.torsoN.mipmaps)
  a.dispose();a.dispose()
  assert.deepEqual(counts(),[1,8,0])
  b.dispose()
  assert.deepEqual(counts(),[1,8,8])
  assert.equal(globalThis.jiggleMaps.decoded.size,0)
  const c=await loadSamMaps(renderer(false),'eco')
  assert.equal(c.textures.torsoN.isDataTexture,true)
  assert.deepEqual(c.textures.torsoG.mipmaps.map(m=>m.data.length),[64,16,4])
  assert.equal(c.textures.torsoG.flipY,false)
  c.dispose()
  assert.deepEqual(counts(),[1,16,16])
})

test('invalid BC streams release the already decoded bitmaps',async t=>{
  const {pack,renderer,counts}=fixture(t)
  pack.compressed.torsoN.format='invalid'
  await assert.rejects(loadSamMaps(renderer(true)),/Invalid BC/)
  assert.deepEqual(counts(),[1,8,8])
  assert.equal(globalThis.jiggleMaps.decoded.size,0)
})

function oilFixture(t){
  const setup=fixture(t)
  const oil={normal:{data:'AA==',mime:'image/png',linear:true,size:8192},
    uv:Buffer.alloc(25830*8).toString('base64'),params:{Gloss:8}}
  globalThis.jiggleMaps.oil={get textContent(){return JSON.stringify(oil)}}
  return setup
}

test('Geoshell decodes on demand, shares CPU data and has separate linear samplers per view',async t=>{
  const {renderer,counts}=oilFixture(t)
  const [a,b]=await Promise.all([loadSamMaps(renderer(true)),loadSamMaps(renderer(true))])
  assert.equal(globalThis.jiggleMaps.oilPack,undefined)
  assert.deepEqual(counts(),[1,8,0])
  await Promise.all([a.oil.load(),a.oil.load(),b.oil.load()])
  const {texture,uv,params}=a.oil
  assert.equal(uv,b.oil.uv)
  assert.equal(uv.length,25830*2)
  assert.equal(params.Gloss,8)
  assert.equal(texture.colorSpace,T.NoColorSpace)
  assert.equal(texture.image.width,a.resolution)
  assert.equal(texture.image,b.oil.texture.image)
  assert.notEqual(texture,b.oil.texture)
  assert.deepEqual(counts(),[1,9,0])
  b.dispose()
  assert.ok(!texture.image.closed)
  a.dispose()
  await Promise.resolve()
  assert.deepEqual(counts(),[1,9,9])
})

test('Failed oil loads can retry, and a late oil bitmap is closed after disposal',async t=>{
  const {renderer,counts}=oilFixture(t)
  const maps=await loadSamMaps(renderer(true))
  const decode=globalThis.createImageBitmap
  globalThis.createImageBitmap=async()=>{throw Error('invalid oil')}
  await assert.rejects(maps.oil.load(),/invalid oil/)
  assert.equal(maps.oil.texture,undefined)
  assert.ok(!maps.textures.torsoD.image.closed)
  let finish
  globalThis.createImageBitmap=(blob,opts)=>new Promise(resolve=>{finish=()=>resolve(decode(blob,opts))})
  const late=maps.oil.load()
  maps.dispose()
  finish()
  await late
  assert.equal(maps.oil.texture,undefined)
  assert.deepEqual(counts(),[1,9,9])
})

function veinFixture(t){
  const setup=fixture(t),{pack}=setup
  pack.defaultVeinStyle=5
  pack.veinStyles={}
  for(let style=1;style<=12;style++)if(style!==5){
    pack.veinStyles[style]={...pack.images.veins,size:4096}
  }
  return setup
}

test('alternate veins are lazy, preserve the shader sampler and never close the shared default',async t=>{
  const {renderer,counts}=veinFixture(t)
  const [a,b]=await Promise.all([loadSamMaps(renderer(true)),loadSamMaps(renderer(true))])
  const texture=a.textures.veins,initial=texture.image,version=texture.version
  assert.equal(b.textures.veins.image,initial)
  assert.deepEqual(counts(),[1,8,0])
  assert.deepEqual(await Promise.all([a.selectVeinStyle(12),a.selectVeinStyle('12')]),[true,true])
  const alternate=texture.image
  assert.equal(alternate.alpha,'premultiply')
  assert.equal(texture.colorSpace,T.NoColorSpace)
  assert.equal(texture,a.textures.veins)
  assert.equal(texture.version,version+1)
  assert.equal(alternate.width,a.resolution)
  assert.notEqual(alternate,initial)
  assert.equal(await a.selectVeinStyle(12),true)
  assert.equal(await a.selectVeinStyle(13),false)
  assert.equal(b.textures.veins.image,initial)
  assert.deepEqual(counts(),[1,9,0])
  await a.selectVeinStyle(5)
  assert.equal(texture.image,initial)
  assert.equal(alternate.closed,true)
  assert.deepEqual(counts(),[1,9,1])
  for(let i=1;i<=12;i++)assert.equal(await a.selectVeinStyle(i),true)
  assert.deepEqual(counts(),[1,20,11])
  a.dispose()
  assert.deepEqual(counts(),[1,20,12])
  assert.ok(!initial.closed)
  assert.equal(await a.selectVeinStyle(5),false)
  b.dispose()
  assert.deepEqual(counts(),[1,20,20])
})

test('vein styles respect smaller source sizes and reallocate GPU storage only on size changes',async t=>{
  const {pack,renderer}=veinFixture(t)
  pack.images.veins.size=2
  pack.veinStyles[3].size=2
  const decode=globalThis.createImageBitmap
  globalThis.createImageBitmap=async(blob,opts)=>{
    const bitmap=await decode(blob,opts)
    if(!opts.resizeWidth)bitmap.width=bitmap.height=2
    return bitmap
  }
  const maps=await loadSamMaps(renderer(true))
  const texture=maps.textures.veins
  let resets=0
  texture.addEventListener('dispose',()=>resets++)
  assert.equal(texture.image.width,2)
  await maps.selectVeinStyle(3)
  assert.equal(texture.image.width,2)
  assert.equal(resets,0)
  await maps.selectVeinStyle(4)
  assert.equal(texture.image.width,4)
  await maps.selectVeinStyle(5)
  assert.equal(texture.image.width,2)
  assert.equal(resets,2)
  maps.dispose()
})

test('out-of-order, failed and disposed vein decodes cannot overwrite the active style or leak bitmaps',async t=>{
  const {renderer,counts}=veinFixture(t)
  const maps=await loadSamMaps(renderer(true)),texture=maps.textures.veins
  const decode=globalThis.createImageBitmap,queue=[]
  globalThis.createImageBitmap=(blob,opts)=>new Promise((resolve,reject)=>{
    queue.push({finish:()=>resolve(decode(blob,opts)),reject})
  })
  const slow=maps.selectVeinStyle(1),fast=maps.selectVeinStyle(2)
  queue[1].finish()
  assert.equal(await fast,true)
  const current=texture.image
  queue[0].finish()
  assert.equal(await slow,false)
  assert.equal(texture.image,current)
  assert.deepEqual(counts(),[1,10,1])
  const cancelled=maps.selectVeinStyle(3)
  await maps.selectVeinStyle(2)
  queue[2].reject(Error('cancelled'))
  assert.equal(await cancelled,false)
  const failed=maps.selectVeinStyle(3)
  queue[3].reject(Error('bad png'))
  await assert.rejects(failed,/bad png/)
  assert.equal(texture.image,current)
  assert.ok(!current.closed)
  const late=maps.selectVeinStyle(3)
  maps.dispose()
  queue[4].finish()
  assert.equal(await late,false)
  assert.deepEqual(counts(),[1,11,11])
})

test('rapid style changes skip obsolete queued images and bound concurrent PNG decodes',async t=>{
  const {renderer,counts}=veinFixture(t)
  const maps=await loadSamMaps(renderer(true)),decode=globalThis.createImageBitmap
  let active=0,peak=0
  globalThis.createImageBitmap=async(blob,opts)=>{
    peak=Math.max(peak,++active)
    await new Promise(resolve=>setImmediate(resolve))
    active--
    return decode(blob,opts)
  }
  const states=await Promise.all([1,2,3,4,6,7,8,9,10,11,12].map(maps.selectVeinStyle))
  assert.deepEqual(states,[...Array(10).fill(false),true])
  assert.equal(peak,2)
  assert.deepEqual(counts(),[1,11,2])
  maps.dispose()
  assert.deepEqual(counts(),[1,11,11])
})

test('CC-public skin pack synthesizes clean fallbacks without proprietary BC maps or HS masks',async t=>{
  const {pack,renderer,counts}=fixture(t)
  pack.edition='cc-public'
  delete pack.images.mask
  delete pack.images.torsoCompare
  delete pack.images.limbsCompare
  pack.compressed={}
  const maps=await loadSamMaps(renderer(true))
  assert.deepEqual(counts(),[1,5,0])
  assert.equal(maps.hasNormals,false)
  assert.equal(maps.hasCompareMasks,false)
  assert.equal(Object.keys(maps.textures).length,13)
  assert.equal(maps.textures.mask.isDataTexture,true)
  assert.equal(maps.textures.torsoN.isDataTexture,true)
  assert.equal(maps.textures.torsoS.isDataTexture,true)
  assert.equal(maps.textures.torsoG.isDataTexture,true)
  assert.equal(maps.textures.limbsG.isDataTexture,true)
  maps.dispose()
  assert.deepEqual(counts(),[1,5,5])
})
