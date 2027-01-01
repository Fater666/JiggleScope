// Original presets and links are reconstructed from the four fine controls.
// Beyond 200% these integer values alone no longer identify a unique tick.
export const softnessKeys=['elastic','ligament','viscosity','support']
export const softnessStep=5
export const softnessMax=1000
export const softnessLimit=10000
export function softnessValues(value){
  const clamped=Math.max(0,Math.min(softnessLimit,value))
  if(clamped>200){
    const scale=200/clamped
    return {elastic:Math.round(4*scale),ligament:Math.round(4*scale),
      viscosity:Math.round(12*scale**.7),support:0,softnessExtra:clamped-200}
  }
  // Preserve every original preset up to 100. Above it, keep a positive
  // restoring force and damping. Each 5% tick has its own stiffness pair.
  if(clamped>100){
    const u=(clamped-100)/100
    return {elastic:Math.round(24-20*u),ligament:Math.round(24-20*u),
      viscosity:Math.round(27-15*u),support:Math.round(15-15*u)}
  }
  const t=(50-clamped)/25
  return {
    elastic:Math.round(60+18*t),
    ligament:Math.round(52+14*t),
    viscosity:Math.round(35+4*t),
    support:Math.round(55+20*t)
  }
}
const steps=Array.from({length:200/softnessStep+1},(_,n)=>softnessValues(n*softnessStep))
export function setSoftness(p,value){
  Object.assign(p,{softnessExtra:0},softnessValues(value))
}
// The remaining resistance continues to decrease after the fine sliders
// reach their floor. This factor never reverses a spring or a damper.
export function resistance(p){
  return 1/Math.sqrt(1+Math.max(0,p.softnessExtra||0)/200)
}

// Match the original linear multiplier and slope at 100%, then decay
// smoothly towards zero. Direct extrapolation would reverse the spring.
export function softnessMultiplier(value,intercept,slope){
  const s=Math.min(softnessLimit,Math.max(0,value))*.01
  if(s<=1)return intercept-slope*s
  const end=intercept-slope
  return end/(1+(s-1)*slope/end)
}

// Restore the thumb from the actual fine controls, even after a manual edit.
export function readSoftness(p){
  if(p.softnessExtra>0){
    const value=Math.min(softnessLimit,200+p.softnessExtra)
    const fine=softnessValues(value)
    return {value,custom:softnessKeys.some(k=>(p.cloth||k!=='support')&&fine[k]!==p[k])}
  }
  let value=50,error=Infinity
  for(let i=0;i<steps.length;i++){
    let distance=0
    for(const key of softnessKeys){
      if(!p.cloth&&key==='support')continue
      distance+=(p[key]-steps[i][key])**2
    }
    if(distance<error){value=i*softnessStep;error=distance}
  }
  return {value,custom:error!==0}
}
