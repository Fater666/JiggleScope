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
  const label=fileMode?'打开高清模型包…':'加载高清模型 · '+(HD_SIZE/1e6).toFixed(1)+' MB'
  section.innerHTML=`<summary>画面</summary>
  <div class="line"><button id="hdLoad" data-zone="full" class="box">${label}</button><input type="file" accept=".bin" hidden>
  <select id="quality" aria-label="画质"><option value="auto">自动</option><option value="eco">性能优先</option><option value="fine">高画质</option></select></div>
  <output id="renderStats"></output><output id="timeStats"></output><p id="hdStatus" data-zone="full" role="status">${fileMode?'请选择配套的 '+packName+'。':'允许本地存储时会记住模型选择。'}高清模型穿固定运动装。接触和换装会切回标准模型。</p>`
  document.getElementById('stature').closest('details').before(section)
  for(const el of section.querySelectorAll('[data-zone]'))el.hidden=p.region!=='full'
  const button=section.querySelector('button'),input=section.querySelector('input')
  const status=section.querySelector('p'),info=status.textContent
  const quality=section.querySelector('select')
  if(globalThis.jiggleMaps){
    for(const option of quality.options)option.textContent+=' · '+({eco:'1K',auto:'2K',fine:'4K'})[option.value]
  }
  const resetQuality=resetControl(quality,'画质',()=>setControl(quality,'auto','change'))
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
    button.textContent=on?'使用标准模型':loaded?'使用高清模型':label
    button.classList.toggle('active',on)
    status.textContent=on?'高清模型 · '+(saved?'已离线保存':'仅本次有效')+'。服装固定，接触、换装和网格检查会切回标准模型。':info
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
    status.textContent='正在加载高清模型…'
    try{
      const pack=await readPack(file,{cacheOnly})
      if(!pack){status.textContent=info;return}
      await scene.installHD(pack.bytes)
      loaded=true;saved=pack.cached
      if(!cancelled&&p.region==='full')chooseHD(true)
      else toggle(false)
    }catch(e){
      status.textContent='高清模型加载失败。'+(fileMode?'请选择匹配的 '+packName+'。':'请检查网络后重试。')
    }finally{button.disabled=false}
  }
  button.onclick=()=>loaded?chooseHD(!display.hd):fileMode?input.click():load()
  input.onchange=()=>{if(input.files[0])load(input.files[0]);input.value=''}
  function standard(){
    cancelled=true
    if(display.hd){
      toggle(false)
      if(p.region==='full')notice('已切换到标准模型，可在「画面」中切回高清模型。')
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
