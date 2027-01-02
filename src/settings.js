import {isCharacter,characterNames,isTorsoOnly} from './figureLibrary.js'
import {sceneDefaults} from './appearance.js'
import {sceneOptions} from './performance.js'
import {softnessMax,softnessLimit,softnessValues} from './softness.js'
import {personDefaults,personSettings,physicsReference} from './vamParameters.js'
import {magicDefaults,readMagic} from './tittyMagic.js'
import {milk,milkEdition,samControls} from './milk.js'
import {wear} from './wardrobe.js'
import {stockingDefaults} from './stocking.js'

// Label, initial value, minimum, maximum, step, unit
export const jointModes={joint:'New Joint',classic:'Legacy'}
export const clothSolvers={nedo:'NeDO · Neural',classic:'Classic'}
export const jointRanges={
  jointSoftness:['Joint softness',70,0,softnessMax,1,'%'],skinSoftness:['Surface softness',70,0,softnessMax,1,'%'],
  quickness:['Responsiveness',0,-300,300,1,'%'],excursion:['Joint travel',100,0,300,1,'%'],
  rotationDamping:['Rotation damping',100,0,500,1,'%'],depthDamping:['Depth damping',100,0,500,1,'%']
}
export const experimentRanges={
  rotationSpring:['Rotation spring',100,0,1000,1,'%'],depthSpring:['Depth spring',100,0,1000,1,'%'],
  surfaceSpring:['Surface spring',100,0,1000,1,'%'],surfaceDamping:['Surface damping',100,0,1000,1,'%'],
  surfaceTravel:['Surface travel',100,0,500,1,'%'],surfaceMass:['Surface mass',100,1,1000,1,'%'],
  jointMassOverride:['Primary joint mass',0,0,20,.01,'kg']
}
// Longer ranges are available by typing. Keep the normal slider useful
// for small changes and expand it when an entered value is above its end.
export const entryMax={
  softness:softnessLimit,jointSoftness:softnessLimit,skinSoftness:softnessLimit,
  excursion:1000,rotationDamping:5000,depthDamping:5000,gravityPull:10000,
  rotationSpring:10000,depthSpring:10000,surfaceSpring:10000,surfaceDamping:10000,
  surfaceTravel:1000,surfaceMass:5000,tiltGain:300,shakeGain:500
}
export const finishes={ice:'Ice Blue',jade:'Jade Green',clay:'Terracotta',graphite:'Graphite'}
export const ranges={
  ...sceneOptions,...jointRanges,...experimentRanges,
  gravityPull:['Prone pull',100,0,1000,5,'%'],poseAngle:['Tilt angle',90,-90,90,1,'°'],
  gravitySpread:['Supine spread',100,0,300,5,'%'],
  tiltGain:['Tilt gravity',100,0,200,1,'%'],shakeGain:['Shake force',100,0,200,1,'%'],
  speed:['Motion speed',1,.05,4,.05,'×'], amplitude:['Amplitude',100,0,500,1,'%'],
  heelHeight:['Heel height',8,0,15,.5,'cm'],
  freq:['Frequency',1.7,.3,3.5,.05,'Hz'],sway:['Sway angle',5,0,20,.5,'°'],
  breastSize:['Breast size',100,55,750,1,'%'],
  sag:['Sag',25,0,100,1,'%'],fullness:['Lower fullness',65,0,100,1,'%'],
  mass:['Base mass',.5,.01,10,.01,'kg'],elastic:['Elastic stiffness',60,0,500,1,'%'],
  viscosity:['Viscous damping',35,0,500,1,'%'],density:['Density',950,50,5000,10,'kg/m³'],
  rigidity:['Structural rigidity',50,0,500,1,'%'],stretch:['Stretchability',50,1,100,1,'%'],compress:['Compressibility',32,0,100,1,'%'],volume:['Volume preservation',85,0,100,1,'%'],
  size:['Radius',7.5,5.5,9,.1,'cm'],depth:['Projection',118,75,140,1,'%'],roundness:['Vertical scale',100,80,120,1,'%'],
  spacing:['Center spacing',15.6,13,18,.1,'cm'],height:['Vertical position',7,3,10,.1,'cm'],asym:['Asymmetry',2,-12,12,1,'%'],
  gland:['Gland ratio',40,0,100,1,'%'],ligament:['Ligament stiffness',52,0,500,1,'%'],skin:['Skin stiffness',55,0,500,1,'%'],
  nippleDiameter:['Nipple diameter',10,5,18,1,'mm'],nippleHeight:['Nipple height',4,0,9,.5,'mm'],
  areolaDiameter:['Areola diameter',35,20,65,1,'mm'],
  support:['Support',55,0,200,1,'%'],compression:['Compression',48,0,200,1,'%'],
  taut:['Fabric tension',48,0,100,1,'%'],folds:['Folds',65,0,100,1,'%'],
  stockingDenier:['Denier',20,8,60,1,'D'],stockingElastic:['Elasticity',60,20,95,1,'%'],
  slipRate:['Slip rate',100,0,250,5,'%'],
  pull:['Pull distance',4,0,10,.1,'cm'],patchSize:['Pastie size',5.5,3,8,.1,'cm'],
  gravity:['Gravity',9.81,0,100,.01,'m/s²'],drag:['Air drag',10,0,500,1,'%'],
  ax:['X acceleration',0,-100,100,.1,'m/s²'],ay:['Y acceleration',0,-100,100,.1,'m/s²'],az:['Z acceleration',0,-100,100,.1,'m/s²'],
  radius:['Contact radius',4.5,.5,20,.1,'cm'],grip:['Grip strength',75,0,100,1,'%'],friction:['Friction',55,0,100,1,'%'],pressure:['Press force',65,0,200,1,'%'],curl:['Finger curl',85,0,100,1,'%'],
  handOpacity:['Hand opacity',62,0,100,1,'%'],
  push:['Contact depth',0,-3,3,.1,'cm'],
  grid:['Mesh resolution',6,4,10,2,''],iterations:['Iterations',4,1,10,1,''],hz:['Solver rate',120,60,240,30,'Hz']
}
export const figures={...characterNames,lab:'JiggleLab'}
export const nodeModes={vam:'VaM Surface Nodes',grid:'JiggleLab Volume Grid'}
export const usesVam=p=>isCharacter(p.figure)&&p.binding==='vam'
export const initial={binding:'grid',jointMode:'joint',figure:'lab',...sceneDefaults,...Object.fromEntries(Object.entries(ranges).map(([k,r])=>[k,r[1]])),...stockingDefaults,finish:'ice',mode:'heels',cloth:false,clothSolver:'nedo',garment:'sport',tint:'#246071',pasties:'',patchTint:'#a52151',
  censor:true,nippleTint:'#796e9a',areolaTint:'#978fae',softnessExtra:0}
export const modes={rest:'Rest',supine:'Supine Stroke',gravityPose:'Static Prone',heels:'Heels Walk',walk:'Flat Walk',treadmill:'Treadmill',run:'Run',jump:'Jump',bend:'Bend Over',gyro:'Gyroscope',squat:'Squat',lunge:'Lunge',circle:'Hip Circle',hips:'Hip Sway',stairs:'Stairs',dance:'Dance'}
export const torsoModes={...(milkEdition?{milk:'Matched Stroke',frontPress:'Front Press'}:{}),sample:'Horizontal Prone',takeoff:'Takeoff',groove:'Groove',v101:'V101',v121:'V121',bounce:'Bounce · 54°'}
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
  if(isTorsoOnly(profile.figure))Object.assign(profile,{binding:'vam',censor:true})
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
  'Default model':'Default Model','Light jog':'Light Jog','Unsupported jumps':'Unsupported Jumps',
  'Zero gravity':'Zero Gravity','Soft tissue':'Soft Tissue'
}
export const presets={'Default model':{},'Light jog':{mode:'run',freq:2.6,cloth:true},'Unsupported jumps':{mode:'jump',freq:1.25},'Zero gravity':{mode:'rest',gravity:0,drag:1},'Soft tissue':{elastic:26,ligament:26,skin:25,stretch:72,viscosity:22}}
export const sections=[
  ['activity','Motion',['mode','heelHeight','speed','amplitude','beltSpeed','freq','sway']],
  ['earth','Studio lighting',['lightRig','shadows','keyLight','azimuth','fillLight','warmth']],
  ['layers','Tissue properties',['mass','elastic','viscosity','density','rigidity','stretch','compress','volume']],
  ['body','Geometry',['size','depth','roundness','spacing','height','asym']],
  ['dna','Anatomy',['censor','nippleDiameter','nippleHeight','areolaDiameter','nippleTint','areolaTint','gland','ligament','skin']],
  ['shirt','Clothing',['garment','clothSolver','stockingStyle','stockingDenier','stockingElastic','stockingTear','tint','pasties','patchSize','taut','folds','slipRate','pull','support','compression']],
  ['earth','Environment',['gravity','drag','ax','ay','az']],
  ['hand','Contact',['curl','pressure','grip','handOpacity','push','friction','radius']],
  ['cpu','Simulation',['finish','grid','iterations','hz']]
]
