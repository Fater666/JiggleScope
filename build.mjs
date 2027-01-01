import {compileKernels} from './tools/compile-kernels.mjs'
import {checkPasties} from './tools/pasties-pack.mjs'
import {checkOil} from './tools/oil-pack.mjs'
import {build} from 'esbuild'
import {existsSync,readFileSync as read,writeFileSync,mkdirSync,readdirSync,copyFileSync} from 'node:fs'

const skins=process.argv.includes('--local-textures')||process.argv.includes('--sam-skin')
const volumeOnly=process.argv.includes('--volume')||process.argv.includes('--milk')
const study=skins||!volumeOnly
const milk=true

const untextured={name:'untextured',setup(b){
  b.onLoad({filter:/[\\/]aofie(Full)?Data\.js$/},({path})=>{
    const contents=read(path,'utf8')
      .replace(/^export const aofieMaps=.*$/m,'export const aofieMaps={}')
      .replace(/^export const faceJpeg=.*$/m,'export const faceJpeg=""')
      .replace('"originalMaps":true','"originalMaps":false')
    return {contents,loader:'js'}
  })
}}
const noMaps={name:'no-maps',setup(b){
  b.onLoad({filter:/[\\/]samAppearance\.js$/},()=>({contents:'export const createSamAppearance=()=>null',loader:'js'}))
}}
// Embed the NeDO deformable checkpoint offline, including inside srcdoc comparison frames.
const offlineNedo={name:'offline-nedo',setup(b){
  b.onLoad({filter:/nedo-web-sim[\\/]dist[\\/]weights[\\/]index\.js$/},()=>({loader:'js',contents:`
    import {parseNedoWeights} from 'nedo-web-sim'
    import bytes from 'nedo-web-sim/assets/weights/nedo-2026-12-05.fp32.nedw'
    let parsed
    export function loadDefaultWeights(){return parsed??=parseNedoWeights(bytes)}
    export function loadRigidWeights(){throw Error('NeDORigid is not bundled')}
  `}))
}}

const options={
  plugins:[untextured,...(skins?[]:[noMaps])],
  bundle:true,minify:true,write:false,legalComments:'none',
  format:'iife',target:['safari16','chrome100','firefox110']
}
const worker=await build({...options,entryPoints:['src/resize.js'],define:{MILK_EDITION:String(milk)}})
const kernels=await compileKernels()
const js=await build({
  ...options,
  plugins:[...options.plugins,offlineNedo],
  loader:{'.nedw':'binary'},
  entryPoints:['src/main.js'],
  define:{
    MILK_EDITION:String(milk),
    KERNELS:JSON.stringify(kernels.toString('base64')),
    HD_VISIBILITY:JSON.stringify(read('assets/visibility.bin').toString('base64')),
    HD_HASH:JSON.stringify(''),
    HD_SIZE:'0',
    RESIZE_SOURCE:JSON.stringify(worker.outputFiles[0].text)
  }
})
let script=js.outputFiles[0].text

if(study){
  const dir='tools/physx/node_modules/physx-js-webidl/physx-js-webidl.'
  const loader=await build({...options,entryPoints:[dir+'mjs'],globalName:'VaMPhysX',define:{'import.meta.url':'document.baseURI'}})
  const runtime=loader.outputFiles[0].text
  const bytes=read(dir+'wasm').toString('base64')
  script=`(()=>{${runtime}
    const boot=document.currentScript
    const binary=Uint8Array.from(atob('${bytes}'),s=>s.charCodeAt(0))
    VaMPhysX.default({wasmBinary:binary}).then(P=>{
      globalThis.jigglePhysX=P
      globalThis.jiggleBoot=boot;
      ${skins?"globalThis.jiggleMaps=window.frameElement?.localMaps||{node:document.getElementById('surface-pack'),outfit:document.getElementById('outfit-pack'),pasties:document.getElementById('pasties-pack'),oil:document.getElementById('oil-pack')};":""}
      ${script}
    }).catch(err=>{console.error(err);document.body.textContent='PhysX 加载失败 · '+err.message})
  })()`
}

const fonts=['latin','cyrillic'].map(lang=>
  `@font-face{font-family:Manrope;font-weight:200 800;src:url(data:font/woff2;base64,${read('node_modules/@fontsource-variable/manrope/files/manrope-'+lang+'-wght-normal.woff2').toString('base64')});unicode-range:${lang==='latin'?'U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212':'U+0400-04FF'}}`
).join('')

const licenses=
  (study?['WEBIDL','PHYSX'].map(n=>read('tools/physx/LICENSE-'+n+'.txt','utf8')).join('\n')+'\n':'')+
  ['three','lucide','@fontsource-variable/manrope','nedo-web-sim'].map(pkg=>read('node_modules/'+pkg+'/LICENSE','utf8')).join('\n')+
  '\n'+read('node_modules/nedo-web-sim/NOTICE','utf8')+
  '\nJiggleScope replaces the NeDO Web Sim weight loader to embed the 2026-12-05 deformable checkpoint offline.'

const lf=text=>text.replace(/\r\n/g,'\n')
const styles=['style','mobile','milk','workbench','presetMenu']
const page=lf(
  read('src/index.html','utf8')
    .replace('/*css*/',()=>fonts+styles.map(name=>read('src/'+name+'.css','utf8')).join('\n'))
    .replace('/*bundle*/',()=>script.replace(/<\/script/gi,'<\\/script'))+
  '\n<!--\n'+licenses+'\n-->'
)
const favicon=read('src/icons/favicon.svg').toString('base64')
let output=page
  .replace('<script>/*pwa*/</script>','')
  .replace(/<!-- site-icons -->[\s\S]*?<!-- \/site-icons -->/,`<link rel="icon" href="data:image/svg+xml;base64,${favicon}">`)
  .replace('<html lang="zh-CN">','<html lang="zh-CN" data-milk>')

if(skins){
  const pack=read(process.env.SAM_MAPS||'.research/hs-skin/textures/maps.json','utf8')
  if(pack.includes('<'))throw Error('Invalid texture pack')
  if(!pack.includes('"veinStyles":'))throw Error('Texture pack needs SCAMP Breast Veins 1.1. Rebuild with tools/pack-sam-textures.py.')
  output=output.replace('</head>',()=>'<script id="surface-pack" type="application/json">'+pack+'</script>\n</head>')
  const outfitPath=process.env.AOFIE_OUTFIT||'.research/aofie-outfit.json'
  if(existsSync(outfitPath)){
    const outfit=read(outfitPath,'utf8')
    const {scene,top,bottom}=JSON.parse(outfit)
    if(outfit.includes('<')||scene!=='Lox.Aofie_V2.2.var')throw Error('Invalid Aofie outfit pack')
    if(![...top.slots,...bottom.slots].every(s=>s.BumpMapST&&s.SpecTexST&&s.specColor&&s.subColor))
      throw Error('Aofie material parameters are missing. Rebuild with tools/pack-aofie-outfit.py.')
    output=output.replace('</head>',()=>'<script id="outfit-pack" type="application/json">'+outfit+'</script>\n</head>')
  }
  const pastiesPath=process.env.KORISAKI_PASTIES||'.research/pasties.json'
  if(existsSync(pastiesPath)){
    const data=read(pastiesPath,'utf8')
    checkPasties(data)
    output=output.replace('</head>',()=>
      '<!-- Pasties v2 by Korisaki (CC BY). https://hub.virtamate.com/resources/pasties.19880/ -->\n'+
      '<script id="pasties-pack" type="application/json">'+data+'</script>\n</head>')
  }
  const oilPath=process.env.GEOSHELL_OIL||'.research/geoshell-oil.json'
  if(existsSync(oilPath)){
    const data=read(oilPath,'utf8')
    checkOil(data)
    output=output.replace('</head>',()=>
      '<!-- Geoshell Oily Skin by SupaRioAmateur (CC BY-NC-SA), texture by Mustard & Nagoonimation. https://hub.virtamate.com/resources/geoshell-skin-overlay-added-oily-skin.1479/ -->\n'+
      '<script id="oil-pack" type="application/json">'+data+'</script>\n</head>')
  }
}

const provenance=`<!-- Derived upper-body numeric geometry & physics presets:
     PetaZwega Milk Truck Arrival 2.1 (CC BY-NC) & Sam (CC BY), Mango Moon Priestess (CC BY-NC-SA),
     Lox Aofie V2 (CC BY-NC-SA), MeshedVR PresetsPack.2 (CC BY).
     ${skins?'Optional local texture packs embedded for personal machine use only. Do not redistribute private packs.':'Public map-free build. No external texture images embedded.'} -->\n`
output=output.replace('<!-- JiggleScope',provenance+'<!-- JiggleScope')

if(skins){
  writeFileSync('JiggleScope-Textures.html',output)
  writeFileSync('JiggleScope-Luna.html',output
    .replace('<html lang="zh-CN" data-milk>','<html lang="zh-CN" data-milk data-luna>')
    .replace('<title>JiggleScope · 实时软组织与布料模拟</title>','<title>JiggleScope · Luna 轻托研究</title>'))
  console.log('Built local texture editions: JiggleScope-Textures.html, JiggleScope-Luna.html')
}else if(volumeOnly){
  writeFileSync('JiggleScope-Volume.html',output)
  console.log('Built lightweight volume edition: JiggleScope-Volume.html')
}else{
  writeFileSync('JiggleScope.html',output)
  mkdirSync('dist',{recursive:true})
  for(const name of readdirSync('src/icons'))copyFileSync('src/icons/'+name,'dist/'+name)
  writeFileSync('dist/index.html',output)
  console.log('Built public edition: JiggleScope.html, dist/index.html')
}
