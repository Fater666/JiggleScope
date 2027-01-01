import {scaleSurface} from './sizeProfile.js'
import {Tissue,clamp} from './physics.js'
import {bind} from './sculpt.js'
import {aofieStart} from './settings.js'

// Both meshes are in centimetres. Align the fitted front landmarks with the
// supported, upright cage. Keep the original asset in its own material space.
export const AOFIE_Y=7.1
const references=new WeakMap()

function reference(asset,grid){
  let cache=references.get(asset)
  if(!cache)references.set(asset,cache=new Map())
  if(cache.has(grid))return cache.get(grid)
  const base=asset.rest.slice()
  for(let i=1;i<base.length;i+=3)base[i]+=AOFIE_Y
  // Only the lattice topology follows the live settings. Calibrating with the
  // current gravity, garments or dimensions would cancel those controls.
  const p={...aofieStart,grid}
  const sides=[-1,1].map(side=>{
    const cage=new Tissue(p,side)
    for(let i=0;i<Math.ceil(.8*p.hz);i++)cage.step(1/p.hz,p,[0,-100*p.gravity,0])
    const binding=bind(base,{...cage,rest:cage.x})
    const {ids,starts,influence,coeff}=binding
    // Compact the lists as well as fading the motion. The contact pass also
    // visits ids directly, so zero weights alone would leave fixed skin movable.
    let count=0,end=0
    for(let k=0;k<ids.length;k++){
      const i=ids[k],t=clamp((asset.attach[i/3]-.01)/.98,0,1)
      if(!t)continue
      const mask=t*t*(3-2*t)
      const first=starts[k],last=starts[k+1]
      ids[count]=i
      starts[count++]=end
      for(let j=first;j<last;j++){
        influence[end]=influence[j]
        coeff[end++]=coeff[j]*mask
      }
    }
    starts[count]=end
    return {neutral:cage.x,binding:{
      ids:ids.subarray(0,count),starts:starts.subarray(0,count+1),
      influence:influence.subarray(0,end),coeff:coeff.subarray(0,end)
    }}
  })
  const result={base,sides}
  cache.set(grid,result)
  return result
}

export function prepareAofie(asset,bodies,p){
  const {base,sides}=reference(asset,p.grid)
  // createSculpture adds W * (live - rest) each frame. Precompensate the
  // fitted 1g surface so the net displacement becomes W * (live - neutral).
  const positions=base.slice()
  const bindings=bodies.map(body=>{
    const {binding,neutral}=sides[+(body.form.side>0)]
    const {ids,starts,influence,coeff}=binding
    const rest=body.seedNodes||body.rest
    for(let k=0;k<ids.length;k++){
      let x=0,y=0,z=0
      for(let j=starts[k];j<starts[k+1];j++){
        const a=influence[j],f=coeff[j]
        x+=f*(rest[a]-neutral[a])
        y+=f*(rest[a+1]-neutral[a+1])
        z+=f*(rest[a+2]-neutral[a+2])
      }
      const i=ids[k]
      positions[i]+=x
      positions[i+1]+=y
      positions[i+2]+=z
    }
    return binding
  })
  scaleSurface(positions,bodies[0].form.growth)
  return {positions,faces:asset.indices,bindings}
}
