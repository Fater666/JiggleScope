import {isCharacter,characterNames,isTorsoOnly} from './figureLibrary.js'
import {bodyOptions,artOptions,lookDefaults,sceneDefaults} from './appearance.js'
import {fullOptions} from './performance.js'
import {softnessMax,softnessLimit,softnessValues} from './softness.js'
import {personDefaults,personSettings,physicsReference} from './vamParameters.js'
import {magicDefaults,readMagic} from './tittyMagic.js'
import {milk,milkEdition,samControls} from './milk.js'
import {wear} from './wardrobe.js'
export const combined=region=>region==='both'||region==='full'

// Label, initial value, minimum, maximum, step, unit
export const regions={breasts:'胸部',both:'胸部与臀部',butt:'臀部',full:'全身'}
export const jointModes={joint:'新版关节',classic:'旧版'}
export const clothSolvers={nedo:'NeDO · 神经网络',classic:'经典'}
export const jointRanges={
  jointSoftness:['关节柔软度',70,0,softnessMax,1,'%'],skinSoftness:['表层柔软度',70,0,softnessMax,1,'%'],
  quickness:['响应速度',0,-300,300,1,'%'],excursion:['关节行程',100,0,300,1,'%'],
  rotationDamping:['旋转阻尼',100,0,500,1,'%'],depthDamping:['前后阻尼',100,0,500,1,'%']
}
export const experimentRanges={
  rotationSpring:['旋转弹簧',100,0,1000,1,'%'],depthSpring:['前后弹簧',100,0,1000,1,'%'],
  surfaceSpring:['表层弹簧',100,0,1000,1,'%'],surfaceDamping:['表层阻尼',100,0,1000,1,'%'],
  surfaceTravel:['表层行程',100,0,500,1,'%'],surfaceMass:['表层质量',100,1,1000,1,'%'],
  jointMassOverride:['单侧关节质量',0,0,20,.01,'kg']
}
// Longer ranges are available by typing. Keep the normal slider useful
// for small changes and expand it when an entered value is above its end.
export const entryMax={
  softness:softnessLimit,jointSoftness:softnessLimit,skinSoftness:softnessLimit,
  excursion:1000,rotationDamping:5000,depthDamping:5000,gravityPull:10000,
  rotationSpring:10000,depthSpring:10000,surfaceSpring:10000,surfaceDamping:10000,
  surfaceTravel:1000,surfaceMass:5000
}
export const finishes={ice:'冰蓝',jade:'翡翠绿',clay:'陶土色',graphite:'石墨灰'}
export const bottoms={none:'无下装',briefs:'三角裤',thong:'丁字裤',shorts:'短裤',leggings:'紧身长裤',jeans:'牛仔裤',skirt:'半身裙',rubber:'乳胶短裤',sport:'跑步短裤',harness:'臀带'}
export const hipShape={
  buttSize:['臀部大小',126,60,150,1,'%'],buttWidth:['宽度',106,75,125,1,'%'],buttHeight:['高度',.7,-4,4,.1,'cm'],
  buttDepth:['后凸程度',109,60,145,1,'%'],buttRound:['圆润度',106,75,125,1,'%'],buttSag:['下垂程度',18,0,100,1,'%'],
  buttSpacing:['左右间距',18.2,14,20,.2,'cm'],buttAsym:['左右不对称度',0,-12,12,1,'%'],
  buttUpper:['上部饱满度',79,0,100,1,'%'],buttLower:['下部饱满度',77,0,100,1,'%'],
  crease:['臀褶深浅',60,0,100,1,'%'],pelvis:['骨盆宽度',106,85,115,1,'%'],thigh:['大腿体积',111,75,125,1,'%']
}
export const hipPhysics={
  layerMotion:['分层运动',100,0,150,5,'%'],secondary:['腹部与腿部联动',100,0,150,5,'%'],
  buttMass:['基础质量',1.4,.5,3,.05,'kg'],buttElastic:['弹性刚度',64,0,100,1,'%'],buttViscosity:['黏性阻尼',41,0,100,1,'%'],
  buttRigidity:['结构刚度',60,0,100,1,'%'],buttDensity:['密度',990,700,1300,10,'kg/m³'],buttStretch:['可拉伸性',46,1,100,1,'%'],
  buttCompress:['可压缩性',28,0,100,1,'%'],buttVolume:['体积保持',91,0,100,1,'%'],buttDamping:['阻尼',23,0,100,1,'%'],
  fat:['脂肪占比',46,0,100,1,'%'],muscle:['肌肉占比',54,0,100,1,'%'],tone:['肌张力',45,0,100,1,'%'],buttSkin:['皮肤张力',60,0,100,1,'%']
}
const fullLabels={
  stature:'身高',breadth:'身体宽度',reach:'臂长',breath:'呼吸幅度',keyLight:'主光强度',
  azimuth:'主光方向',fillLight:'补光强度',warmth:'光线暖度',contactShade:'接触阴影',beltSpeed:'跑带速度',incline:'坡度'
}
const fullRanges=Object.fromEntries(Object.entries(fullOptions).map(([key,[label,...range]])=>[key,[fullLabels[key]??label,...range]]))
export const ranges={
  ...fullRanges,...bodyOptions,...artOptions,...jointRanges,...experimentRanges,
  gravityPull:['俯身牵引',100,0,1000,5,'%'],poseAngle:['俯身角度',90,-90,90,1,'°'],
  gravitySpread:['仰卧铺展',100,0,300,5,'%'],
  ...hipShape,...hipPhysics,tilt:['骨盆前后倾',0,-25,25,1,'°'],hipTurn:['骨盆旋转',0,-45,45,1,'°'],hipRoll:['骨盆侧倾',0,-20,20,1,'°'],
  bottomSlip:['下装滑移速度',100,0,250,5,'%'],bottomPull:['下装拉动距离',4,0,10,.1,'cm'],
  bottomTight:['下装张力',48,0,100,1,'%'],bottomFolds:['下装褶皱',50,0,100,1,'%'],bottomSupport:['下装承托强度',30,0,100,1,'%'],
  tiltGain:['倾斜灵敏度',100,0,200,1,'%'],shakeGain:['加速度灵敏度',100,0,200,1,'%'],
  speed:['动作速度',1,.05,4,.05,'×'], amplitude:['动作幅度',100,0,500,1,'%'],
  heelHeight:['鞋跟高度',8,0,15,.5,'cm'],
  freq:['动作频率',1.7,.3,3.5,.05,'Hz'],sway:['摆动角度',5,0,20,.5,'°'],
  breastSize:['胸部大小',100,55,750,1,'%'],
  sag:['下垂程度',25,0,100,1,'%'],fullness:['下部饱满度',65,0,100,1,'%'],
  mass:['基础质量',.5,.01,10,.01,'kg'],elastic:['弹性刚度',60,0,500,1,'%'],
  viscosity:['黏性阻尼',35,0,500,1,'%'],density:['密度',950,50,5000,10,'kg/m³'],
  rigidity:['结构刚度',50,0,500,1,'%'],stretch:['可拉伸性',50,1,100,1,'%'],compress:['可压缩性',32,0,100,1,'%'],volume:['体积保持',85,0,100,1,'%'],
  size:['半径',7.5,5.5,9,.1,'cm'],depth:['前凸程度',118,75,140,1,'%'],roundness:['纵向缩放',100,80,120,1,'%'],
  spacing:['中心间距',15.6,13,18,.1,'cm'],height:['垂直位置',7,3,10,.1,'cm'],asym:['左右不对称度',2,-12,12,1,'%'],
  gland:['腺体占比',40,0,100,1,'%'],ligament:['韧带刚度',52,0,500,1,'%'],skin:['皮肤刚度',55,0,500,1,'%'],
  nippleDiameter:['乳头直径',10,5,18,1,'mm'],nippleHeight:['乳头高度',4,0,9,.5,'mm'],
  areolaDiameter:['乳晕直径',35,20,65,1,'mm'],
  support:['承托强度',55,0,200,1,'%'],compression:['压紧程度',48,0,200,1,'%'],
  taut:['面料张力',48,0,100,1,'%'],folds:['褶皱',65,0,100,1,'%'],
  slipRate:['滑移速度',100,0,250,5,'%'],
  pull:['拉动距离',4,0,10,.1,'cm'],patchSize:['胸贴大小',5.5,3,8,.1,'cm'],
  gravity:['重力加速度',9.81,0,100,.01,'m/s²'],drag:['空气阻力',10,0,500,1,'%'],
  ax:['X 轴加速度',0,-100,100,.1,'m/s²'],ay:['Y 轴加速度',0,-100,100,.1,'m/s²'],az:['Z 轴加速度',0,-100,100,.1,'m/s²'],
  radius:['接触半径',4.5,.5,20,.1,'cm'],grip:['抓握力度',75,0,100,1,'%'],friction:['摩擦力',55,0,100,1,'%'],pressure:['按压力度',65,0,200,1,'%'],curl:['手指弯曲度',85,0,100,1,'%'],
  handOpacity:['手部不透明度',62,0,100,1,'%'],
  push:['接触深度',0,-3,3,.1,'cm'],
  grid:['网格分辨率',6,4,10,2,''],iterations:['迭代次数',4,1,10,1,''],hz:['求解频率',120,60,240,30,'Hz']
}
export const figures={...characterNames,lab:'JiggleLab'}
export const nodeModes={vam:'VaM 表面节点',grid:'JiggleLab 体积网格'}
export const usesVam=p=>p.region==='breasts'&&isCharacter(p.figure)&&p.binding==='vam'
export const initial={binding:'grid',jointMode:'joint',figure:'lab',...lookDefaults,...sceneDefaults,...Object.fromEntries(Object.entries(ranges).map(([k,r])=>[k,r[1]])),region:'breasts',finish:'ice',bottom:'none',bottomTint:'#167973',mode:'heels',cloth:false,clothSolver:'nedo',garment:'sport',tint:'#246071',pasties:'',patchTint:'#a52151',
  censor:true,nippleTint:'#796e9a',areolaTint:'#978fae',softnessExtra:0}
export const modes={rest:'静止',supine:'平躺前后移动',gravityPose:'静态俯身',heels:'高跟鞋行走',walk:'平底鞋行走',treadmill:'跑步机',run:'跑步',jump:'跳跃',bend:'弯腰',gyro:'陀螺仪',squat:'深蹲',lunge:'弓步',circle:'胯部绕环',hips:'左右摆胯',stairs:'上楼梯',sit:'坐下',dance:'舞蹈',manual:'手动骨盆'}
export const torsoModes={...(milkEdition?{milk:'同节奏往返',frontPress:'正面按压'}:{}),sample:'水平俯身',takeoff:'起跳',groove:'律动',v101:'V101',v121:'V121',bounce:'跃动 · 54°'}
export const isTorsoMode=mode=>mode==='supine'||((mode==='milk'||mode==='frontPress')&&!!milk)||Object.hasOwn(torsoModes,mode)
export const localStart={...initial,mode:'sample',cloth:true,tint:'#3ba8bd',azimuth:26,fillLight:115,keyLight:90}
export const aofieStart={...localStart,binding:'vam',figure:'aofie',tint:'#9670ed',size:8,spacing:17,depth:116,asym:0}
// Keep the dressed calibration unchanged. The inspection view has no garment load.
export const studyStart={...aofieStart,cloth:false,pasties:'',finish:'ice'}
export const galleryStart={...studyStart,figure:'victoria'}
export const jumpStudy={...galleryStart,mode:'takeoff',breastSize:750,cloth:true,
  garment:'fitted',support:31,compression:37,tint:'#883454'}
export const gravityStudy={...jumpStudy,mode:'gravityPose'}
export const softStudy={...jumpStudy,...softnessValues(175),jointSoftness:100,skinSoftness:100}
export const rangeStudy={...jumpStudy,...softnessValues(500),jointSoftness:300,skinSoftness:300}
export const contactStudy={...rangeStudy,mode:'rest',cloth:false,radius:8,grip:100}
export const supineStudy={...galleryStart,mode:'supine',breastSize:750}
export const magicStudy={...aofieStart,mode:'takeoff',breastSize:100,garment:'sport',tint:'#246071'}

export const milkStudy=milk&&{...studyStart,figure:'sam',mode:'milk',hz:60,milkLock:true,samImprint:false,...samControls(),
  ...personDefaults('sam'),TittyMagic:{...magicDefaults(),enabled:false}}

// Keep the saved VaM parameters available through personDefaults. These
// standing studies compensate for gravity in the browser's D6 solver.
const liftControls={
  luna:{targetRotationX:5},
  redux:{spring:42,targetRotationX:8},
  sam:{spring:40,targetRotationX:8,damper:.2}
}
export function liftStudy(figure){
  const p={...milkStudy,figure,mode:'rest',milkLock:false,...personDefaults(figure),
    finish:globalThis.jiggleMaps?'samSkin':'ice'}
  Object.assign(p.BreastControl,liftControls[figure])
  wear(p,'sport')
  return p
}

export function milkProfile(values){
  const lock=values.milkLock??(values.figure==='sam')
  const defaults=personDefaults(physicsReference(values),true)
  const profile={samImprint:false,personPhysics:true,...values,...samControls(values),milkLock:lock,...personSettings(values,defaults)}
  if(isTorsoOnly(profile.figure))Object.assign(profile,{region:'breasts',binding:'vam',censor:true})
  return magicProfile({...profile,TittyMagic:values.TittyMagic||{...magicDefaults(),enabled:false}})
}

// Use the two Person storables as the only editable source of native
// dynamics. Legacy presets can still supply a pose, appearance and outfit.
export function nativeProfile(values){
  const profile={...values,...personSettings(values,personDefaults(values.figure,!!values.geometry||isTorsoOnly(values.figure)||milkEdition))}
  if(usesVam(profile)){
    for(const key of [...Object.keys(jointRanges),...Object.keys(experimentRanges),
      'mass','density','elastic','viscosity','ligament','rigidity','skin','gland','stretch',
      'volume','compress','gravityPull','gravitySpread','softnessExtra','jointMode']){
      profile[key]=initial[key]
    }
  }
  return profile
}
export function magicProfile(values){
  return {...nativeProfile(values),TittyMagic:values.TittyMagic?readMagic(values.TittyMagic):magicDefaults()}
}
// Keep the preset names stable as identifiers for existing profiles and tests.
export const presetLabels={
  'Default model':'默认模型','Full body · studio':'全身 · 摄影棚','Loft · mirror':'阁楼 · 镜面',
  'Gym · squats':'健身房 · 深蹲','Full body · treadmill':'全身 · 跑步机','Heels · full view':'胸臀 · 高跟鞋行走',
  'Brazilian · walk':'巴西式翘臀 · 行走','Classic · walk':'经典臀型 · 行走','Dual · stairs':'胸臀 · 上楼梯',
  'Butt · squats':'臀部 · 深蹲','Light jog':'慢跑','Unsupported jumps':'无承托跳跃',
  'Zero gravity':'零重力','Soft tissue':'柔软组织'
}
export const presets={'Default model':{},'Full body · studio':{region:'full',cloth:true,bottom:'leggings'},
  'Loft · mirror':{region:'full',cloth:true,bottom:'leggings',locationSet:'home',mirror:'left',shadows:'soft',occlusion:40,aperture:35,hairstyle:'bun'},
  'Gym · squats':{region:'full',cloth:true,bottom:'sport',mode:'squat',freq:.45,locationSet:'gym',shadows:'soft',occlusion:30,aperture:20},
  'Full body · treadmill':{region:'full',mode:'treadmill',cloth:true,bottom:'sport',beltSpeed:9},'Heels · full view':{mode:'heels',region:'both',cloth:true,bottom:'leggings'},'Brazilian · walk':{region:'butt'},'Classic · walk':{region:'butt',buttSize:100,buttWidth:100,buttHeight:0,buttDepth:100,buttRound:100,buttSag:24,buttSpacing:17,buttUpper:60,buttLower:65,pelvis:100,thigh:100},'Dual · stairs':{region:'both',mode:'stairs',freq:1.35,cloth:true,bottom:'sport'},'Butt · squats':{region:'butt',mode:'squat',freq:.45,bottom:'leggings'},'Light jog':{mode:'run',freq:2.6,cloth:true},'Unsupported jumps':{mode:'jump',freq:1.25},'Zero gravity':{mode:'rest',gravity:0,drag:1},'Soft tissue':{elastic:26,ligament:26,skin:25,stretch:72,viscosity:22}}
export const sections=[
  ['activity','Motion',['mode','heelHeight','speed','amplitude','beltSpeed','incline','freq','sway']],
  ['body','Butt geometry',Object.keys(hipShape)],
  ['body','Character',['stature','bodyWeight','leanMass','bodyFat','breadth','shoulders','waist','reach','posture','breath']],
  ['body','Face & hair',['skinColor','faceWidth','jaw','eyeColor','hairstyle','hairColor','hairMotion']],
  ['box','Scene & camera',['locationSet','mirror','shadows','occlusion','aperture','focusDepth']],
  ['earth','Studio lighting',['lightRig','keyLight','azimuth','fillLight','warmth','scattering','contactShade']],
  ['layers','Butt tissue',Object.keys(hipPhysics)],
  ['move','Pelvis',['tilt','hipTurn','hipRoll']],
  ['layers','Tissue properties',['mass','elastic','viscosity','density','rigidity','stretch','compress','volume']],
  ['body','Geometry',['size','depth','roundness','spacing','height','asym']],
  ['dna','Anatomy',['censor','nippleDiameter','nippleHeight','areolaDiameter','nippleTint','areolaTint','gland','ligament','skin']],
  ['shirt','Clothing',['garment','clothSolver','tint','pasties','patchSize','taut','folds','slipRate','pull','support','compression']],
  ['shirt','Lower clothing',['bottom','bottomTint','bottomTight','bottomFolds','bottomSupport','bottomSlip','bottomPull']],
  ['earth','Environment',['gravity','drag','ax','ay','az']],
  ['hand','Contact',['curl','pressure','grip','handOpacity','push','friction','radius']],
  ['cpu','Simulation',['finish','grid','iterations','hz']]
]
