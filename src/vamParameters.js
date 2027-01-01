// Names and units used in the two Person storables. The display intervals
// are editing rails. File import keeps finite source values at full precision.
import {milk,milkEdition} from './milk.js'
import {isTorsoOnly} from './figureLibrary.js'
import {looks} from './vamLooksData.js'
import {vamNodes} from './vamNodesData.js'

// key: [Chinese label, VaM panel name, default, min, max, step, units]
export const jointFields={
  mass:['质量','Mass',.4,.01,3,.001,'kg'],
  centerOfGravityPercent:['重心','Center Of Gravity',.7,0,1,.01],
  spring:['弹簧','Spring',30,0,100,.1],
  damper:['阻尼','Damper',.4,0,5,.01],
  positionSpringZ:['前后弹簧','In/Out Spring',500,0,1000,1],
  positionDamperZ:['前后阻尼','In/Out Damper',5,0,50,.1],
  targetRotationX:['上下目标角','Up/Down Angle Target',5,-20,20,.1,'°'],
  targetRotationY:['左右目标角','Right/Left Angle Target',0,-20,20,.1,'°']
}
export const meshFields={
  on:['软体物理','Soft Physics Enabled',true],
  allowSelfCollision:['软体自碰撞','Breast Soft Physics Self Collide',true],
  softVerticesCombinedSpring:['软体弹簧','Fat Spring',150,0,500,.1],
  softVerticesCombinedDamper:['软体阻尼','Fat Damper',2,0,10,.01],
  softVerticesMass:['软体质量','Fat Mass',.14,.001,1,.001,'kg'],
  softVerticesDistanceLimit:['距离上限','Fat Distance Limit',.03,0,.1,.001,'m'],
  softVerticesUseAutoColliderRadius:['自动碰撞半径','Auto Fat Collider Radius',true],
  softVerticesColliderRadius:['碰撞半径','Fat Collider Radius',.03778286,.001,.1,.001,'m'],
  softVerticesBackForce:['反作用力','Fat Back Force',2,0,100,.01],
  softVerticesBackForceThresholdDistance:['反力阈值','Fat Back Force Threshold',0,0,.1,.001,'m'],
  softVerticesBackForceMaxForce:['最大反作用力','Fat Back Force Max Force',2,0,100,.01]
}
const groups=[['主体','Main'],['外圈','Outer'],['乳晕','Areola'],['末端','Nipple']]
for(const [n,[name,english]] of groups.entries()){
  for(const [type,title,value] of [['Spring','弹簧',[1,1,2,3][n]],['Damper','阻尼',[1,1,4,6][n]]]){
    meshFields['group'+'ABCD'[n]+type+'Multiplier']=[name+title+'倍率',english+' '+type+' Multiplier',value,0,10,.01]
  }
}
export const blocks={BreastControl:jointFields,BreastPhysicsMesh:meshFields}
export const completeBlocks={
  BreastControl:{...jointFields,
    positionSpringX:['横向弹簧','Position Spring X',0,0,1000,1],
    positionSpringY:['纵向弹簧','Position Spring Y',0,0,1000,1],
    positionDamperX:['横向阻尼','Position Damper X',0,0,50,.1],
    positionDamperY:['纵向阻尼','Position Damper Y',0,0,50,.1],
    targetRotationZ:['扭转目标角','Roll Target',0,-20,20,.1,'°']},
  BreastPhysicsMesh:{...meshFields,
    softVerticesColliderAdditionalNormalOffset:['法线附加偏移','Additional Normal Offset',0,-.05,.05,.0001,'m']},
  geometry:{useAuxBreastColliders:['辅助碰撞器','Use Auxiliary Breast Colliders',false]}
}
// Older gallery figures use the locked Milk Truck reference for field
// resets. The two imported appearances each supply their own full preset.
export function physicsReference(p){
  return p.milkLock&&!isTorsoOnly(p.figure)?'sam':p.figure
}
export function personDefaults(figure,extended=milkEdition||isTorsoOnly(figure)){
  const result={}
  for(const [id,fields] of Object.entries(extended?completeBlocks:blocks)){
    result[id]=Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f[2]]))
  }
  if(Object.hasOwn(looks,figure))return personSettings(looks[figure].physics,result)
  if(figure==='sam'){
    const source=Object.fromEntries(milk.vap.storables.map(o=>[o.id,o]))
    return personSettings(source,result)
  }
  if(figure==='aofie'){
    const mesh=result.BreastPhysicsMesh,m=vamNodes.aofie
    // Lox.Aofie_V2.2 / Preset_Aofiev2.vap, before plugin adjustments.
    Object.assign(result.BreastControl,{mass:.6564909,spring:19.20954})
    Object.assign(mesh,{softVerticesUseAutoColliderRadius:false,softVerticesColliderRadius:.046,
      softVerticesBackForce:13,softVerticesBackForceThresholdDistance:.004,softVerticesBackForceMaxForce:17})
    mesh.softVerticesCombinedSpring=m.spring
    mesh.softVerticesCombinedDamper=m.damper
    mesh.softVerticesMass=m.mass
    mesh.softVerticesDistanceLimit=m.travel*.01
    for(const g of vamNodes.groups){
      mesh['group'+g.name+'SpringMultiplier']=g.spring
      mesh['group'+g.name+'DamperMultiplier']=g.damper
    }
  }
  return result
}

// Accept only known physics properties. Never load scene code, appearance,
// clothing, URLs or any unrelated storables. Commit both blocks together.
export function personSettings(source,defaults){
  const result={}
  for(const [id,fields] of Object.entries(defaults.geometry?completeBlocks:blocks)){
    const obj=source[id]??{}
    result[id]={...defaults[id]}
    for(const [key,spec] of Object.entries(fields)){
      if(!Object.hasOwn(obj,key))continue
      const value=obj[key]
      if(typeof spec[2]==='boolean'){
        if(![true,false,'true','false'].includes(value))throw Error(key)
        result[id][key]=value===true||value==='true'
      }else{
        if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))throw Error(key)
        const v=Number(value)
        // Numeric presets can exceed the nominal UI rail. Keep a finite
        // editing envelope and reject invalid files instead of clipping.
        const signedAngle=spec[3]<0&&spec[6]==='°'
        const lo=signedAngle?-90:spec[3],hi=signedAngle?90:key==='centerOfGravityPercent'?1:spec[4]*4
        if(!Number.isFinite(v)||v<lo||v>hi)throw Error(key)
        result[id][key]=v
      }
    }
  }
  return result
}
export function importPhysics(doc,current){
  let objects=doc?.storables
  if(Array.isArray(doc?.atoms)){
    const people=doc.atoms.filter(a=>a?.type==='Person'&&a?.storables?.some?.(s=>s?.id==='BreastControl'||s?.id==='BreastPhysicsMesh'))
    if(people.length>1)throw Error('multiple')
    objects=people[0]?.storables
  }
  if(!Array.isArray(objects))throw Error('empty')
  const input={}
  const schema=current.geometry?completeBlocks:blocks
  for(const o of objects)if(o&&Object.hasOwn(schema,o.id)){
    if(input[o.id])throw Error('multiple')
    input[o.id]=o
  }
  if(!Object.entries(input).some(([id,o])=>Object.keys(schema[id]).some(k=>Object.hasOwn(o,k))))throw Error('empty')
  return personSettings(input,current)
}
export function exportPhysics(p,autoRadius){
  const schema=p.geometry?completeBlocks:blocks
  const storables=Object.keys(schema).map(id=>{
    const obj={id}
    for(const key of Object.keys(schema[id])){
      const v=key==='softVerticesColliderRadius'&&p[id].softVerticesUseAutoColliderRadius&&autoRadius?
        autoRadius:p[id][key]
      obj[key]=String(v)
    }
    return obj
  })
  return p.geometry?{setUnlistedParamsToDefault:'true',storables}:{storables}
}
