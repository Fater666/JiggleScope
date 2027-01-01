import {milkEdition} from './milk.js'
import {blocks,completeBlocks,personDefaults,physicsReference,exportPhysics,importPhysics} from './vamParameters.js'
import {editNumber,rangePosition,setControl} from './parameterDefaults.js'
import {nativeTorso} from './nativeTorso.js'
import {tittyPanel} from './tittyPanel.js'
import {magicFromFile,magicStorable} from './tittyMagic.js'

export function vamPanel(container,p,resetControl,changed,notice){
  const panel=document.createElement('div')
  panel.id='vamPhysics'
  panel.hidden=true
  panel.addEventListener('input',event=>event.stopPropagation())
  panel.innerHTML=`<div class="physicsTabs" role="group" aria-label="VaM 胸部物理">
    <button type="button" aria-pressed="true" title="F Breast Physics 1">关节物理 1</button>
    <button type="button" aria-pressed="false" title="F Breast Physics 2">软体物理 2</button>
    </div>
    <div id="BreastControl" aria-label="F Breast Physics 1"></div>
    <div id="BreastPhysicsMesh" aria-label="F Breast Physics 2" hidden></div>
    <div id="vamFiles"><button class="box" type="button">导入参数</button><button class="box" type="button">导出参数</button><input type="file" accept=".json,.vap" hidden></div>`
  container.querySelector('#contactTest').before(panel)
  const showMagic=tittyPanel(panel,p,resetControl,changed)
  const rawTabs=panel.querySelector('.physicsTabs')
  const tabs=panel.querySelectorAll('.physicsTabs button')
  const sections=Object.keys(blocks).map(id=>panel.querySelector('#'+id))
  for(const [i,btn] of tabs.entries())btn.onclick=()=>{
    for(const [k,item] of tabs.entries()){
      item.setAttribute('aria-pressed',String(k===i))
      sections[k].hidden=k!==i
    }
  }
  const widgets=[]
  const fieldsById=milkEdition?completeBlocks:blocks
  const auto=()=>nativeTorso(p.figure,p.breastSize,p).radius/100
  for(const [id,fields] of Object.entries(fieldsById)){
    const section=panel.querySelector(id==='geometry'?'#BreastPhysicsMesh':'#'+id)
    const grid=document.createElement('div')
    grid.className='vamValues'
    section.append(grid)
    const regional=document.createElement('details'),groupGrid=document.createElement('div')
    regional.innerHTML='<summary>分区倍率</summary>'
    regional.append(groupGrid);groupGrid.className='vamValues'
    if(id==='BreastPhysicsMesh')section.append(regional)
    if(milkEdition&&id==='BreastControl'){
      regional.querySelector('summary').textContent='其他轴向'
      section.append(regional)
    }
    for(const [key,[label,name,ref,min,max,step,unit='']] of Object.entries(fields)){
      const flag=typeof ref==='boolean',code=id+'-'+key
      const el=document.createElement('div')
      el.className='setting'
      el.title=name+' · '+id+'.'+key
      el.innerHTML=`<div><label for="${code}">${label}</label>`+
        (flag?`<input id="${code}" type="checkbox"></div>`:
        `<output for="${code}" id="val-${code}"></output></div><input id="${code}" type="range" min="${min}" max="${max}" step="${step}">`)
      const input=el.querySelector('input'),out=el.querySelector('output')
      input.setAttribute('aria-label',label)
      function update(value){
        p[id]={...p[id],[key]:value}
        changed()
      }
      const reset=resetControl(input,label,()=>update(personDefaults(physicsReference(p))[id][key]))
      el.firstChild.append(reset)
      if(out){
        if(milkEdition){
          // File values need up to nine decimals. Preserve the existing
          // larger keyboard increments for interactive adjustments.
          input.step='0.000000001'
          input.addEventListener('keydown',e=>{
            const sign=({ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1})[e.key]
            if(!sign)return
            e.preventDefault()
            setControl(input,+(Number(input.value)+sign*step).toFixed(9))
          })
        }
        editNumber(input,out)
      }
      input.oninput=e=>{
        e.stopPropagation()
        update(flag?input.checked:+input.value)
      }
      if(flag)el.classList.add('flag')
      ;((key.startsWith('group')||id==='BreastControl'&&!Object.hasOwn(blocks.BreastControl,key))?groupGrid:grid).append(el)
      widgets.push({id,key,el,input,out,reset,flag,min,max,unit})
    }
  }
  const [load,save]=panel.querySelectorAll('#vamFiles button')
  const file=panel.querySelector('#vamFiles input')
  load.title='读取 .vap 或单人物场景中的 BreastControl 和 BreastPhysicsMesh'
  save.title='导出当前支持的两个物理参数块，不包含人物外观'
  load.onclick=()=>file.click()
  file.onchange=async()=>{
    const source=file.files[0]
    file.value=''
    if(!source)return
    try{
      const json=JSON.parse((await source.text()).replace(/^\uFEFF/,''))
      const magic=p.TittyMagic&&magicFromFile(json)
      let values
      try{values=importPhysics(json,p)}catch(error){
        if(!magic||error.message!=='empty')throw error
        values={}
      }
      if(p.TittyMagic)values.TittyMagic=magic||{...p.TittyMagic,enabled:false}
      Object.assign(p,values)
      changed()
      notice(magic?'已导入 TittyMagic 参数':'已导入 VaM 胸部物理参数')
    }catch(error){
      notice(error.message==='multiple'?'请使用单个人物的参数文件':'没有可读取的 VaM 参数，或数值超出范围')
    }
  }
  save.onclick=()=>{
    const data=exportPhysics(p,auto())
    if(p.TittyMagic&&(!milkEdition||p.TittyMagic.enabled))data.storables.push(magicStorable(p.TittyMagic))
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url
    a.download=milkEdition&&!p.TittyMagic?.enabled?'Preset_'+p.figure+'-BreastPhysics.vap':
      p.figure+(p.TittyMagic?.enabled?'-TittyMagic':'-breast-physics')+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1500)
  }
  let figure,defaults
  return show=>{
    panel.hidden=!show
    if(!show)return
    showMagic()
    const magic=!!p.TittyMagic?.enabled
    load.title=p.TittyMagic?'读取单人物的 TittyMagic 插件参数或 VaM 原版参数':'读取 .vap 或单人物场景中的 BreastControl 和 BreastPhysicsMesh'
    save.title=p.TittyMagic?'导出当前的 TittyMagic 参数和原版参数块':'导出当前支持的两个物理参数块，不包含人物外观'
    if(milkEdition&&!magic)save.title='导出 VaM 胸部物理 .vap（含辅助碰撞器）'
    rawTabs.hidden=magic
    for(const [k,section] of sections.entries())section.hidden=magic||tabs[k].getAttribute('aria-pressed')!=='true'
    if(magic)return
    const preset=physicsReference(p)
    if(figure!==preset){figure=preset;defaults=personDefaults(figure)}
    for(const {id,key,el,input,out,reset,flag,min,max,unit} of widgets){
      const value=p[id][key]
      const automatic=key==='softVerticesColliderRadius'&&p[id].softVerticesUseAutoColliderRadius
      const inactive=p.engine==='physx'&&(id==='geometry'||/^position(Spring|Damper)[XY]$/.test(key))
      const disabled=inactive||id==='BreastPhysicsMesh'&&key!=='on'&&!p[id].on
      if(inactive)el.title=id==='geometry'?'辅助碰撞层暂未移植，保留导入值':'VaM 主关节此方向已锁定，保留导入值'
      reset.disabled=disabled||automatic||value===defaults[id][key]
      input.disabled=disabled||automatic
      el.classList.toggle('inactive',disabled||automatic)
      if(flag){input.checked=value;continue}
      const v=automatic?auto():value
      input.min=Math.min(v,min)
      rangePosition(input,v,max)
      const text=(automatic?v.toFixed(4):milkEdition?String(v):String(+v.toFixed(6)))+(unit==='°'?unit:unit?' '+unit:'')
      out.textContent=text
      out.tabIndex=input.disabled?-1:0
      input.setAttribute('aria-valuetext',text)
    }
  }
}
