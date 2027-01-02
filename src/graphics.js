import {resetControl} from './ui.js'
import {setControl} from './parameterDefaults.js'

export function graphics(display){
  const section=document.createElement('details')
  section.dataset.studio=''
  section.open=true
  section.id='graphics'
  section.innerHTML=`<summary>Graphics</summary>
  <div class="line"><select id="quality" aria-label="Quality"><option value="auto">Auto</option><option value="eco">Performance</option><option value="fine">High</option></select></div>
  <output id="renderStats"></output><output id="timeStats"></output>`
  document.getElementById('lightRig').closest('details').before(section)
  const quality=section.querySelector('select')
  if(globalThis.jiggleMaps){
    for(const option of quality.options)option.textContent+=' · '+({eco:'1K',auto:'2K',fine:'4K'})[option.value]
  }
  const resetQuality=resetControl(quality,'Quality',()=>setControl(quality,'auto','change'))
  resetQuality.disabled=true
  quality.after(resetQuality)
  quality.onchange=e=>{display.quality=e.target.value;resetQuality.disabled=display.quality==='auto'}
}
