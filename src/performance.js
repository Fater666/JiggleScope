export const sceneOptions={
  keyLight:['Key light',100,15,180,5,'%'],
  azimuth:['Light direction',-38,-170,170,1,'°'],
  fillLight:['Fill light',100,15,175,5,'%'],
  warmth:['Warmth',25,-100,100,5,'%'],
  beltSpeed:['Belt speed',5,1,16,.5,'km/h']
}
export const motionFields=['mode','freq','speed','amplitude','sway','heelHeight','beltSpeed','poseAngle']
export function gait(p){
  if(p.mode!=='treadmill')return p
  const running=p.beltSpeed>=7.5
  const mode=running?'run':'walk'
  const stride=running?Math.min(216,160+7*(p.beltSpeed-7.5)):Math.min(132,50+16*p.beltSpeed)
  const freq=p.beltSpeed/3.6*200/stride
  return {...p,mode,freq,speed:1,amplitude:100,beltStride:stride}
}
