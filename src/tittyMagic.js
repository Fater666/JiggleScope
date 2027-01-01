// TittyMagic settings checked against everlaster.Naturalis.73 (1.3.9). Controls
// are stored as independent inputs and signed offsets, never as the transient
// result of a previous calibration. The browser solver runs separately.
import {jointCalibration} from './jointCalibration.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const mix=(a,b,t)=>a+(b-a)*t
const field=(label,name,value,min,max,step,unit='')=>({label,name,value,min,max,step,unit})
const flag=(label,name,value)=>field(label,name,value)
const offset=(label,name,min,max,step,unit='')=>({...field(label,name+' Offset',0,min,max,step,unit),offset:true})
const gravity=(label,name)=>field(label,name+' Gravity',1,0,2,.01)
const morph=(label,name)=>field(label,'Force Morphing '+name+' Multiplier',1,0,2,.01)
export const magicFields={
  enabled:flag('TittyMagic','enabled',true),
  joint:field('关节柔软度','Breast Softness (Joint Physics)',70,0,100,1),
  soft:field('软体柔软度','Breast Softness (Soft Physics)',70,0,100,1),
  quick:field('反应速度偏移','Breast Quickness Offset',0,-1,1,.01),
  mass:offset('单侧关节质量','Breast Joint Mass',.15,3,.001,'kg'),
  on:flag('软体物理','Breast Soft Physics Enabled',true),
  collide:flag('软体自碰撞','Breast Soft Physics Self Collide',true),
  pressure:flag('网格压力','Mesh Pressure Enabled',true),
  distortion:flag('局部形变响应','Local Distortion Physics Enabled',false),
  depth:flag('深度响应','Depth Physics Enabled',false),
  base:offset('上下基角','Up/Down Base Angle',-10,20,.1,'°'),
  target:offset('上下目标角','Up/Down Angle Target',-20,20,.1,'°'),
  up:offset('上摆角上限','Up Angle Limit',0,40,.1,'°'),
  down:offset('下摆角下限','Down Angle Limit',-40,0,.1,'°'),
  yaw:offset('左右目标角','Right/Left Angle Target',-20,20,.1,'°'),
  yawLimit:offset('左右摆角上限','Right/Left Angle Limit',0,40,.1,'°'),
  cog:offset('重心','Center Of Gravity',0,1,.01),
  inertiaX:offset('上下转动惯量','Up/Down Rotation Inertia',.0005,.1,.0001),
  inertiaY:offset('左右转动惯量','Right/Left Rotation Inertia',.0005,.1,.0001),
  spring:offset('旋转弹簧','Rotation Spring',10,200,1),
  damper:offset('旋转阻尼','Rotation Damper',0,5,.01),
  lateralK:offset('左右弹簧','Right/Left Spring',0,5000,1),
  lateralD:offset('左右阻尼','Right/Left Damper',0,100,.01),
  axialK:offset('前后弹簧','In/Out Spring',0,5000,1),
  axialD:offset('前后阻尼','In/Out Damper',0,50,.01),
  fatK:offset('软体弹簧','Fat Spring',5,1000,1),
  fatD:offset('软体阻尼','Fat Damper',0,10,.01),
  fatMass:offset('软体质量','Fat Mass',.01,.3,.001,'kg'),
  distance:offset('软体距离上限','Fat Distance Limit',0,.1,.001,'m'),
  radius:offset('碰撞半径','Fat Collider Radius',.001,.06,.0001,'m'),
  inset:offset('碰撞深度','Fat Collider Depth',-.005,.005,.0001,'m'),
  feedback:offset('反作用力','Fat Back Force',0,50,.01),
  maxFeedback:offset('最大反作用力','Fat Back Force Max Force',0,50,.01),
  threshold:offset('反力阈值','Fat Back Force Threshold',0,.03,.001,'m'),
  link:flag('联动重力方向','Link Directions',true),
  gravityUp:gravity('向上','Up'),gravityDown:gravity('向下','Down'),
  gravityFront:gravity('向前','Forward'),gravityBack:gravity('向后','Back'),
  gravitySide:gravity('左右','Sideways'),
  shape:morph('形变总倍率','Base'),shapeUp:morph('向上形变','Up'),
  shapeFront:morph('前向拉伸','Depth Out'),shapeBack:morph('后向压缩','Depth In')
}
export const gravityKeys=['gravityUp','gravityDown','gravityFront','gravityBack','gravitySide']
export const magicDefaults=()=>Object.fromEntries(Object.entries(magicFields).map(([key,s])=>[key,s.value]))
export function readMagic(source){
  const result=magicDefaults()
  for(const [key,spec] of Object.entries(magicFields)){
    if(!Object.hasOwn(source,key))continue
    const value=source[key]
    if(typeof spec.value==='boolean'){
      if(![true,false,'true','false'].includes(value))throw Error(spec.name)
      result[key]=value===true||value==='true'
    }else{
      if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))throw Error(spec.name)
      const n=Number(value),span=spec.max-spec.min
      if(!Number.isFinite(n)||n<(spec.offset?-span:spec.min)||n>(spec.offset?span:spec.max))throw Error(spec.name)
      result[key]=n
    }
  }
  if(result.link)for(const key of gravityKeys)result[key]=result.gravityUp
  return result
}
export function magicFromFile(doc){
  let candidates=[]
  if(Array.isArray(doc?.atoms)){
    for(const atom of doc.atoms)if(atom?.type==='Person'&&Array.isArray(atom.storables))candidates.push(...atom.storables)
  }else if(Array.isArray(doc?.storables))candidates=doc.storables
  else if(doc&&typeof doc==='object')candidates=[doc]
  const entries=candidates.filter(o=>o&&(/(^|[_.])TittyMagic$/i.test(o.id??'')||
    Object.hasOwn(o,magicFields.joint.name)||Object.hasOwn(o,magicFields.soft.name)))
  if(entries.length>1)throw Error('multiple')
  if(!entries.length)return null
  const record=entries[0],values={}
  for(const [key,spec] of Object.entries(magicFields)){
    if(Object.hasOwn(record,spec.name))values[key]=record[spec.name]
  }
  if(!Object.keys(values).length)throw Error('empty')
  return readMagic(values)
}
export function magicStorable(settings){
  const record={id:'plugin#0_Naturalis.TittyMagic'}
  for(const [key,field] of Object.entries(magicFields))record[field.name]=String(settings[key])
  return record
}

// The plugin calibrates in normalized mass and two separate softness axes.
// Evaluate its piecewise power curve from the nearest endpoint.
function curve(x,curvature,mid){
  if(x<=0||x>=1)return clamp(x,0,1)
  const upper=x>=mid,span=upper?1-mid:mid,t=upper?1-x:x
  const y=span*(t/span)**(2/(1-curvature)-mid)
  return upper?1-y:y
}
const blendPowers=(x,b,p,q)=>x**p+b*(x**q-x**p)
const landmarks=new WeakMap()
const cache=new WeakMap()
const names=Object.keys(magicFields)
export function calibrateMagic(asset,settings,hz=120){
  const prev=cache.get(settings)
  if(prev?.asset===asset&&prev.hz===hz&&names.every(k=>prev.settings[k]===settings[k]))return prev
  let reference=landmarks.get(asset)
  if(!reference){
    reference=jointCalibration(asset)
    landmarks.set(asset,reference)
  }
  const real=reference.normalizedMass,s=settings.joint*.01,f=settings.soft*.01,q=settings.quick
  const rate=Math.min(2,hz/60)
  const base={},value={},applied={...settings}
  function set(key,origin,adjust=0){
    const {min,max}=magicFields[key]
    base[key]=origin
    const n=clamp(origin+settings[key],min,max)
    applied[key]=n===min||n===max?n-origin:settings[key]
    value[key]=clamp(n+adjust,min,max)
  }
  set('mass',reference.massKg)
  const m=(value.mass-.15)/2.85
  set('cog',.51*(1+.30*m)-q*.06*(1+.24*m))
  const inertia=1+20*curve(m,.17,1)
  set('inertiaX',.003*inertia)
  set('inertiaY',.0015*inertia)
  const fast=curve(m,.23,.30)
  set('spring',98*(1+.17*curve(m,.46,.10)-.65*curve(s,.10,.13))+q*(q>=0?6:9)*(1+.67*fast))
  set('damper',rate*(1.75*(1+.50*fast-.60*curve(s,.50,.50))-q*(q>=0 ? .08:.04)*(1+8.375*curve(m,.31,.80))))
  const lateral=curve(s,.60,.62)
  set('lateralK',1500*(1+.5*curve(m,.53,.70)-.77*lateral))
  set('lateralD',rate*25*(1-.69*lateral))
  set('axialK',1000*(.6+.4*m)+q*(q>=0?42:63)*(.72+.28*m))
  set('axialD',rate*(11.5*(1-.37*s)-q*1.33*(1+1.33*m)))
  set('base',9);set('target',0);set('yaw',0)
  const stiff=curve(1-s,.37,.72)
  set('up',9*(1+.69*curve(m,-.10,.19)-.67*stiff),-applied.base)
  set('down',-12.7*(1+.69*curve(m,-.17,.15)-.66*stiff))
  set('yawLimit',12*(1+.67*curve(m,-.10,.12)-.74*curve(1-s,.37,.70)))
  const distorted=settings.distortion&&settings.on
  set('fatK',1000*(1-(distorted ? .959:.954)*curve(f,.35,.11))+q*(q>=0?50*(1-.75*f):125*(1-.96*f)))
  const fatD=1.6*(1+.18*(.04/(1+.04/3)+(1.96*(m+.04)-.98)**2)-.55*blendPowers(f,1.90,1.74,1.17))
  set('fatD',fatD*(1-Math.max(0,q)))
  const softnessMass=.6*blendPowers(f,2.30,1.74,1.17)
  set('fatMass',.045*(1+1.31*blendPowers(m,1.91,1.7,.82)+softnessMass)-q*.038*(1+1.31*m+softnessMass))
  set('distance',.02*(1+3.68*real+.52*f))
  set('radius',(distorted ? .0135:.0145)*(1+1.8*blendPowers(real,1.42,4.25,1.17)+.20*f))
  set('inset',0)
  set('feedback',Math.max(0,-q)*.72*(1+8.25*m))
  set('maxFeedback',50);set('threshold',.001)

  const softnessGravity=curve(s,0,.15)
  const gravityBase=mix(.20+.55*real,1,softnessGravity)
  const gravity={
    up:gravityBase*settings.gravityUp,
    down:mix(.60+1.20*real,1.20+1.68*real,softnessGravity)*settings.gravityDown,
    front:gravityBase*(2.28-1.76*real)*settings.gravityFront,
    back:gravityBase*(1.73-.73*real)*settings.gravityBack,
    side:gravityBase*settings.gravitySide
  }
  const controls={mass:value.mass,centerOfGravityPercent:value.cog,spring:value.spring,
    damper:value.damper/rate,positionSpringZ:value.axialK,positionDamperZ:value.axialD/rate,
    targetRotationX:value.target,targetRotationY:value.yaw}
  const mesh={on:settings.on,allowSelfCollision:settings.collide,
    softVerticesCombinedSpring:value.fatK,softVerticesCombinedDamper:value.fatD,
    softVerticesMass:value.fatMass,softVerticesDistanceLimit:value.distance,
    softVerticesColliderRadius:value.radius,softVerticesUseAutoColliderRadius:false,
    softVerticesBackForce:value.feedback,softVerticesBackForceThresholdDistance:value.threshold,
    softVerticesBackForceMaxForce:value.maxFeedback}
  const strengths=[1,2,1.5,2.25],losses=[1,2.30,1.5,1.80]
  for(let i=0;i<4;i++){
    const prefix='group'+'ABCD'[i]
    mesh[prefix+'SpringMultiplier']=strengths[i]
    mesh[prefix+'DamperMultiplier']=losses[i]
  }
  const result={asset,hz,base,value,applied,settings:{...settings},controls,mesh,gravity,s,f,real,m,rate}
  cache.set(settings,result)
  return result
}
