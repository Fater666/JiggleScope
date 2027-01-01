import {defaults,joints,cleanPose,poseAt,putKey} from './performance.js'
import {$,icon,notice,resetControl} from './ui.js'
import {setControl,editNumber} from './parameterDefaults.js'

const end=10
function restore(key){
  try{
    const {poses,keys}=JSON.parse(localStorage.getItem(key))
    const library=new Map(poses.filter(([name])=>typeof name==='string').map(([name,q])=>[name,cleanPose(q)]))
    const timeline=keys.filter(k=>Number.isFinite(k.time)&&k.time>=0&&k.time<=end)
      .reduce((list,k)=>putKey(list,k.time,k.pose),[])
    return {library,timeline}
  }catch{return {library:new Map(),timeline:[]}}
}
export function editor(scene,peer,{enter,pause,leave}){
  const storage='jl-editor-1-'+(peer?'b':'a')
  const {library,timeline}=restore(storage)
  let keys=timeline,q={...defaults},time=0,active=false,running=false
  const box=document.createElement('details')
  box.id='poseStudio';box.dataset.studio=''
  box.innerHTML=`<summary><i></i>姿势编辑<i></i></summary>
    <button class="box" id="poseEdit">编辑姿势</button>
    <div id="poseTools" hidden>
      <p>拖动手腕（绿色）或脚踝（橙色）。转动视角可调整前后位置。</p>
      <div class="line"><select id="joint" aria-label="关节组">
        <option value="torso">脊柱与头部</option>
        <option value="left">左臂</option><option value="right">右臂</option>
        <option value="leftFoot">左腿</option><option value="rightFoot">右腿</option>
      </select><button class="box" id="neutral">复位</button></div>
      <div id="angles"></div>
      <div class="line"><input type="text" maxlength="40" id="poseName" placeholder="姿势名称" aria-label="姿势名称"><button class="box" id="poseSave">保存姿势</button></div>
      <div class="line"><select id="library" aria-label="已保存的姿势"></select><button class="box" id="poseLoad">载入</button><button class="box" id="poseDelete">删除</button></div>
      <div class="setting"><div><label for="cursor">时间轴</label><output id="clock"></output></div><input id="cursor" aria-label="时间轴" type="range" min="0" max="${end}" step=".05"></div>
      <div id="keys"></div>
      <div class="line"><button class="box" id="addKey">设置关键帧</button><button class="box" id="cutKey">删除关键帧</button><button class="box" id="loop">循环播放</button></div>
      <p>至少设置两个关键帧才能播放。首尾姿势一致时可无缝循环。</p>
    </div>`
  $('settings').prepend(box)
  icon(box.querySelector('i'),'body');icon(box.querySelector('i:last-child'),'down')
  const rewind=resetControl($('cursor'),'时间轴',()=>seek(0))
  $('clock').after(rewind)
  editNumber($('cursor'),$('clock'))
  function persist(){
    try{localStorage.setItem(storage,JSON.stringify({poses:[...library],keys}))}
    catch{notice('无法写入本地存储，本次更改仅在当前页面有效。')}
  }
  function refreshLibrary(){
    $('library').replaceChildren(...[...library.keys()].map(n=>new Option(n,n)))
    $('poseLoad').disabled=$('poseDelete').disabled=$('library').disabled=!library.size
  }
  function slider(input,value){
    input.value=value
    input.style.setProperty('--pct',100*(value-input.min)/(input.max-input.min)+'%')
  }
  function drawFields(){
    for(const input of $('angles').querySelectorAll('input[type=range]')){
      const v=Math.round(q[input.name])
      slider(input,v)
      const row=input.closest('.setting')
      row.querySelector('output').textContent=v+(/[XYZ]$|drop/.test(input.name)?' 厘米':'°')
      row.querySelector('[data-reset-for]').disabled=q[input.name]===defaults[input.name]
    }
  }
  function group(id){
    $('joint').value=id
    $('angles').innerHTML=Object.entries(joints[id]).map(([k,[label,min,max]])=>
      `<div class="setting"><div><label for="pose-${k}">${label}</label><output></output></div><input type="range" id="pose-${k}" min="${min}" max="${max}" step="1" name="${k}" aria-label="${label}"></div>`).join('')
    for(const input of $('angles').querySelectorAll('input[type=range]')){
      const output=input.closest('.setting').querySelector('output')
      output.after(resetControl(input,input.getAttribute('aria-label'),()=>setControl(input,defaults[input.name])))
      editNumber(input,output)
    }
    drawFields()
  }
  const snap=v=>Math.round(v*20)/20
  function clock(){
    slider($('cursor'),time)
    rewind.disabled=!running&&time===0
    $('clock').textContent=time.toFixed(2)+' 秒'
    $('cutKey').disabled=running||!keys.some(k=>k.time===time)
    $('addKey').disabled=running
    $('loop').disabled=keys.length<2
    $('loop').textContent=running?'停止':'循环播放'
    for(const b of $('keys').children)b.classList.toggle('selected',+b.value===time)
  }
  function stop(){
    if(running){running=false;time=snap(time);pause(true)}
    clock()
  }
  function seek(t){
    stop();time=t
    if(keys.length)q=poseAt(keys,t)
    drawFields();clock()
  }
  function renderKeys(){
    $('keys').replaceChildren(...keys.map(k=>{
      const b=document.createElement('button')
      b.textContent=k.time.toFixed(2)+' 秒';b.value=k.time;b.onclick=()=>seek(k.time)
      return b
    }))
    clock()
  }
  function close(restore=true){
    if(!active)return
    active=running=false
    $('poseEdit').textContent='编辑姿势'
    $('poseTools').hidden=true
    leave(restore)
  }
  $('poseEdit').onclick=()=>{
    if(active)return close()
    if(!enter())return
    active=true
    $('poseTools').hidden=false
    $('poseEdit').textContent='退出编辑'
    renderKeys();drawFields()
  }
  $('joint').onchange=()=>group($('joint').value)
  $('angles').oninput=e=>{stop();q[e.target.name]=+e.target.value;drawFields()}
  $('neutral').onclick=()=>{stop();q={...defaults};drawFields()}
  scene.handles.bind($('view'),(side,foot,hit)=>{
    if(!active||running||box.inert)return
    const key=side+(foot?'Foot':'')
    q=cleanPose({...q,[key+'X']:hit.x,[key+'Y']:hit.y+(foot?123.85:0),[key+'Z']:hit.z})
    if($('joint').value!==key)group(key)
    else drawFields()
  })
  $('poseSave').onclick=()=>{
    let name=$('poseName').value.trim()
    if(!name){let i=1;while(library.has('姿势 '+i))i++;name='姿势 '+i}
    library.set(name,cleanPose(q));refreshLibrary();$('library').value=name
    $('poseName').value='';persist()
  }
  $('poseLoad').onclick=()=>{stop();q={...library.get($('library').value)};drawFields()}
  $('poseDelete').onclick=()=>{library.delete($('library').value);refreshLibrary();persist()}
  $('cursor').oninput=e=>seek(+e.target.value)
  $('addKey').onclick=()=>{keys=putKey(keys,time,q);renderKeys();persist()}
  $('cutKey').onclick=()=>{keys=keys.filter(k=>k.time!==time);renderKeys();persist()}
  $('loop').onclick=()=>{
    if(running)return stop()
    seek(keys[0].time)
    running=true;clock();pause(false)
  }
  refreshLibrary();group('torso')
  return {
    close,
    current(markers=true){return active?{...q,editing:markers&&!running}:null},
    advance(dt){
      if(!running)return
      const start=keys[0].time,duration=keys.at(-1).time-start
      time=start+(time-start+dt)%duration
      q=poseAt(keys,time)
    },
    refresh(){
      if(running){clock();drawFields()}
    }
  }
}
