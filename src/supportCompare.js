import {ranges,usesVam} from './settings.js'
import {editNumber,rangePosition} from './parameterDefaults.js'

export function supportHint(p){
  if(!usesVam(p))return '请选择 VaM 上身'
  if(!p.cloth)return '请先选择上衣'
  if(p.engine!=='lab')return '请切换到体积保持'
  return ''
}

export function supportBadge(badge,side,value){
  const label=side+' · 承托 '+value+'%'
  if(badge.textContent!==label)badge.textContent=label
}

// B's support is a comparison setting. Never pass it into the scene's
// delegated input handler or serialize it as part of the character.
export function supportControls(host,toggle,change){
  const [,,min,max,step]=ranges.support
  const root=document.createElement('div')
  root.id='supportTools'
  root.innerHTML=`<div class="row">
    <button type="button" class="box" id="supportCompare" aria-pressed="false" aria-describedby="supportHint">承托对比</button>
    <span id="supportHint"></span>
    </div>
    <div id="peerSupportRow" class="setting">
      <div><label for="peerSupport">B · 承托强度</label><output id="val-peerSupport" for="peerSupport"></output></div>
      <input type="range" id="peerSupport" aria-label="B 侧承托强度" min="${min}" max="${max}" step="${step}" value="160">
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
    const reason=busy?'请先关闭当前对比':supportHint(p)
    button.disabled=input.disabled=!!reason
    output.tabIndex=input.disabled?-1:0
    button.setAttribute('aria-pressed',String(active))
    button.classList.toggle('selected',active)
    button.textContent=active?'关闭承托对比':'承托对比'
    hint.textContent=reason
    hint.hidden=!reason
    display()
  }}
}
