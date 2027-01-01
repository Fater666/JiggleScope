import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {milk,streams} from './milkData.js'

export {milk}
export const milkEdition=typeof MILK_EDITION!=='undefined'&&MILK_EDITION
const cache=new Map()
export function samArray(key){
  if(!Object.hasOwn(streams,key))throw Error('Missing Sam stream '+key)
  if(!cache.has(key)){
    const bytes=inflateSync(Uint8Array.from(atob(streams[key]),s=>s.charCodeAt(0)))
    cache.set(key,new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4))
  }
  return cache.get(key)
}
export function samControls(p={}){
  const {samShape=milk.sliders.samShape.value,samFat=milk.sliders.samFat.value}=p
  if(![samShape,samFat].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Invalid Sam control')
  return {samShape,samFat}
}
export function samShape(p){
  const result=samArray(p?.samImprint?'sam':'unloaded').slice()
  for(const [key,value] of Object.entries(samControls(p))){
    const t=value-milk.sliders[key].value
    if(!t)continue
    const slope=samArray(key),bias=samArray(key+'Bias')
    for(let i=0;i<result.length;i++)result[i]+=t*slope[i]+bias[i]
  }
  return result
}
// Fixed-step cap drops excess wall time. Keep the fractional remainder so
// displays running above the physics rate don't introduce a cadence bias.
export function limitedCredit(credit,dt){
  const whole=Math.floor(credit/dt+1e-9)
  return whole<=2?credit:2*dt+Math.max(0,credit-whole*dt)
}
