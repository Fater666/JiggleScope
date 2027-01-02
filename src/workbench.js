import {ranges,usesVam} from './settings.js'
import {editNumber,rangePosition,setControl} from './parameterDefaults.js'
import {sectionNames} from './labels.js'
import {componentTree} from './componentTree.js'

const $=id=>document.getElementById(id)
const el=(tag,cls='',text='')=>{
  const n=document.createElement(tag)
  n.className=cls
  n.textContent=text
  return n
}
const labels={components:'Parts',quick:'Quick',body:'Body',clothes:'Outfit',physics:'Physics',scene:'Scene',tools:'Tools',motion:'Motion',all:'All Params'}
const sections={
  Motion:'motion','Butt geometry':'body',Character:'body','Face & hair':'body',Geometry:'body',Anatomy:'body',Pelvis:'body',
  Clothing:'clothes','Lower clothing':'clothes','Tissue properties':'physics','Butt tissue':'physics',
  'Scene & camera':'scene','Studio lighting':'scene',Environment:'scene',Simulation:'scene',Contact:'tools'
}
const joint='BreastControl-'
const angles=[joint+'targetRotationX',joint+'targetRotationY']
const response=[joint+'spring',joint+'damper']
const common=[
  ['Motion',['speed','amplitude','freq','sway','tiltGain','shakeGain']],
  ['Body & Outfit',['breastSize','support','peerSupport','compression','taut','folds','sag','fullness','depth','spacing','roundness','height','asym','samShape','samFat']],
  ['Physics Response',[...response,...angles,joint+'mass',joint+'positionSpringZ',joint+'positionDamperZ','gravity','keyLight','fillLight']]
]
const defaultPins=['speed','amplitude','breastSize','support',...response]
const favoritesKey='jigglelab-ux-preview:favorites:1'
function favorites(){
  try{
    const list=JSON.parse(localStorage.getItem(favoritesKey))
    if(Array.isArray(list))return new Set(list.map(id=>id.replace('.','-')))
  }catch{}
  return new Set(defaultPins)
}
const shapeKeys=['sag','fullness','size','depth','roundness','spacing','height','asym']
const fieldNames={breastSize:'Breast Size',[response[0]]:'Rebound',[response[1]]:'Damper',peerSupport:'B Support',samShape:'Breast Shape',samFat:'Body Fat'}
function nameOf(source){
  return fieldNames[source.id]||source.getAttribute('aria-label')||source.labels?.[0]?.textContent.trim()||source.id
}

// Shortcuts always send the original input event. The source retains the full
// value, reset target, solver logic and share/preset serialization.
function shortcut(id,icon,prefix='quick'){
  const source=$(id),name=nameOf(source)
  const row=el('div','setting shortcut')
  row.dataset.source=id
  const line=el('div'),label=el('label','',name),value=el('output')
  const input=el('input')
  input.type='range'
  input.id=prefix+'-'+id
  label.htmlFor=input.id
  input.setAttribute('aria-label',name)
  for(const key of ['min','max','step'])input[key]=source[key]
  const reset=document.querySelector('[data-reset-for="'+id+'"]')
  const button=el('button','shortcutReset')
  icon(button,'reset')
  button.title='Reset '+name
  button.setAttribute('aria-label',button.title)
  button.onclick=()=>reset?.click()
  line.append(label,value,button)
  row.append(line,input)
  input.oninput=e=>{e.stopPropagation();setControl(source,+input.value)}
  input.ondblclick=()=>reset?.click()
  input.onkeydown=e=>{
    if(!id.startsWith(joint)&&!id.startsWith('BreastPhysicsMesh-'))return
    const step={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key]
    if(!step)return
    e.preventDefault()
    source.dispatchEvent(new KeyboardEvent('keydown',{key:e.key,cancelable:true}))
  }
  editNumber(input,value)
  return {row,update(){
    input.disabled=source.disabled
    input.min=source.min
    rangePosition(input,+source.value,+source.max)
    value.textContent=id==='breastSize'?source.value+'%':$('val-'+id)?.textContent||source.value
    input.setAttribute('aria-valuetext',value.textContent)
    button.hidden=!reset||reset.disabled
    if(source.title)row.title=source.title
    if(id==='support')label.textContent=document.body.classList.contains('supportPair')?'A Support':name
  }}
}

export function installWorkbench(p,panels,{notice,icon,locked,play}){
  const body=document.body,settings=$('settings'),aside=settings.parentElement
  const compact=matchMedia('(max-width:900px), (max-height:540px)')
  const group=title=>settings.querySelector('details[data-section="'+title+'"]')
  body.classList.add('bench')
  function button(id,title,action,symbol,label=title){
    const b=el('button','',label)
    b.type='button'
    b.title=title
    b.setAttribute('aria-label',title)
    b.id=id
    b.onclick=action
    if(symbol){const s=el('i');b.prepend(s);icon(s,symbol)}
    return b
  }
  const nav=el('div','benchNav'),foot=el('div','benchFoot')
  nav.setAttribute('aria-label','Parameter categories')
  nav.setAttribute('role','group')
  settings.before(nav)
  settings.after(foot)
  const handle=el('button','sheetHandle')
  handle.id='sheetHandle'
  handle.type='button'
  handle.title='Expand or collapse panel'
  handle.setAttribute('aria-label','Expand or collapse panel')
  handle.setAttribute('aria-expanded','false')
  handle.innerHTML='<i></i>'
  handle.onclick=()=>{
    const expanded=body.classList.toggle('sheetExpanded')
    handle.setAttribute('aria-expanded',String(expanded))
  }
  aside.prepend(handle)
  const topBar=$('top'),displayBar=$('display')
  if(topBar&&displayBar&&!$('displayToggle')){
    const toggle=button('displayToggle','Display overlays',()=>{
      const open=topBar.classList.toggle('displayOpen')
      toggle.setAttribute('aria-pressed',String(open))
      toggle.classList.toggle('selected',open)
    },'layers','')
    toggle.classList.add('glass')
    toggle.setAttribute('aria-pressed','false')
    displayBar.before(toggle)
  }
  const syncMobileChrome=()=>{
    icon($('hidePanel'),compact.matches?'close':'panel')
    $('hidePanel').title=compact.matches?'Close panel':'Hide panel'
    if(!compact.matches||aside.hidden){
      body.classList.remove('sheetExpanded')
      handle.setAttribute('aria-expanded','false')
    }
  }
  let current='quick',pins=favorites()
  const tabs=['quick','body','clothes','physics','scene','tools']
  if(globalThis.jiggleMaps)tabs.unshift('components')
  for(const key of tabs)nav.append(button('page-'+key,labels[key],()=>show(key)))
  nav.append(button('findParam','Search parameters (/)',search,'search',''))
  const undo=button('undoParam','Undo (Ctrl + Z)',()=>restore(past,future),'undo','')
  const redo=button('redoParam','Redo (Ctrl + Shift + Z)',()=>restore(future,past),'redo','')
  $('defaults').before(undo,redo)
  const all=button('allParams','All Params',()=>show(current==='all'?'quick':'all'),'settings')
  const prefs=button('chooseParams','Customize',choosePins,'bookmark')
  const resetPage=button('resetPage','Reset Tab',resetVisible,'reset')
  foot.append(all,prefs,resetPage)
  const save=button('savePreset','Save Preset',()=>{
    $('presets').click()
    $('presetMenu')?.querySelector('input[name=presetName]')?.focus()
  },'bookmark')
  $('presets').after(save)
  const compare=button('compareEntry','Compare & Record',()=>{
    show('tools')
    $('output').open=true
  },'expand','Compare')
  $('wardrobe').before(compare)

  const quick=el('section','quick')
  quick.id='quick'
  quick.dataset.studio=''
  settings.prepend(quick)
  const pages={quick:'quick',sizeControl:'body',feel:'physics',milkScene:'physics',nodePanel:'physics',graphics:'scene',figureTools:'tools',output:'tools',poseStudio:'tools'}
  for(const node of settings.children)node.dataset.page=pages[node.id]||sections[node.dataset.section]||'tools'
  const sizing=settings.querySelector('.sizing')
  sizing.dataset.page='body'
  const size=$('sizeControl')
  size.after(sizing)
  const geometry=group('Geometry')
  sizing.after(geometry)
  const geometryGrid=el('div','geometryGrid')
  geometryGrid.append(...geometry.querySelectorAll(':scope > .setting'))
  geometry.append(geometryGrid)
  // Let the garment's main effects sit next to the style and color selectors.
  $('palette').after(...['support','compression'].map(key=>$(key).closest('.setting')))
  const byBody=el('div','benchAngles')
  byBody.dataset.page='body'
  geometry.after(byBody)
  byBody.append(el('h3','','Joint Angles'))
  const angleRows=angles.map(id=>shortcut(id,icon))
  byBody.append(...angleRows.map(item=>item.row))
  if($('samControls')){
    const sam=el('section','samShape')
    sam.dataset.page='body'
    size.after(sam)
    sam.append($('samControls'),$('samImprintRow'))
  }
  if($('skinStudy')){
    const skin=$('skinStudy')
    skin.dataset.page='scene'
    $('graphics').before(skin)
  }
  const modeGroup=group('Motion')
  const back=button('backToQuick','Quick Motion',()=>show('quick'),'prev')
  back.dataset.page='motion'
  modeGroup.before(back)
  // The existing schema decides which sections are present and what each
  // model accepts. Keep native inputs and all delegated listeners in settings.
  const modeNames={rest:['Rest','body'],walk:['Walk','walk'],run:['Run','activity'],takeoff:['Jump','jump'],groove:['Groove','paths'],gyro:['Gyro','gyro']}
  const actionBar=el('div','motionList')
  for(const [id,[name,symbol]] of Object.entries(modeNames)){
    const b=button('move-'+id,name,id==='gyro'?()=>{
      if(locked())return
      panels.gyro.enable()
      if(p.mode!=='gyro')setControl($('mode'),'gyro')
    }:()=>setControl($('mode'),id),symbol)
    b.dataset.motion=id
    actionBar.append(b)
  }
  const quickGyro=el('div','quickGyro')
  quickGyro.id='quickGyro'
  quickGyro.hidden=true
  const quickGyroStatus=el('p','gyroStatus')
  const quickGyroRow=el('div','row')
  const quickGyroToggle=button('quickEnableGyro','Enable Sensors',()=>{if(!locked())panels.gyro.toggle()},null,'Enable Sensors')
  quickGyroToggle.className='box gyroPrimary'
  const quickGyroCenter=button('quickRecenter','Recenter',()=>{panels.gyro.recenter();notice('Gyroscope recentered')},null,'Recenter')
  quickGyroCenter.className='box'
  quickGyroRow.append(quickGyroToggle,quickGyroCenter)
  quickGyro.append(quickGyroStatus,quickGyroRow)
  panels.gyro.subscribe(state=>{
    quickGyroStatus.textContent=state.message
    quickGyroToggle.disabled=state.pending
    quickGyroToggle.textContent=state.listening?'Disable Sensors':state.pending?'Requesting…':'Enable Sensors'
    quickGyroCenter.disabled=!state.canRecenter
  })
  const more=button('allMotion','More motions',()=>show('motion'),null,'More ›')
  const wardrobe=button('chooseWardrobe','Choose outfit',()=>show('clothes'))
  const adjust=button('morePhysics','Physics tuning',()=>show('physics'),null,'')
  const quickGroups=common.map(([name,keys],i)=>{
    const container=el('section','quickSection'),head=el('div','quickHeading')
    head.append(el('h3','',name),[more,wardrobe,adjust][i])
    container.append(head)
    if(!i)container.append(actionBar,quickGyro)
    const entries=keys.filter(id=>$(id)).map(id=>[id,shortcut(id,icon)])
    container.append(...entries.map(([,item])=>item.row))
    quick.append(container)
    return {container,entries}
  })
  const engineHints=[]
  function hint(before,page,label){
    const row=el('div','engineHint')
    row.dataset.page=page
    row.append(el('span','',label),button('useLab-'+page,'Switch to Volume',()=>setControl($('engine'),'lab'),null,'Use Volume'))
    before.before(row)
    engineHints.push(row)
  }
  hint(sizing,'body','Adjust sag, fullness & geometry')
  hint(group('Clothing'),'clothes','Adjust support & compression')
  const physicsHeading=el('h3','fieldTitle','Chest Shape')
  physicsHeading.dataset.page='body'
  size.before(physicsHeading)
  const tree=globalThis.jiggleMaps?componentTree(p,panels,{show,icon,notice,locked,slider:id=>shortcut(id,icon,'component')}):null
  if(tree)settings.prepend(tree.root)
  const home=()=>tree&&usesVam(p)?'components':'quick'
  const original=()=>usesVam(p)&&p.engine==='physx'
  function available(id){
    const source=$(id)
    if(!source||source.disabled)return false
    if(source.closest('#BreastControl'))return usesVam(p)&&!p.TittyMagic?.enabled
    if(source.closest('[hidden]'))return false
    if(id==='peerSupport')return body.classList.contains('supportPair')
    if(['speed','amplitude','freq','sway'].includes(id)&&p.mode==='rest')return false
    if(id==='sway'&&['bend','squat'].includes(p.mode))return false
    return true
  }
  function updateQuick(){
    const activeMode=$('mode').selectedOptions[0]
    more.textContent=modeNames[p.mode]?'More ›':(activeMode?.text||'More')+' ›'
    for(const b of actionBar.children){
      const option=$('mode').querySelector('option[value="'+b.dataset.motion+'"]')
      b.hidden=!option||option.disabled||option.parentElement.disabled||option.hidden
      b.setAttribute('aria-pressed',String(b.dataset.motion===p.mode))
    }
    const bottom=p.region==='butt'
    wardrobe.textContent=$(bottom?'bottom':'garment').selectedOptions[0]?.text+' ›'
    wardrobe.hidden=$(bottom?'bottom':'garment').closest('.paramChoice').hidden
    adjust.textContent=usesVam(p)?(p.TittyMagic?.enabled?'TittyMagic':p.engine==='physx'?'PhysX':'Volume')+' ›':'Tune ›'
    for(const [i,{container,entries}] of quickGroups.entries()){
      let any=false
      for(const [key,item] of entries){
        const forced=(body.classList.contains('supportPair')&&['support','peerSupport'].includes(key))||
          (p.mode==='gyro'&&['tiltGain','shakeGain'].includes(key))
        item.row.hidden=(!pins.has(key)&&!forced)||!available(key)
        if(!item.row.hidden){item.update();any=true}
      }
      if(!i)quickGyro.hidden=p.mode!=='gyro'
      container.hidden=!any&&(i===2||i===1&&wardrobe.hidden)
    }
    const anglesActive=usesVam(p)&&!p.TittyMagic?.enabled
    byBody.hidden=!anglesActive
    if(anglesActive)angleRows.forEach(item=>item.update())
  }
  function update(){
    const px=original()
    for(const row of engineHints)row.hidden=!px||row.dataset.page==='clothes'&&!p.cloth
    for(const key of [...shapeKeys,'support','compression']){
      $(key).disabled=px
      $(key).closest('.setting').classList.toggle('needsLab',px)
    }
    for(const row of settings.querySelectorAll('.samShape'))row.hidden=p.figure!=='sam'||$('milkScene').hidden
    physicsHeading.hidden=size.hidden
    if(tree){
      $('page-components').hidden=!usesVam(p)
      if(current==='components'&&!usesVam(p))show('quick')
      if(usesVam(p))tree.sync()
    }
    updateQuick()
    track()
  }
  function show(page,focus){
    current=page
    if(compact.matches){
      panels.panel('settings')
      const dock=page==='clothes'?'clothes':page==='tools'?'contact':'settings'
      for(const b of document.querySelectorAll('#dock button'))b.classList.toggle('selected',b.dataset.panel===dock)
    }
    aside.hidden=false
    $('showPanel').hidden=true
    for(const item of settings.children){
      const shown=page==='all'?item!==quick&&item!==back&&item!==byBody&&item!==tree?.root:item.dataset.page===page
      item.classList.toggle('excluded',!shown)
      if(shown&&item.tagName==='DETAILS'&&page!=='all'&&['Geometry','Character','Butt geometry','Clothing','Lower clothing','Motion','Studio lighting','Environment'].includes(item.dataset.section))item.open=true
    }
    for(const key of tabs)$('page-'+key).setAttribute('aria-pressed',String(key===page||page==='motion'&&key==='quick'))
    if(compact.matches)$('page-'+(page==='motion'?'quick':page))?.scrollIntoView({inline:'nearest',block:'nearest'})
    all.setAttribute('aria-pressed',String(page==='all'))
    prefs.hidden=page!=='quick'
    resetPage.hidden=['all','tools','components'].includes(page)
    if(tree)tree.fold.hidden=page!=='components'
    settings.dataset.current=page
    settings.scrollTop=0
    syncMobileChrome()
    updateQuick()
    if(focus)reveal(focus)
  }
  $('wardrobe').onclick=()=>show('clothes')
  for(const b of document.querySelectorAll('#dock button')){
    const target={settings:'quick',clothes:'clothes',contact:'tools'}[b.dataset.panel]
    if(target)b.onclick=()=>{
      const page=target==='quick'?home():target
      if(!aside.hidden&&current===page){panels.panel('');syncMobileChrome();return}
      show(page)
      if(b.dataset.panel==='contact')reveal($('pressure'))
    }
  }
  const resize=()=>{if(!compact.matches||innerHeight>580)show(current);syncMobileChrome()}
  compact.addEventListener('change',resize)
  document.addEventListener('jiggle-support-demo',()=>{
    if($('compareView'))$('closeB').click()
    if($('peerSupport'))setControl($('peerSupport'),160)
    $('rate').value='1'
    $('rate').oninput()
    $('focus').click()
    play()
    $('supportCompare')?.click()
    show('quick')
  })
  const observer=new MutationObserver(()=>updateQuick())
  observer.observe(body,{attributes:true,attributeFilter:['class']})
  $('peerSupport')?.addEventListener('input',updateQuick)
  const past=[],future=[]
  let last=structuredClone(p),restoring=false,dragging=false,recorded=false
  function historyState(){
    undo.disabled=!past.length
    redo.disabled=!future.length
  }
  function track(){
    const next=structuredClone(p)
    if(!restoring&&!locked()&&JSON.stringify(next)!==JSON.stringify(last)){
      if(!dragging||!recorded)past.push(last)
      if(past.length>50)past.shift()
      recorded=true
      future.length=0
    }
    last=next
    historyState()
  }
  document.addEventListener('pointerdown',e=>{
    dragging=e.target.matches('input[type=range],input[type=color]')
    recorded=false
  },true)
  for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>{dragging=false})
  function restore(from,to){
    if(locked()||!from.length)return
    to.push(structuredClone(p))
    restoring=true
    try{panels.apply(from.pop())}finally{restoring=false;historyState()}
  }
  function resetVisible(){
    if(locked())return
    const inputs=[...settings.querySelectorAll(':scope > :not(.excluded) [data-reset-for],:scope > :not(.excluded) .shortcut')]
    const controls=new Set(inputs.filter(n=>!n.closest('[hidden]')).map(n=>n.dataset.source?document.querySelector('[data-reset-for="'+n.dataset.source+'"]'):n))
    dragging=true;recorded=false
    try{
      for(const control of controls)if(control&&!control.disabled&&!control.closest('[hidden]')&&!$(control.dataset.resetFor)?.disabled){
        const source=$(control.dataset.resetFor)
        if(source?.type==='range'&&source.id!=='peerSupport')control.click()
      }
    }finally{dragging=false}
    notice('Reset sliders on this tab')
  }

  function popup(title){
    const d=$('modal')
    d.querySelector('h2').textContent=title
    const article=d.querySelector('article')
    article.replaceChildren()
    return {article,open:()=>d.showModal(),close:()=>d.close()}
  }
  function choosePins(){
    const {article,open,close}=popup('Customize Quick Controls')
    const options=el('div','pinOptions')
    for(const [label,keys] of common){
      options.append(el('h3','',label))
      for(const key of keys){
        if(!$(key)||['peerSupport','tiltGain','shakeGain'].includes(key))continue
        const input=el('input')
        input.type='checkbox'
        input.value=key
        input.checked=pins.has(key)
        const row=el('label')
        row.append(input,nameOf($(key)))
        options.append(row)
      }
    }
    const actions=el('div','pinActions')
    actions.append(button('resetPins','Defaults',()=>{
      for(const input of options.querySelectorAll('input'))input.checked=defaultPins.includes(input.value)
    }),button('applyPins','Done',()=>{
      pins=new Set([...options.querySelectorAll('input:checked')].map(n=>n.value))
      try{localStorage.setItem(favoritesKey,JSON.stringify([...pins]))}catch{notice('Favorites apply to this session only')}
      close()
      show('quick')
    }))
    article.append(options,actions)
    open()
  }
  function reveal(node){
    if(node.closest('#BreastControl,#BreastPhysicsMesh')){
      const i=Number(!!node.closest('#BreastPhysicsMesh'))
      settings.querySelectorAll('#vamPhysics .physicsTabs button')[i]?.click()
    }
    for(let n=node;n&&n!==settings;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true
    const target=node.closest('.needsLab')?settings.querySelector('.engineHint:not(.excluded) button'):node
    requestAnimationFrame(()=>{
      target?.scrollIntoView({block:'center'})
      target?.focus({preventScroll:true})
    })
  }
  function search(){
    const {article,open,close}=popup('Search Parameters')
    const input=el('input','paramSearch'),results=el('div','paramResults')
    input.type='search'
    input.placeholder='Search parameters or outfits'
    input.setAttribute('aria-label','Search parameters or outfits')
    function render(){
      results.replaceChildren()
      const word=input.value.trim().toLowerCase()
      for(const source of settings.querySelectorAll('input[id],select[id]')){
        if(!source.closest('[data-page]')||source.closest('#quick,.benchAngles,#componentTree')||source.type==='file')continue
        if(source.closest('[hidden]')&&(!source.closest('#BreastControl,#BreastPhysicsMesh')||p.TittyMagic?.enabled||!usesVam(p)))continue
        const page=source.closest('[data-page]').dataset.page
        const group=source.closest('details[data-section]')?.dataset.section
        const title=nameOf(source)
        const terms=[title,source.id,source.getAttribute('aria-label'),sectionNames[group],labels[page]]
        if(word&&source.options)terms.push(...[...source.options].filter(o=>!o.hidden).map(o=>o.text))
        if(!terms.join(' ').toLowerCase().includes(word))continue
        const row=el('button','',title)
        row.append(el('small','',labels[page]))
        row.onclick=()=>{close();show(page,source)}
        results.append(row)
      }
      if(!results.children.length)results.append(el('p','','No matching parameters for this figure and mode'))
    }
    input.oninput=render
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)results.querySelector('button')?.click()}
    article.append(input,results)
    render();open();input.focus()
  }
  window.addEventListener('keydown',e=>{
    if($('modal').open||e.isComposing||e.target.matches('select,textarea,input:not([type=range])'))return
    if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){
      e.preventDefault()
      if(e.shiftKey)redo.click();else undo.click()
    }else if(e.key==='/'){e.preventDefault();search()}
  })
  panels.onSync(update)
  if(tree)foot.append(tree.fold)
  update()
  show(home())
  if(compact.matches)panels.panel('')
  syncMobileChrome()
  new MutationObserver(syncMobileChrome).observe(aside,{attributes:true,attributeFilter:['hidden']})
}

