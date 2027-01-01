import {galleryStart,initial,entryMax} from './settings.js'
import {isCharacter} from './figureLibrary.js'
import {outfits} from './wardrobe.js'
import {pastiePreset} from './pastieStyles.js'
import {sceneLightDefaults} from './appearance.js'

// The geometry/lighting reference used by the gallery differs from the
// generic laboratory rig. Garments have their own support, fit and dye.
export function parameterDefault(p,key){
  if(p.lightRig==='aofie'&&Object.hasOwn(sceneLightDefaults,key))return sceneLightDefaults[key]
  if(p.milkLock!==undefined){
    if(key==='hz')return 60
    if(p.figure==='aofie'&&p.region==='breasts'&&globalThis.jiggleMaps&&globalThis.document?.body?.classList.contains('bench')){
      if(key==='mode')return 'walk'
      if(key==='garment')return 'sport'
    }
    if((p.figure==='luna'||p.figure==='redux')&&key==='mode')return 'rest'
    if((p.figure==='luna'||p.figure==='redux')&&key==='garment')return 'sport'
    if(key==='mode'&&p.region==='breasts')return globalThis.jigglePhysX?'frontPress':'milk'
  }
  if(key==='softness')return 50
  if(key==='quality')return 'auto'
  if(key==='rate')return '1'
  if(key==='garment')return ''
  if(key==='patchTint')return pastiePreset(p.pasties)?.slots[0].color??initial.patchTint
  const gallery=isCharacter(p.figure)
  if(key==='mode')return gallery&&p.region==='breasts'?galleryStart.mode:initial.mode
  const garment=p.cloth?outfits[p.garment]:null
  if(garment){
    if(key==='tint')return garment.color
    if(key==='bottomTint'&&garment.bottomColor)return garment.bottomColor
    if(key==='support'||key==='compression')return garment[key]
  }
  return (gallery?galleryStart:initial)[key]
}

// Use the same input event as the original control. This includes any
// validation, recording guards, mutually dependent values and A/B sync.
export function setControl(input,value,eventName='input'){
  if(input.disabled)return
  // Expand before assigning. An HTML range clamps assignments immediately.
  if(input.type==='range'&&value>+input.max&&value<=(entryMax[input.id]??+input.max))input.max=value
  if(input.type==='checkbox')input.checked=value
  else input.value=String(value)
  input.dispatchEvent(new Event(eventName,{bubbles:true}))
}

// While dragging from a typed value, keep the scale fixed until release.
export function rangePosition(input,value,rail){
  const top=Math.max(rail,value,input.dragMax||0)
  if(+input.max!==top)input.max=top
  input.value=value
  input.style.setProperty('--pct',100*(value-input.min)/(top-input.min)+'%')
}

// Numeric entry shares the slider's grid but can extend its range. Arrow keys keep
// working on the slider. An empty edit or Escape cancels the entry.
export function editNumber(input,output){
  const name=input.getAttribute('aria-label')
  output.tabIndex=0
  output.setAttribute('role','button')
  output.setAttribute('aria-label','Enter '+name)
  output.classList.add('editableValue')
  const rail=+input.max,limit=entryMax[input.id]??rail
  output.title='Click to type a value ('+input.min+'–'+limit+')'
  if(limit>rail){
    input.addEventListener('pointerdown',()=>{input.dragMax=+input.max})
    const release=()=>{input.dragMax=0;rangePosition(input,+input.value,rail)}
    input.addEventListener('lostpointercapture',release)
    input.addEventListener('pointerup',release)
    input.addEventListener('pointercancel',release)
    input.addEventListener('blur',release)
    input.addEventListener('change',release)
  }
  function open(){
    if(input.disabled||output.hidden)return
    const field=document.createElement('input')
    field.type='number'
    field.inputMode=Number(input.step)<1?'decimal':'numeric'
    field.className='parameterNumber'
    field.setAttribute('aria-label',name+' value')
    for(const key of ['min','step','value'])field[key]=input[key]
    field.max=limit
    output.hidden=true
    output.after(field)
    field.oninput=e=>e.stopPropagation()
    field.onchange=e=>e.stopPropagation()
    field.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Escape'||e.key==='Enter'){
        e.preventDefault()
        if(e.key==='Escape')field.value=''
        field.blur()
        output.focus({preventScroll:true})
      }
    }
    field.onblur=()=>{
      const value=field.valueAsNumber
      field.remove()
      output.hidden=false
      if(!Number.isFinite(value))return
      const min=+input.min,step=+input.step
      const snapped=min+Math.round((value-min)/step)*step
      setControl(input,Math.max(min,Math.min(limit,+snapped.toFixed(9))))
    }
    field.focus({preventScroll:true})
    field.select()
  }
  output.onclick=open
  output.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();open()}
  }
}
