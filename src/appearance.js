// Appearance profiles are independent of clothing, motion and permissions.
export const bodyOptions={
  bodyWeight:['体重',68,48,105,1,'kg'],
  leanMass:['骨骼肌占比',36,24,48,1,'%'],
  bodyFat:['体脂率',26,14,44,1,'%'],
  shoulders:['肩宽',100,86,114,1,'%'],
  waist:['腰宽',100,82,124,1,'%'],
  posture:['身体前倾',0,-8,15,1,'°'],
  faceWidth:['脸宽',100,89,111,1,'%'],
  jaw:['下颌宽度',100,82,118,1,'%'],
  hairMotion:['头发摆动',100,0,150,5,'%']
}
export const artOptions={
  scattering:['皮肤漫射柔化',45,0,100,5,'%'],
  occlusion:['环境光遮蔽',0,0,100,5,'%'],
  aperture:['景深',0,0,100,5,'%'],
  focusDepth:['焦点偏移',0,-120,180,5,'cm']
}
export const palettes={skinColor:'肤色',hairColor:'发色',eyeColor:'瞳色'}
export const menus={
  lightRig:{studio:'摄影棚',aofie:'VaM · AofieScene'},
  hairstyle:{pony:'马尾',bun:'高丸子头',bob:'波波头'},
  locationSet:{none:'网格',neutral:'中性影棚',photo:'摄影棚',gym:'健身房',home:'阁楼'},
  mirror:{off:'关闭',left:'左侧',right:'右侧'},
  shadows:{off:'仅接触阴影',soft:'柔和阴影'}
}
export const lookDefaults={hairstyle:'pony',hairColor:'#281c2c',eyeColor:'#186456',skinColor:'#c27b58'}
export const sceneDefaults={locationSet:'none',mirror:'off',shadows:'off',lightRig:'studio'}
export const sceneLightDefaults={keyLight:100,azimuth:0,fillLight:100,warmth:0,shadows:'soft'}
export const physiqueLabels={Balanced:'均衡',Sprinter:'短跑型',Tall:'高挑',Curvy:'丰盈',Strong:'健壮'}
export const physiques={
  Balanced:[178,68,36,26,100,100,106,111,100,100,126],
  Sprinter:[171,67,44,19,106,95,103,120,100,99,117],
  Tall:[190,74,34,22,98,94,99,95,96,104,108],
  Curvy:[166,80,30,36,97,108,112,119,104,98,137],
  Strong:[182,86,46,22,111,104,106,125,103,101,124]
}
const buildKeys=['stature','bodyWeight','leanMass','bodyFat','shoulders','waist','pelvis','thigh','breadth','reach','buttSize']
export function buildProfile(name){
  return Object.fromEntries(buildKeys.map((k,i)=>[k,physiques[name][i]]))
}
export const characterFields=[...new Set([...buildKeys,...Object.keys(bodyOptions),...Object.keys(lookDefaults),
  'breath','breastSize','sag','fullness','size','depth','roundness','spacing','height','asym',
  'buttWidth','buttHeight','buttDepth','buttRound','buttSag','buttSpacing','buttAsym','buttUpper','buttLower','crease','muscle','fat','tone'])]
export function characterData(p){
  return Object.fromEntries(characterFields.map(k=>[k,p[k]]))
}
export function readCharacter(text,ranges){
  if(typeof text!=='string'||text.length>16384)throw Error('角色文件大小无效')
  const {version,character}=JSON.parse(text)
  if(version!==1||!character||Object.keys(character).length!==characterFields.length)throw Error('无法识别角色配置')
  const data=characterData(character)
  for(const [k,v] of Object.entries(data)){
    if(Object.hasOwn(ranges,k)){
      const [,,min,max,step]=ranges[k],u=(v-min)/step
      if(!Number.isFinite(v)||v<min||v>max||Math.abs(u-Math.round(u))>1e-6)throw Error(k)
    }else if(Object.hasOwn(palettes,k)){
      if(typeof v!=='string'||!/^#[a-f0-9]{6}$/i.test(v))throw Error(k)
    }else if(typeof v!=='string'||!Object.hasOwn(menus[k],v))throw Error(k)
  }
  if(data.muscle+data.fat!==100)throw Error('臀部肌肉与脂肪占比之和必须为 100%')
  return data
}

export function proportions(p){
  const mass=Math.sqrt(p.bodyWeight/68*178/p.stature)-1
  const muscle=(p.leanMass-36)/100,fat=(p.bodyFat-26)/100
  return {shoulder:p.shoulders/100+.2*mass+.32*muscle,arm:1+.5*mass+.7*muscle+.17*fat,
    waist:p.waist/100+.54*mass+.38*fat,depth:1+.63*mass+.5*fat,
    leg:1+.43*mass+.5*muscle+.24*fat,hip:1+.4*mass+.25*fat}
}
const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t))
// Apply both halves of the waist in the same rest coordinates before skinning.
export function contour(pos,rest,shape,motion,lower,legs){
  for(let i=0;i<pos.length;i+=3){
    const x=rest[i],y=rest[i+1],z=rest[i+2]
    if(y>-30&&y<0){
      const w=smooth((y+30)/13)*smooth(-y/12)
      const front=shape?w*smooth(z/6):0
      if(shape){
        pos[i]+=x*(shape.waist-1)*w
        pos[i+2]+=z*(shape.depth-1)*w
      }
      pos[i]+=motion[0]*front
      pos[i+1]+=motion[1]*front
      pos[i+2]+=motion[2]*front
    }
    if(!lower){
      if(y>5&&shape)pos[i]+=x*(shape.shoulder-1)*smooth((y-6)/10)*smooth((27-y)/6)*smooth((Math.abs(x)-6)/9)
      continue
    }
    if(y>-119&&y<-25){
      const side=x<0?-1:1,b=+(x>0),t=3+6*b
      const thigh=smooth((-y-41)/16)*smooth((y+81)/17)
      const calf=smooth((-y-82)/12)*smooth((y+119)/16)
      const hip=smooth((-y-25)/11)*smooth((y+53)/13)
      const weight=smooth(Math.abs(x)/6)
      if(shape){
        pos[i]+=weight*((x-side*9.35)*(shape.leg-1)*(thigh+calf*.78)+x*(shape.hip-1)*hip*.65)
        pos[i+2]+=z*((shape.leg-1)*(thigh+calf*.78)+(shape.hip-1)*hip)
      }
      // Shortening the proximal hamstring thickens the fold. Fade toward
      // the knee so the kneecap and ankle stay attached to the bones.
      const fold=smooth((-y-39)/8)*smooth((y+60)/10)*smooth(-z/8)
      const flex=Math.min(1,Math.max(0,legs[b])*.74)
      pos[i]+=side*weight*fold*.65*flex
      pos[i+2]-=fold*.88*flex
      for(let j=0;j<3;j++)pos[i+j]+=weight*(thigh*motion[t+j]+calf*motion[t+3+j])
    }
  }
}
