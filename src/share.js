import {palettes,menus} from './appearance.js'
import {initial,modes,torsoModes,isTorsoMode,ranges,regions,finishes,bottoms,figures,nodeModes,jointModes,clothSolvers,entryMax} from './settings.js'
import {softnessLimit,softnessStep} from './softness.js'
import {outfits} from './wardrobe.js'
import {decals} from './patterns.js'
import {hasPasties,korisakiStyles} from './pastieStyles.js'
import {hsDefaults} from './hsSkin.js'
import {samMapDefaults,samOilMax,samVeinMax,samVeinStyles} from './samShader.js'
import {milk} from './milk.js'
import {isTorsoOnly,torsoFigures} from './figureLibrary.js'
import {blocks,completeBlocks,personDefaults,personSettings,physicsReference} from './vamParameters.js'
import {magicFields,readMagic} from './tittyMagic.js'
import {hasClasp,hasStraps} from './fasteners.js'

// Version 1 shares only preset fields. No permissions, recordings or local names.
// Older v1 links omitted the flat walk. Write the new gait explicitly.
const defaults={...initial,mode:'walk',fit:0,peeled:0}
export {samMapDefaults}
const samIntegerRanges={samOil:[0,samOilMax],samVeins:[0,samVeinMax],samVeinStyle:[1,samVeinStyles]}
const colors=[...Object.keys(palettes),'bottomTint','tint','patchTint','nippleTint','areolaTint']
const choices={...menus,binding:nodeModes,jointMode:jointModes,clothSolver:clothSolvers,figure:milk?{...figures,...torsoFigures}:figures,region:regions,finish:milk?{...finishes,hs:'Skin · HS SSS'}:finishes,bottom:bottoms,mode:{...modes,...torsoModes,...(milk?{milk:'Matched Stroke',frontPress:'Front Press'}:{})},garment:outfits,pasties:hasPasties?{...decals,...korisakiStyles}:decals}

export function configurationLink(p,base){
  const url=new URL(base)
  const data=new URLSearchParams({jl:'1'})
  for(const key of Object.keys(defaults)){
    const value=p[key]
    const explicit=(p.region==='full'&&['cloth','bottom'].includes(key))||(isTorsoMode(p.mode)&&key==='cloth')
    if(key==='censor'||value===undefined||(value===defaults[key]&&!explicit))continue
    data.set(key,String(value))
  }
  if(p.milkLock!==undefined)for(const key of ['milkLock','samShape','samFat','samImprint'])data.set(key,String(p[key]))
  if(p.engine)data.set('engine',p.engine)
  if(milk&&p.personPhysics===false)data.set('personPhysics','false')
  if(milk)for(const [key,value] of Object.entries(hsDefaults)){
    if(p[key]!==undefined&&p[key]!==value)data.set(key,String(p[key]))
  }
  if(milk&&globalThis.jiggleMaps)for(const [key,value] of Object.entries(samMapDefaults)){
    if(p[key]!==undefined&&p[key]!==value)data.set(key,String(p[key]))
  }
  const schema=p.geometry?completeBlocks:blocks
  if(p.BreastControl)for(const id of Object.keys(schema)){
    for(const name of Object.keys(schema[id]))data.set(id+'.'+name,String(p[id][name]))
  }
  if(p.TittyMagic)for(const [key,field] of Object.entries(magicFields)){
    if(key==='enabled'||p.TittyMagic[key]!==field.value)data.set('tm.'+key,String(p.TittyMagic[key]))
  }
  url.search=''
  url.hash=data.toString()
  return url.href
}

export function readConfiguration(hash){
  if(!hash.startsWith('#jl='))return
  if(hash.length>(milk?8192:4096))return null
  const data=new URLSearchParams(hash.slice(1))
  if(data.get('jl')!=='1')return null
  const schema=milk?completeBlocks:blocks
  const result={...defaults,...(milk&&globalThis.jiggleMaps?samMapDefaults:{})},seen=new Set(),physics={},magic={}
  for(const [key,value] of data){
    if(seen.has(key))return null
    seen.add(key)
    if(key==='jl')continue
    if(key.includes('.')){
      const parts=key.split('.'),[id,field]=parts
      if(id==='tm'&&parts.length===2&&Object.hasOwn(magicFields,field)){
        magic[field]=value
        continue
      }
      if(parts.length!==2||!Object.hasOwn(schema,id)||!Object.hasOwn(schema[id],field))return null
      ;(physics[id]??={})[field]=value
      continue
    }
    if(milk&&key==='finish'&&value==='samSkin'){
      result.finish=globalThis.jiggleMaps?'samSkin':globalThis.jigglePhysX?'hs':'ice'
    }else if(milk&&Object.hasOwn(samMapDefaults,key)){
      if(Object.hasOwn(samIntegerRanges,key)){
        const n=Number(value)
        const [min,max]=samIntegerRanges[key]
        if(!value.trim()||!Number.isInteger(n)||n<min||n>max)return null
        if(globalThis.jiggleMaps)result[key]=n
      }else if(key==='samGloss'){
        const n=Number(value)
        if(!value.trim()||!Number.isFinite(n)||n<0||n>1||Math.abs(n*1e7-Math.round(n*1e7))>1e-6)return null
        if(globalThis.jiggleMaps)result[key]=n
      }else{
        if(value!=='true'&&value!=='false')return null
        if(globalThis.jiggleMaps)result[key]=value==='true'
      }
    }else if(milk&&Object.hasOwn(hsDefaults,key)){
      const v=Number(value),limit=key==='hsIntensity'?1:6
      const ticks=v*(limit===1?100:10)
      if(!value.trim()||!Number.isFinite(v)||v<0||v>limit||Math.abs(ticks-Math.round(ticks))>1e-6)return null
      result[key]=v
    }else if(milk&&key==='engine'&&['physx','lab'].includes(value))result.engine=value
    else if(milk&&['milkLock','samImprint','personPhysics'].includes(key)&&['true','false'].includes(value))result[key]=value==='true'
    else if(milk&&['samShape','samFat'].includes(key)){
      const n=Number(value)
      if(!value.trim()||!Number.isFinite(n)||n<0||n>1)return null
      result[key]=n
    }else if(key==='softnessExtra'){
      const n=Number(value)
      if(!value.trim()||!Number.isInteger(n)||n<0||n>softnessLimit-200||n%softnessStep)return null
      result[key]=n
    }else if(Object.hasOwn(ranges,key)){
      const [,,min,rail,step]=ranges[key],max=entryMax[key]??rail
      const n=Number(value),ticks=(n-min)/step
      if(!value.trim()||!Number.isFinite(n)||n<min||n>max||Math.abs(ticks-Math.round(ticks))>1e-6)return null
      result[key]=n
    }else if(Object.hasOwn(choices,key)&&Object.hasOwn(choices[key],value))result[key]=value
    else if(colors.includes(key)&&/^#[0-9a-f]{6}$/i.test(value))result[key]=value
    else if(key==='cloth'&&['true','false'].includes(value))result.cloth=value==='true'
    else if(key==='fit'&&/^[0-7]$/.test(value))result.fit=Number(value)
    else if(key==='peeled'&&/^[0-2]$/.test(value))result.peeled=Number(value)
    else return null
  }
  if(Object.keys(magic).length){
    try{result.TittyMagic=readMagic(magic)}catch{return null}
  }
  if(Object.keys(physics).length){
    try{Object.assign(result,personSettings(physics,personDefaults(physicsReference(result),!!physics.geometry||isTorsoOnly(result.figure))))}catch{return null}
  }
  if(isTorsoOnly(result.figure)&&(result.region!=='breasts'||result.binding!=='vam'))return null
  if(isTorsoMode(result.mode)){
    if(result.region!=='breasts')return null
    if(!seen.has('cloth')&&result.mode!=='supine')result.cloth=true
  }
  if(result.mode==='gravityPose'&&result.region!=='breasts')return null
  if(result.region==='full'){
    if(!seen.has('cloth'))result.cloth=true
    if(!seen.has('bottom'))result.bottom='leggings'
  }
  const id=result.cloth?outfits[result.garment].id:0
  if((result.fit&3)&&!hasStraps(id))return null
  if((result.fit&4)&&!hasClasp(id))return null
  if(result.peeled&&!result.pasties)return null
  return result
}
