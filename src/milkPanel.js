import {solverPanel} from './solverPanel.js'
import {milk} from './milk.js'
import {isTorsoOnly} from './figureLibrary.js'
import {looks} from './vamLooksData.js'
import {personDefaults} from './vamParameters.js'
import {editNumber,rangePosition} from './parameterDefaults.js'

export function milkPanel(p,change,sync,resetControl,notice){
  const host=document.createElement('section')
  host.id='milkScene'
  host.innerHTML=`<div class="row"><strong id="physicsSource"></strong><span id="milkRate"></span></div>
    <div class="row presetRow"><label title="切换人物时保留当前物理设置"><input type="checkbox" id="milkLock">锁定物理</label>
    <button class="box" type="button" id="milkRestore" title="应用 PetaZwega 的原版 .vap 并关闭 TittyMagic">恢复原参数</button></div>
    <div id="samControls"></div>
    <label id="samImprintRow" title="保留场景保存时的左右前压值，供对照"><input type="checkbox" id="samImprint">保留存档压痕</label>`
  document.getElementById('settings').prepend(host)
  const syncSolver=globalThis.jigglePhysX?solverPanel(host,p,change,sync):null
  const lock=host.querySelector('#milkLock'),controls=host.querySelector('#samControls')
  lock.oninput=e=>{e.stopPropagation();p.milkLock=lock.checked;sync()}
  const title=host.querySelector('#physicsSource'),restore=host.querySelector('#milkRestore')
  const source=()=>isTorsoOnly(p.figure)?p.figure:'sam'
  restore.onclick=()=>{
    const key=source()
    Object.assign(p,personDefaults(key))
    p.TittyMagic={...p.TittyMagic,enabled:false}
    if(key==='sam')p.milkLock=true
    sync()
    notice('已载入 '+title.textContent+' 原参数')
  }
  const imprint=host.querySelector('#samImprint')
  const rows=[]
  for(const [key,name] of [['samShape','胸形'],['samFat','体脂']]){
    const row=document.createElement('div')
    row.className='setting'
    const {value,mapping}=milk.sliders[key]
    row.title=mapping.map(([name,a,b])=>name+'  '+a+' → '+b).join('\n')
    row.innerHTML=`<div><label for="${key}">${name}</label><output id="val-${key}" for="${key}"></output></div>
      <input type="range" min="0" max="1" step="0.0000001" id="${key}" aria-label="${name}">`
    const el=row.querySelector('input'),out=row.querySelector('output')
    const reset=resetControl(el,name,()=>{
      if(change(key,value))p[key]=value
      sync()
    })
    row.firstChild.append(reset)
    editNumber(el,out)
    el.oninput=e=>{
      e.stopPropagation()
      if(change(key,+el.value))p[key]=+el.value
      sync()
    }
    controls.append(row)
    rows.push({key,el,out,reset,value})
  }
  return ()=>{
    host.hidden=p.region!=='breasts'||p.binding!=='vam'||!p.BreastControl
    syncSolver?.()
    lock.checked=p.milkLock
    const key=source()
    title.textContent=looks[key]?.name??'Milk Truck Arrival 2.1'
    restore.title='应用 '+title.textContent+' 的原版物理参数并关闭 TittyMagic'
    host.querySelector('#milkRate').textContent=p.hz+' Hz · 上限 2'
    controls.hidden=imprint.parentNode.hidden=p.figure!=='sam'
    imprint.checked=!!p.samImprint
    for(const {key,el,out,reset,value} of rows){
      rangePosition(el,p[key],1)
      out.textContent=String(p[key])
      reset.disabled=p[key]===value
    }
  }
}
