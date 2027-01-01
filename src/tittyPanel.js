import {calibrateMagic,magicFields,magicDefaults,gravityKeys} from './tittyMagic.js'
import {nativeTorso} from './nativeTorso.js'
import {rangePosition} from './parameterDefaults.js'

const fixed=(v,n)=>Number(v.toFixed(n))||0
const precision=step=>Math.round(-Math.log10(step))
const suffix=unit=>unit==='°'?unit:unit?' '+unit:''
const groups=[
  ['Angles & Limits',['up','down','target','base','yaw','yawLimit','distance']],
  ['Joint Physics',['spring','damper','axialK','axialD','lateralK','lateralD','cog','inertiaX','inertiaY']],
  ['Soft Physics',['on','collide','pressure','distortion','depth','fatK','fatD','fatMass','radius','inset','feedback','threshold','maxFeedback']],
  ['Directional Gravity',['link',...gravityKeys]],
  ['Force Morphing',['shape','shapeUp','shapeFront','shapeBack']]
]
const bound=(v,a,b)=>Math.min(b,Math.max(a,v))
export function tittyPanel(host,p,resetControl,changed){
  const root=document.createElement('section')
  root.id='tittyMagic'
  root.innerHTML=`<div class="tmHeading"><label for="tm-enabled">TittyMagic</label>
    <span>1.3.9</span><input id="tm-enabled" aria-label="Enable TittyMagic" type="checkbox"></div>
    <div id="tmFields"></div>`
  host.prepend(root)
  const active=root.querySelector('#tm-enabled'),fields=root.querySelector('#tmFields')
  const rows=[]
  let cal
  const getAsset=()=>nativeTorso(p.figure,p.breastSize,p)
  const defaults=magicDefaults()
  function write(key,number){
    const next={...p.TittyMagic,[key]:number}
    if(next.link&&(key==='link'||gravityKeys.includes(key))){
      const m=key==='link'?next.gravityUp:number
      for(const k of gravityKeys)next[k]=m
    }
    p.TittyMagic=next
    changed()
  }
  active.oninput=()=>write('enabled',active.checked)
  function add(parent,key){
    const spec=magicFields[key]
    const {name,label,value,min,max,step,unit,offset}=spec
    const flag=typeof value==='boolean',id='tm-'+key
    const box=document.createElement('div')
    box.className='setting tmSetting'+(flag?' tmFlag':'')
    box.title=name
    box.innerHTML=`<div><label for="${id}">${label}</label>`+(flag?
      `<input type="checkbox" id="${id}"></div>`:
      `${offset?'<button type="button" class="tmDelta"></button>':''}<output tabindex="0" role="button" for="${id}" class="editableValue" id="val-${id}"></output></div>
       <input type="range" min="${min}" max="${max}" step="${step}" id="${id}">`)
    const input=box.querySelector('input'),out=box.querySelector('output'),delta=box.querySelector('.tmDelta')
    const reset=resetControl(input,label,()=>write(key,defaults[key]))
    box.firstChild.append(reset)
    input.setAttribute('aria-label',label)
    function setValue(n){
      const v=bound(n+(key==='up'?cal.applied.base:0),min,max)
      write(key,offset?v-cal.base[key]:v)
    }
    input.oninput=()=>flag?write(key,input.checked):setValue(+input.value)
    function edit(button,isOffset){
      if(input.disabled||button.hidden)return
      const base=offset?cal.base[key]:0
      const field=document.createElement('input')
      field.type='number';field.step='any'
      field.className='parameterNumber'
      field.setAttribute('aria-label',label+(isOffset?' offset':' value'))
      field.min=min-(isOffset?base:0)
      field.max=max-(isOffset?base:0)
      field.value=isOffset?fixed(cal.applied[key],6):fixed(offset?cal.value[key]:p.TittyMagic[key],precision(step))
      const before=field.value
      button.hidden=true;button.after(field)
      field.onkeydown=e=>{
        e.stopPropagation()
        if(['Enter','Escape'].includes(e.key)){
          e.preventDefault()
          if(e.key==='Escape')field.value=''
          field.blur()
          button.focus({preventScroll:true})
        }
      }
      field.onblur=()=>{
        const n=field.valueAsNumber,edited=before!==field.value
        field.remove();button.hidden=false
        if(!edited||!Number.isFinite(n))return
        const snapped=fixed(Math.round(n/step)*step,precision(step))
        if(isOffset)write(key,bound(snapped,min-base,max-base))
        else setValue(snapped)
      }
      field.focus();field.select()
    }
    if(out){
      out.setAttribute('aria-label','Enter '+label)
      out.onclick=()=>edit(out,false)
      out.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();out.click()}}
    }
    if(delta){
      delta.setAttribute('aria-label','Enter '+label+' offset')
      delta.onclick=()=>edit(delta,true)
    }
    parent.append(box)
    rows.push({key,spec,box,input,out,delta,reset,flag})
  }
  for(const k of ['joint','soft','quick','mass'])add(fields,k)
  for(const [title,keys] of groups){
    const detail=document.createElement('details')
    const summary=document.createElement('summary')
    summary.textContent=title
    detail.append(summary)
    for(const key of keys)add(detail,key)
    fields.append(detail)
  }
  return ()=>{
    const opts=p.TittyMagic
    root.hidden=!opts
    if(!opts)return
    active.checked=opts.enabled
    fields.hidden=!active.checked
    if(!active.checked)return
    cal=calibrateMagic(getAsset(),opts,p.hz)
    if(rows.some(({key})=>cal.applied[key]!==opts[key])){
      p.TittyMagic=cal.applied
      cal=calibrateMagic(getAsset(),p.TittyMagic,p.hz)
    }
    for(const {key,spec,box,input,out,delta,reset,flag} of rows){
      const {offset,unit,max,min,step,name}=spec
      const n=cal.applied[key],base=offset?cal.base[key]:0
      const locked=!opts.on&&(key==='soft'||key==='distance'||(groups[2][1].includes(key)&&key!=='on'))
      input.disabled=locked;box.classList.toggle('inactive',locked)
      reset.disabled=locked||Math.abs(n-defaults[key])<1e-9
      reset.title=offset?'Clear '+spec.label+' offset':'Reset '+spec.label
      if(flag){input.checked=n;continue}
      const digits=precision(step),v=offset?cal.value[key]:n
      const text=v.toFixed(digits)+suffix(unit)
      rangePosition(input,v,max)
      out.textContent=text
      out.title=offset?'Enter calibrated base + offset':'Click to type a value'
      out.tabIndex=locked?-1:0
      input.setAttribute('aria-valuetext',text)
      if(delta){
        delta.disabled=locked
        delta.textContent='Δ '+(fixed(n,digits)>0?'+':'')+fixed(n,digits).toFixed(digits)
        delta.title='Base '+base.toFixed(digits)+', offset range '+(min-base).toFixed(digits)+' to '+(max-base).toFixed(digits)
        box.title=name+' · '+delta.title
      }
    }
  }
}
