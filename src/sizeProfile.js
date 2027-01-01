// Apply a continuous change of shape to the welded mesh AND its simulated
// reference points. The size dial is nominal volume, not a length multiplier.
// Geometry is in torso-local centimetres. No interpolation across the midline.
import {volumeStops,volumeFit} from './volumeFit.js'
export function growthFor(percent,figure){
  if(Object.hasOwn(volumeFit,figure)){
    const values=volumeFit[figure]
    const high=volumeStops.findIndex(v=>v>=percent)
    if(high<0)return values.at(-1)
    if(!high)return values[0]
    const t=(percent-volumeStops[high-1])/(volumeStops[high]-volumeStops[high-1])
    return (1-t)*values[high-1]+t*values[high]
  }
  const u=(Math.cbrt(percent/100)-1)/(Math.cbrt(7.5)-1)
  // Calibrated on the neutral Aofie study mesh by integrating closed
  // triangle volumes relative to a flattened anterior reference.
  return u<0 ? u*(1.28+.98*u) : u*(1.254+u*(-.317+.133*u))
}
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t)
export function scalePoint(v,i,q){
  const z=v[i+2]
  if(!q||z<=7)return
  const x=v[i],y=v[i+1]
  if(y<=-4||y>=20)return
  // First project the front, preserving the fixed chest wall. The lateral
  // and vertical taper depends on the resulting depth. Each stage is monotone.
  const d=z-7
  const Z=z+2.47*q*(d<2?d*d*.25:d-1)/(1+.05*d)*smooth((y+4)/5)*smooth((20-y)/7)*(.50+.50*smooth(Math.abs(x)/6))
  const t=q*smooth((Z-11.5)/(5.9+1.5*q))
  v[i]=x*(1+.66*t)
  v[i+1]=y+.85*t*(y-10.9)
  v[i+2]=Z
}
export function scaleSurface(v,q){
  if(q)for(let i=0;i<v.length;i+=3)scalePoint(v,i,q)
  return v
}

// Sample the source shape before scaling so the generic implicit-surface
// extractor never has to clip a larger shape against its finite voxel field.
export function scaleForm(base,ratio,figure){
  if(ratio===1)return base
  const k=Math.cbrt(ratio)
  return {...base,seed:base,growth:growthFor(100*ratio,figure),
    r:base.r*k,h:base.h*k,d:base.d*k,c:base.c*k}
}
