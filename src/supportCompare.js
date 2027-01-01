import {ranges,usesVam} from './settings.js'
import {editNumber,rangePosition} from './parameterDefaults.js'

export function supportHint(p){
  if(!usesVam(p))return 'Select a VaM upper body'
  if(!p.cloth)return 'Select a top first'
  if(p.engine!=='lab')return 'Switch to Volume-Preserving'
  return ''
}

export function supportBadge(badge,side,value){
  const label=side+' · Support '+value+'%'
  if(badge.textContent!==label)badge.textContent=label
}

// B's support is a comparison setting. Never pass it into the scene's
// delegated input handler or serialize it as part of the character.
export function supportControls(host,toggle,change){
  const [,,min,max,step]=ranges.support
  const root=document.createElement('div')
  root.id='supportTools'
  root.innerHTML=`<div class="row">
    <button type="button" class="box" id="supportCompare" aria-pressed="false" aria-describedby="supportHint">Support Compare</button>
    <span id="supportHint"></span>
    </div>
    <div id="peerSupportRow" class="setting">
      <div><label for="peerSupport">B · Support</label><output id="val-peerSupport" for="peerSupport"></output></div>
      <input type="range" id="peerSupport" aria-label="B side support" min="${min}" max="${max}" step="${step}" value="160">
    </div>`
  host.append(root)
  const button=root.querySelector('#supportCompare'),hint=root.querySelector('#supportHint')
  const input=root.querySelector('#peerSupport'),output=root.querySelector('#val-peerSupport')
  const value=()=>+input.value
  function display(){
    rangePosition(input,value(),max)
    output.textContent=value()+'%'
    input.setAttribute('aria-valuetext',output.textContent)
  }
  editNumber(input,output)
  button.onclick=toggle
  input.oninput=e=>{
    e.stopPropagation()
    change()
  }
  return {value,sync(p,active,busy){
    const reason=busy?'Close active comparison first':supportHint(p)
    button.disabled=input.disabled=!!reason
    output.tabIndex=input.disabled?-1:0
    button.setAttribute('aria-pressed',String(active))
    button.classList.toggle('selected',active)
    button.textContent=active?'Close Support Compare':'Support Compare'
    hint.textContent=reason
    hint.hidden=!reason
    display()
  }}
}
