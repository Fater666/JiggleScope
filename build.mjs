import {compileKernels} from './tools/compile-kernels.mjs'
import {checkPasties} from './tools/pasties-pack.mjs'
import {checkOil} from './tools/oil-pack.mjs'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync as read,writeFileSync,mkdirSync,readdirSync,copyFileSync} from 'node:fs'

const localTextures=process.argv.includes('--local-textures')||process.argv.includes('--sam-skin')
const noTextures=process.argv.includes('--no-textures')
const volumeOnly=process.argv.includes('--volume')||process.argv.includes('--milk')
const publicCC=!localTextures&&!noTextures&&!volumeOnly&&existsSync('assets/cc-packs/sam-skin-cc.json')
const skins=localTextures||publicCC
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
    }).catch(err=>{console.error(err);document.body.textContent='Failed to load PhysX · '+err.message})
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
  .replace('<html lang="en">','<html lang="en" data-milk>')

if(skins){
  const skinPath=localTextures
    ?(process.env.SAM_MAPS||'.research/hs-skin/textures/maps.json')
    :'assets/cc-packs/sam-skin-cc.json'
  const pack=read(skinPath,'utf8')
  if(pack.includes('<'))throw Error('Invalid texture pack')
  if(!pack.includes('"veinStyles":'))throw Error('Texture pack needs SCAMP Breast Veins 1.1.')
  output=output.replace('</head>',()=>
    '<!-- Sam diffuse & torso decal by PetaZwega (CC BY 4.0; torso decals credit IP / Switch & PetaZwega). SCAMP Breast Veins 1.1 by SCAMP (CC BY 4.0). https://hub.virtamate.com/resources/scamps-breast-veins.10428/ -->\n'+
    '<script id="surface-pack" type="application/json">'+pack+'</script>\n</head>')
  if(localTextures){
    const outfitPath=process.env.AOFIE_OUTFIT||'.research/aofie-outfit.json'
    if(existsSync(outfitPath)){
      const outfit=read(outfitPath,'utf8')
      const {scene,top,bottom}=JSON.parse(outfit)
      if(outfit.includes('<')||scene!=='Lox.Aofie_V2.2.var')throw Error('Invalid Aofie outfit pack')
      if(![...top.slots,...bottom.slots].every(s=>s.BumpMapST&&s.SpecTexST&&s.specColor&&s.subColor))
        throw Error('Aofie material parameters are missing. Rebuild with tools/pack-aofie-outfit.py.')
      output=output.replace('</head>',()=>'<script id="outfit-pack" type="application/json">'+outfit+'</script>\n</head>')
    }
  }
  const pastiesPath=localTextures
    ?(process.env.KORISAKI_PASTIES||'.research/pasties.json')
    :'assets/cc-packs/pasties-cc.json'
  if(existsSync(pastiesPath)){
    const data=read(pastiesPath,'utf8')
    checkPasties(data)
    output=output.replace('</head>',()=>
      '<!-- Pasties v2 by Korisaki (CC BY 4.0). https://hub.virtamate.com/resources/pasties.19880/ -->\n'+
      '<script id="pasties-pack" type="application/json">'+data+'</script>\n</head>')
  }
  const oilPath=localTextures
    ?(process.env.GEOSHELL_OIL||'.research/geoshell-oil.json')
    :'assets/cc-packs/geoshell-oil-cc.json'
  if(existsSync(oilPath)){
    const data=read(oilPath,'utf8')
    checkOil(data)
    output=output.replace('</head>',()=>
      '<!-- Geoshell Oily Skin by SupaRioAmateur (CC BY-NC-SA), texture by Mustard & Nagoonimation. https://hub.virtamate.com/resources/geoshell-skin-overlay-added-oily-skin.1479/ -->\n'+
      '<script id="oil-pack" type="application/json">'+data+'</script>\n</head>')
  }
}

const provenance=`<!-- Code: MIT License. Derived 3D geometry & bundled CC assets: CC BY-NC-SA 4.0 (see LICENSE-ASSETS.md & THIRD_PARTY_NOTICES.md).
     PetaZwega Milk Truck Arrival 2.1 (CC BY-NC) & Sam.10 (CC BY), SCAMP Breast Veins 1.1 (CC BY),
     Korisaki Pasties v2 (CC BY), SupaRioAmateur Geoshell Oily Skin (CC BY-NC-SA),
     Mango Moon Priestess (CC BY-NC-SA), Lox Aofie V2 (CC BY-NC-SA), MeshedVR PresetsPack.2 (CC BY).
     ${localTextures?'Local build.':publicCC?'Public CC build.':'Map-free build.'} -->\n`
output=output.replace('<!-- JiggleScope',provenance+'<!-- JiggleScope')

const standalone=output
  .replace('<script>/*pwa*/</script>','')
  .replace(/<!-- site-icons -->[\s\S]*?<!-- \/site-icons -->/,`<link rel="icon" href="data:image/svg+xml;base64,${favicon}">`)

if(localTextures){
  writeFileSync('JiggleScope-Textures.html',standalone)
  writeFileSync('JiggleScope-Luna.html',standalone
    .replace('<html lang="en" data-milk>','<html lang="en" data-milk data-luna>')
    .replace('<title>JiggleScope · Real-Time Soft Tissue &amp; Neural Cloth Simulator</title>','<title>JiggleScope · Luna Light Support Study</title>'))
  console.log('Built local full editions: JiggleScope-Textures.html, JiggleScope-Luna.html')
}else if(volumeOnly){
  writeFileSync('JiggleScope-Volume.html',standalone)
  console.log('Built lightweight volume edition: JiggleScope-Volume.html')
}else if(noTextures){
  writeFileSync('JiggleScope-Lite.html',standalone)
  console.log('Built map-free PhysX edition: JiggleScope-Lite.html')
}else{
  writeFileSync('JiggleScope.html',standalone)
  mkdirSync('dist',{recursive:true})
  const iconFiles=readdirSync('src/icons').sort()
  for(const name of iconFiles)copyFileSync('src/icons/'+name,'dist/'+name)
  const pwaScript=(await build({...options,plugins:[],entryPoints:['src/pwa.js']})).outputFiles[0].text
  const webOutput=output
    .replace('<script>/*pwa*/</script>',()=>`<script>${pwaScript.replace(/<\/script/gi,'<\\/script')}</script>`)
    .replace(/<!-- site-icons -->\n?|\n?<!-- \/site-icons -->/g,'')
  writeFileSync('dist/index.html',webOutput)
  const hash=createHash('sha256').update(webOutput)
  for(const name of iconFiles)hash.update(read('src/icons/'+name))
  const version=hash.digest('hex').slice(0,12)
  const sw=lf(read('src/sw.js','utf8'))
    .replace('__VERSION__',version)
    .replace('__ASSETS__',JSON.stringify(['./',...iconFiles]))
  writeFileSync('dist/sw.js',sw)
  writeFileSync('dist/.nojekyll','')
  console.log('Built public CC edition: JiggleScope.html, dist/index.html (PWA v'+version+')')
}
