import {isCharacter} from './figureLibrary.js'
import {readPack,packName} from './hdPack.js'
import {resetControl} from './ui.js'
import {setControl} from './parameterDefaults.js'

export function graphics(p,display,scene,controller,panels,notice,peer){
  const section=document.createElement('details')
  section.dataset.studio=''
  section.open=true
  section.id='graphics'
  const fileMode=!/^https?:/.test(document.baseURI)
  const label=fileMode?'Open HD model pack…':'Load HD model · '+(HD_SIZE/1e6).toFixed(1)+' MB'
  section.innerHTML=`<summary>Graphics</summary>
  <div class="line"><button id="hdLoad" data-zone="full" class="box">${label}</button><input type="file" accept=".bin" hidden>
  <select id="quality" aria-label="Quality"><option value="auto">Auto</option><option value="eco">Performance</option><option value="fine">High</option></select></div>
  <output id="renderStats"></output><output id="timeStats"></output><p id="hdStatus" data-zone="full" role="status">${fileMode?'Select the matching '+packName+'.':'Model preference is saved when local storage is available.'} The HD model wears a fixed athletic outfit; contact tools and clothing changes switch back to the standard model.</p>`
  document.getElementById('stature').closest('details').before(section)
  for(const el of section.querySelectorAll('[data-zone]'))el.hidden=p.region!=='full'
  const button=section.querySelector('button'),input=section.querySelector('input')
  const status=section.querySelector('p'),info=status.textContent
  const quality=section.querySelector('select')
  if(globalThis.jiggleMaps){
    for(const option of quality.options)option.textContent+=' · '+({eco:'1K',auto:'2K',fine:'4K'})[option.value]
  }
  const resetQuality=resetControl(quality,'Quality',()=>setControl(quality,'auto','change'))
  resetQuality.disabled=true
  quality.after(resetQuality)
  quality.onchange=e=>{display.quality=e.target.value;resetQuality.disabled=display.quality==='auto'}
  if(typeof MILK_EDITION!=='undefined'&&MILK_EDITION){
    button.remove();input.remove();status.remove()
    return ()=>{}
  }
  const scope=fileMode?document.baseURI.split(/[?#]/)[0]:new URL('.',document.baseURI).href
  const preference='jl:hd:'+scope+(peer?':B':':A')
  let loaded=false,saved=false,attempted=false,cancelled=false
  function chooseHD(on){
    toggle(on)
    try{
      if(on)localStorage.setItem(preference,'on')
      else localStorage.removeItem(preference)
    }catch{/* Private browsing can block preferences. */}
  }
  function toggle(on){
    display.hd=on
    button.textContent=on?'Use Standard Model':loaded?'Use HD Model':label
    button.classList.toggle('active',on)
    status.textContent=on?'HD model · '+(saved?'Saved offline':'Session only')+'. Fixed outfit; contact tools, clothing changes, and mesh overlays switch back to standard.':info
    if(on){
      if(display.wire||display.heat)document.getElementById('surface').click()
      controller.clear()
      controller.choose('orbit')
      if(p.locationSet==='none')p.locationSet='neutral'
      panels.sync()
    }
  }
  async function load(file,cacheOnly=false){
    cancelled=false
    button.disabled=true
    status.textContent='Loading HD model…'
    try{
      const pack=await readPack(file,{cacheOnly})
      if(!pack){status.textContent=info;return}
      await scene.installHD(pack.bytes)
      loaded=true;saved=pack.cached
      if(!cancelled&&p.region==='full')chooseHD(true)
      else toggle(false)
    }catch(e){
      status.textContent='Failed to load HD model. '+(fileMode?'Select the matching '+packName+'.':'Check your connection and try again.')
    }finally{button.disabled=false}
  }
  button.onclick=()=>loaded?chooseHD(!display.hd):fileMode?input.click():load()
  input.onchange=()=>{if(input.files[0])load(input.files[0]);input.value=''}
  function standard(){
    cancelled=true
    if(display.hd){
      toggle(false)
      if(p.region==='full')notice('Switched to standard model. Re-enable HD under Graphics.')
    }
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('#wardrobe,[data-panel="clothes"],[data-panel="contact"],[data-tool]:not([data-tool="orbit"],[data-tool="move"])'))standard()
  },true)
  document.addEventListener('input',e=>{
    if(e.target.closest('[data-group="clothes"]'))standard()
  },true)
  // Called on region changes, including initial and shared configurations.
  // A missing or outdated copy always requires a new explicit download.
  return function restore(){
    if(isCharacter(p.figure)||p.region!=='full'||attempted||loaded||button.disabled)return
    attempted=true
    try{
      if(localStorage.getItem(preference)==='on')load(undefined,true)
    }catch{/* Standard is always available. */}
  }
}
