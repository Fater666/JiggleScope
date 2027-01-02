import {presetMenu} from './presetMenu.js'
import {isCharacter,isStock,isTorsoOnly,torsoFigures,characterNames,adjacentFigure,referenceFigure} from './figureLibrary.js'
import {softnessStep,softnessMax,setSoftness,readSoftness} from './softness.js'
import {parameterDefault,setControl,editNumber,rangePosition} from './parameterDefaults.js'
import {experimentRanges,rangeStudy,supineStudy,magicStudy} from './settings.js'
import {sectionNames,parameterTips,helpText,nativeHelp} from './labels.js'
import {menus as appearanceMenus,sceneLightDefaults} from './appearance.js'
import {figures,aofieStart,studyStart,galleryStart,jumpStudy,gravityStudy,softStudy,nodeModes,usesVam,jointModes,jointRanges,clothSolvers} from './settings.js'
import {ChevronLeft,ChevronRight,Spline,MoveHorizontal,Pin,createElement,Bookmark,ChevronDown,CircleHelp,Box,Orbit,Move,Hand,HandGrab,Pointer,Scan,RotateCcw,Pause,Play,StepForward,Repeat2,PanelRight,SlidersHorizontal,Activity,Layers,Shirt,Dna,Earth,Cpu,ChartSpline,Maximize2,Minus,X,Trash2,Volleyball,Waypoints,Flame,Move3d,PersonStanding,Footprints,Plus,Square,Vibrate} from 'lucide'
import {finishes,ranges,modes,torsoModes,isTorsoMode,localStart,sections,initial,presets,presetLabels} from './settings.js'
import {torsoClips} from './torsoClips.js'
import {shape,tissueMass} from './physics.js'
import {morphControl} from './nativeTorso.js'
import {outfits,wear} from './wardrobe.js'
import {stockingStyles,stockingPresets} from './stocking.js'
import {decals} from './patterns.js'
import {hasPasties,isKorisaki,korisakiStyles,pastiePreset} from './pastieStyles.js'
import {bindPhone} from './gyro.js'
import {configurationLink,readConfiguration} from './share.js'
import {milkEdition} from './milk.js'
import {milkStudy,liftStudy} from './settings.js'
import {skinPanel,physxStart} from './hsPanel.js'
import {milkPanel} from './milkPanel.js'
import {vamPanel} from './vamPanel.js'
import {Search,ArrowBigUp,Undo2,Redo2} from 'lucide'
const icons={prev:ChevronLeft,next:ChevronRight,paths:Spline,slide:MoveHorizontal,pin:Pin,bookmark:Bookmark,down:ChevronDown,help:CircleHelp,box:Box,orbit:Orbit,move:Move,hand:Hand,grab:HandGrab,press:Pointer,focus:Scan,reset:RotateCcw,pause:Pause,play:Play,step:StepForward,replay:Repeat2,panel:PanelRight,settings:SlidersHorizontal,activity:Activity,layers:Layers,shirt:Shirt,dna:Dna,earth:Earth,cpu:Cpu,chart:ChartSpline,expand:Maximize2,minus:Minus,close:X,trash:Trash2,sphere:Volleyball,mesh:Waypoints,heat:Flame,vectors:Move3d,body:PersonStanding,walk:Footprints,plus:Plus,stop:Square,gyro:Vibrate}
export const $=id=>document.getElementById(id)
const menus={...appearanceMenus,clothSolver:clothSolvers,stockingStyle:stockingStyles}
const clothStatus={loading:'NeDO · Loading',fallback:'NeDO · Classic fallback',interaction:'NeDO · Classic (interactive)'}
export function updateClothSolverStatus(status){
 const input=$('clothSolver')
 if(!input||input.dataset.status===status)return
 input.dataset.status=status
 input.querySelector('option[value="nedo"]').textContent=clothStatus[status]??clothSolvers.nedo
}
export function icon(el,key){
 const extra={search:Search,jump:ArrowBigUp,undo:Undo2,redo:Redo2}
 const size=['down','expand','minus','plus'].includes(key)?15:el.closest('#tools,header,.panelHead')?20:18
 const svg=createElement(icons[key]??extra[key],{width:size,height:size,'stroke-width':1.8})
 if(el.tagName==='I')el.replaceWith(svg)
 else el.replaceChildren(svg)
}
export function resetControl(input,label,reset){
 const button=document.createElement('button')
 button.type='button'
 button.className='resetOne'
 button.dataset.resetFor=input.id||input.name
 button.setAttribute('aria-label','Reset '+label)
 button.setAttribute('aria-controls',input.id)
 button.title='Reset '+label
 button.onclick=reset
 icon(button,'reset')
 return button
}
let toast
export function notice(text){
 clearTimeout(toast)
 $('tip').textContent=text;$('tip').hidden=false
 toast=setTimeout(()=>$('tip').hidden=true,3200)
}
export function ui(p,change,apply,phone,host={}){
 const settings=$('settings')
 const choices=items=>Object.entries(items).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
 $('figure').innerHTML='<optgroup label="VaM Figures">'+choices(characterNames)+'</optgroup>'+choices({lab:figures.lab})
 $('peerFigure').innerHTML=choices(characterNames)
 $('peerFigure').value=referenceFigure(p.figure)
 const peer=document.body.classList.contains('peer')
 const listeners=new Set()
 function selectFigure(key){
   const field=$('figure')
   if(field.disabled||field.value===key||!Object.hasOwn(figures,key))return
   field.value=key
   field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 $('prevFigure').onclick=()=>selectFigure(adjacentFigure(p.figure,-1))
 $('nextFigure').onclick=()=>selectFigure(adjacentFigure(p.figure,1))
 const names={shadows:'Shadows',clothSolver:'Cloth solver',lightRig:'Light rig',stockingStyle:'Weave'}
 function field(key){
   if(Object.hasOwn(menus,key))return '<label class="menuLine">'+names[key]+'<select id="'+key+'">'+choices(menus[key])+'</select></label>'
   if(key==='finish')return '<label class="select mode"><select id="finish" aria-label="Material">'+choices(finishes)+'</select><i data-i="down"></i></label>'
   if(key==='censor')return '<label class="row switch">Censor anatomy<input id="censor" type="checkbox" checked></label>'
   if(key==='stockingTear')return '<label class="row switch">Tear on hard pull<input id="stockingTear" type="checkbox" checked></label>'
   if(key==='nippleTint'||key==='areolaTint')return '<label class="row switch tintRow">'+(key==='nippleTint'?'Nipple color':'Areola color')+'<input type="color" id="'+key+'"></label>'
   if(key==='pasties')return '<div class="patchRow"><label class="select mode"><select id="pasties" aria-label="Pasties"><option value="">No pasties</option>'+choices(decals)+'</select><i data-i="down"></i></label><input type="color" id="patchTint" title="Pastie color" aria-label="Pastie color"></div>'
   if(key==='mode')return '<label class="select mode"><i data-i="walk"></i><select id="mode" aria-label="Motion"><optgroup id="torsoOptions" label="Imported Clips">'+choices(torsoModes)+'</optgroup><optgroup label="Built-in Motion">'+choices(modes)+'</optgroup></select><i data-i="down"></i></label>'
   if(key==='garment')return '<label class="select mode"><i data-i="shirt"></i><select id="garment" aria-label="Garment"><option value="">No top</option>'+Object.entries(outfits).map(([id,item])=>'<option value="'+id+'">'+item.name+'</option>').join('')+'</select><i data-i="down"></i></label>'
   if(key==='tint'){
     const colors={'Noir':'#18171e','Ivory':'#e6dbc7','Cherry':'#991e46','Lilac':'#9771ca','Ocean':'#246071','Jade':'#136860','Sienna':'#874329'}
     return '<div id="palette">'+Object.entries(colors).map(([name,hex])=>'<button title="'+name+'" data-hex="'+hex+'" style="background:'+hex+'"></button>').join('')+'<input id="tint" type="color" aria-label="Custom color" title="Custom color"></div>'
   }
   const [name,,min,max,step]=ranges[key]
   return `<div class="setting"${parameterTips[key]?` title="${parameterTips[key]}"`:''}><div><label for="${key}">${name}</label><output id="val-${key}" for="${key}"></output></div><input aria-label="${name}" id="${key}" type="range" min="${min}" max="${max}" step="${step}"></div>`
 }
 settings.insertAdjacentHTML('afterbegin','<div class="sizing">'+['sag','fullness'].map(field).join('')+'<div id="massInfo"></div></div>')
 sections.forEach(([symbol,title,keys],i)=>{
   const details=document.createElement('details')
   details.dataset.section=title
   details.open=title==='Motion'||title==='Tissue properties'
   if(symbol==='shirt')details.dataset.group='clothes'
   if(symbol==='hand')details.dataset.group='contact'
   const head='<summary><i data-i="'+symbol+'"></i>'+sectionNames[title]+'<i data-i="down"></i></summary>'
   const visible=4
   details.innerHTML=head+(i===0?keys.slice(0,visible).map(field).join('')+'<details class="more"><summary>Advanced<i data-i="down"></i></summary>'+keys.slice(visible).map(field).join('')+'</details>':keys.map(field).join(''))
   settings.append(details)
   details.ontoggle=()=>{if(i>0&&details.open&&details.matches(':focus-within'))details.scrollIntoView({block:'nearest',behavior:'smooth'})}
 })
 const modeRow=$('mode').closest('label')
 const motion=modeRow.closest('details')
 settings.prepend(motion)
 const quick=document.createElement('div')
 quick.className='setting'
 quick.id='feel'
 quick.innerHTML=`<div><label for="softness">Softness</label><output id="softnessValue" for="softness"></output><button type="button" id="resetFeel" title="Reset softness to 50%" aria-label="Reset softness" data-i="reset"></button></div>
   <input id="softness" aria-label="Softness" type="range" min="0" max="${softnessMax}" step="${softnessStep}" value="50" title="Slider 0–1000%; click value to enter up to 10000%. Links elasticity, ligaments, damping, and support.">`
 const binding=document.createElement('section')
 binding.id='nodePanel'
 binding.innerHTML=`<div class="row"><label class="select mode"><select id="binding" aria-label="Physics binding">${choices(nodeModes)}</select><i data-i="down"></i></label>
   <button id="toggleNodes" class="box" aria-pressed="false" title="Show or hide physics nodes">Show Nodes</button></div>
   <div id="nodeDetails" hidden>
     <div id="nodeKey"><span>Main 96</span><span>Outer 100</span><span>Areola 24</span><span>Tip 2</span></div>
     <div id="nodeLayers">
     <button id="node-mesh" aria-pressed="false" title="Display original mesh wireframe">Raw Mesh</button>
     <button id="node-original" aria-pressed="false" title="Inspect current morph and pose without soft-body or display smoothing">Base Morph</button>
     <button id="node-anchors" aria-pressed="false" title="Show anchors and target links">Anchors</button>
     <button id="node-influences" aria-pressed="false" title="144 explicit influence vertices">Influences</button>
     <button id="node-links" aria-pressed="true" title="24 explicit links">Links</button>
     <button id="node-xray" aria-pressed="false" title="See occluded nodes through the model">X-Ray</button>
     </div>
   </div>
   <div id="jointPanel" hidden>
     <div class="row">
       <label class="select mode"><select id="jointMode" aria-label="Joint mode">${choices(jointModes)}</select><i data-i="down"></i></label>
       <button type="button" class="box" id="jointToggle" aria-expanded="false" aria-controls="jointDetails">Tune<i data-i="down"></i></button>
       <button type="button" class="box" id="compareJoints" aria-pressed="false" ${peer?'hidden':''}>Joint Compare</button>
     </div>
     <div id="contactTest">
       <button type="button" id="onePush" class="box" aria-pressed="false" title="Push each side inward alternately and release. Click again to stop">Single Push</button>
       <button type="button" id="twoPush" class="box" aria-pressed="false" title="Push both sides inward together and release. Click again to stop">Dual Squeeze</button>
       <output id="contactState" title="Max midline crossover distance by original vertex side. Contact indicates active side-to-side collision"></output>
     </div>
     <div id="jointDetails" hidden>${Object.keys(jointRanges).map(field).join('')}${field('gravityPull')}
       <details id="experimentPanel">
         <summary>Experimental<i data-i="down"></i></summary>
         <output id="jointLimits" title="Percentage of solver steps in the last second where either joint hit travel limits or mesh guard engaged"></output>
         <div class="experimentFields">${Object.keys(experimentRanges).map(field).join('')}</div>
       </details>
       <output id="jointMass" title="Estimated automatically from shape, or overridden via Experimental settings"></output>
     </div>
   </div>`
 const size=document.createElement('div')
 size.id='sizeControl'
 size.className='setting'
 const [sizeName,,minSize,maxSize]=ranges.breastSize
 size.innerHTML=`<div><label for="breastSize">${sizeName}</label><span class="sizeEdit"><input id="sizeInput" type="number" inputmode="numeric" step="1" min="${minSize}" max="${maxSize}" aria-label="Breast size percentage">%</span>
 <button type="button" id="resetSize" data-i="reset" title="Reset size to 100%" aria-label="Reset breast size"></button></div>
 <input type="range" id="breastSize" min="${minSize}" max="${maxSize}" step="1" title="Scales relative volume from 55% to 750%" aria-label="Breast size">
 <output id="val-breastSize" for="breastSize" hidden></output>`
 settings.prepend(quick,size,binding)
 const syncMilk=milkEdition?milkPanel(p,change,sync,resetControl,notice):null
 const nativePanel=vamPanel($('jointPanel'),p,resetControl,sync,notice)
 const adjust=$('jointToggle')
 adjust.onclick=()=>{
   const expanded=$('jointDetails').hidden
   adjust.setAttribute('aria-expanded',String(expanded))
   $('jointDetails').hidden=!expanded
 }
 const amount=$('sizeInput'),slider=$('breastSize')
 function resizeTo(v){
   slider.value=String(Math.min(maxSize,Math.max(minSize,Math.round(v))))
   slider.dispatchEvent(new Event('input',{bubbles:true}))
 }
 amount.oninput=e=>e.stopPropagation()
 amount.onfocus=()=>amount.select()
 amount.onchange=()=>resizeTo(Number.isFinite(amount.valueAsNumber)?amount.valueAsNumber:p.breastSize)
 amount.onkeydown=e=>{
   if(e.key==='Escape'){amount.value=p.breastSize;amount.blur();e.stopPropagation()}
   if(e.key==='Enter'){e.preventDefault();amount.blur()}
 }
 $('resetSize').onclick=()=>resizeTo(100)
 const softness=$('softness')
 $('resetFeel').onclick=()=>{
   softness.value=50
   softness.dispatchEvent(new Event('input',{bubbles:true}))
 }
 const period=document.createElement('output')
 modeRow.insertAdjacentHTML('afterend',`<div id="gravityControls" hidden>${field('poseAngle')}${field('gravitySpread')}
   <button type="button" class="box" id="compareGravity" aria-pressed="false" ${peer?'hidden':''}>Gravity Compare</button></div>`)
 period.id='clipPeriod'
 motion.querySelector('summary i:last-child').before(period)
 modeRow.insertAdjacentHTML('afterend',`<div id="gyroPanel" hidden>
   <p role="status"></p><div class="row"><button class="box" id="enableGyro">Enable Sensors</button><button class="box" id="recenter" disabled>Recenter</button></div>
   ${field('tiltGain')}${field('shakeGain')}</div>`)
 let previousMode=p.mode==='gyro'?'rest':p.mode
 const phoneMode=bindPhone(phone,$('gyroPanel'),{
   onActivate(){
     if(host.locked?.())return
     if(p.mode!=='gyro'){
       previousMode=p.mode
       setControl($('mode'),'gyro')
     }
     host.play?.()
   },
   onConnected(){
     notice('Gyroscope active — tilt or shake your phone')
   },
   onError(text){
     notice(text)
   }
 })
 function exitGyro(){
   if(host.locked?.())return
   phoneMode.disable()
   if(p.mode==='gyro')setControl($('mode'),previousMode&&previousMode!=='gyro'?previousMode:'rest')
   notice('Gyroscope off')
 }
 function syncGyroHud(state=phoneMode.getState()){
   const gyro=p.mode==='gyro'
   const quickBtn=$('gyroQuick'),dockBtn=$('dockGyro'),fab=$('gyroFab'),hud=$('gyroHud')
   const isOn=gyro&&(state.listening||state.pending)
   for(const btn of [quickBtn,dockBtn])if(btn){
     btn.setAttribute('aria-pressed',String(isOn))
     btn.classList.toggle('selected',isOn)
     btn.dataset.status=isOn?state.status:''
   }
   if(fab)fab.hidden=gyro||peer
   if(hud){
     hud.hidden=!gyro||peer
     hud.dataset.status=state.status
     $('gyroHudText').textContent=state.active?'Gyro':
       state.pending?'Allow sensors…':
       state.listening?'Waiting…':
       state.status==='error'?'No sensor':'Gyro Shake'
     if($('gyroMeter'))$('gyroMeter').hidden=!state.active
     const boostBtn=$('gyroHudBoost')
     if(boostBtn){
       boostBtn.hidden=!state.active
       boostBtn.textContent=(p.shakeGain/100).toFixed(p.shakeGain%100?1:0)+'×'
     }
     const enableBtn=$('gyroHudEnable')
     enableBtn.hidden=state.listening||state.pending
     enableBtn.textContent=state.status==='error'?'Retry':'Enable'
     $('gyroHudCenter').hidden=!state.canRecenter
   }
 }
 phoneMode.subscribe(syncGyroHud)
 const toggleGyro=()=>{
   if(host.locked?.())return
   const state=phoneMode.getState()
   if(p.mode==='gyro'&&(state.listening||state.pending))exitGyro()
   else phoneMode.enable()
 }
 if($('gyroQuick'))$('gyroQuick').onclick=toggleGyro
 if($('dockGyro'))$('dockGyro').onclick=toggleGyro
 if($('gyroFab'))$('gyroFab').onclick=()=>{if(!host.locked?.())phoneMode.enable()}
 if($('gyroHudBoost'))$('gyroHudBoost').onclick=()=>{
   if(host.locked?.())return
   const steps=[100,150,200,50]
   const next=steps.find(v=>v>p.shakeGain)??steps[0]
   setControl($('shakeGain'),next)
   notice('Shake force '+next+'%')
 }
 if($('gyroHudEnable'))$('gyroHudEnable').onclick=()=>{if(!host.locked?.())phoneMode.enable()}
 if($('gyroHudCenter'))$('gyroHudCenter').onclick=()=>{phoneMode.recenter();notice('Gyroscope recentered')}
 if($('gyroHudClose'))$('gyroHudClose').onclick=exitGyro
 const resets=[]
 const controlDefault=key=>key==='finish'&&globalThis.jiggleMaps&&usesVam(p)?'samSkin':parameterDefault(p,key)
 function addReset(key,name){
   const input=$(key)
   const label=name||input.getAttribute('aria-label')
   const button=resetControl(input,label,()=>setControl(input,controlDefault(key)))
   resets.push({key,input,button,label})
   return button
 }
 for(const key of Object.keys(ranges)){
   if(key==='breastSize')continue
   const output=$('val-'+key)
   output.after(addReset(key))
   editNumber($(key),output)
 }
 for(const [id,key] of [['resetFeel','softness'],['resetSize','breastSize']]){
   $(id).dataset.resetFor=key
   $(id).setAttribute('aria-controls',key)
 }
 editNumber(softness,$('softnessValue'))
 const choiceLabels={...names,nippleTint:'Nipple color',areolaTint:'Areola color',censor:'Censor anatomy',stockingTear:'Tear on hard pull'}
 for(const key of ['mode','binding','jointMode','garment','finish','pasties',...Object.keys(choiceLabels)]){
   const label=$(key).closest('label')
   const wrapper=document.createElement('div')
   wrapper.className='paramChoice'
   label.before(wrapper)
   wrapper.append(label,addReset(key,choiceLabels[key]))
 }
 for(const key of ['patchTint','tint'])$(key).after(addReset(key,key==='tint'?'Garment color':'Pastie color'))
 const rate=$('rate')
 const rateReset=resetControl(rate,'Playback speed',()=>setControl(rate,parameterDefault(p,'rate')))
 rate.closest('label').after(rateReset)
 rateReset.title='Reset playback speed to 1×'
 rate.oninput=()=>{rateReset.disabled=rate.value==='1'}
 rate.oninput()
 document.querySelectorAll('[data-i]').forEach(el=>icon(el,el.dataset.i))
 for(const b of document.querySelectorAll('[data-hex]'))b.onclick=()=>{
   $('tint').value=b.dataset.hex
   $('tint').dispatchEvent(new Event('input',{bubbles:true}))
 }
 const syncSkin=globalThis.jigglePhysX?skinPanel(p,resetControl,sync):null
 const compact=matchMedia('(max-width:900px), (max-height:540px)')
 const aside=document.querySelector('aside'),chart=$('chart')
 let opened=''
 function panel(name){
   opened=name
   document.body.dataset.panel=name
   aside.hidden=name===''||name==='chart'
   chart.hidden=name!=='chart'
   document.querySelectorAll('[data-panel]').forEach(b=>{
     if(b.tagName==='BUTTON')b.classList.toggle('selected',b.dataset.panel===name)
   })
   const section=settings.querySelector('[data-group="'+name+'"]')
   if(section)section.open=true
   settings.scrollTop=0
   if(name==='chart'&&chart.classList.contains('mini'))$('hideChart').click()
 }
 function layout(){
   $('showPanel').hidden=true
   document.body.classList.toggle('compact',compact.matches)
   if(compact.matches){
     document.querySelector('main').append(chart)
     panel('')
   }else{
     $('stage').insertBefore(chart,$('player'))
     aside.hidden=chart.hidden=false
     delete document.body.dataset.panel
   }
 }
 document.querySelectorAll('#dock button[data-panel]').forEach(btn=>btn.onclick=()=>panel(btn.dataset.panel===opened?'':btn.dataset.panel))
 $('wardrobe').onclick=()=>{
   $('showPanel').click()
   const section=$('garment').closest('details')
   section.open=true
   section.scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 function sync(){
   const canWearScene=!!outfits.aofie&&usesVam(p)
   if(p.cloth&&p.garment==='aofie'&&!canWearScene)wear(p,'sport')
   syncSkin?.()
   if(syncMilk){
     syncMilk()
     const torsoOnly=isTorsoOnly(p.figure)
     $('binding').disabled=torsoOnly
     if($('compareNodes'))$('compareNodes').disabled=torsoOnly
     slider.closest('.setting').querySelector('label').textContent=torsoOnly?'Extra size':'Breast size'
   }
   $('figure').value=p.figure
   const fitted=isCharacter(p.figure)
   const stock=isStock(p.figure)
   const badge=$('figureBadge'),pair=document.body.classList.contains('jointPair')
   const solver=globalThis.jigglePhysX&&usesVam(p)?(p.engine==='physx'?'PhysX':'Volume')+' · ':''
   const labelName=solver+figures[p.figure]
   const weightPair=document.body.classList.contains('gravityPair')
   const scheme=weightPair?(peer?'Legacy gravity':p.mode==='supine'?'Supine spread':'Pose gravity'):jointModes[p.jointMode]
   badge.textContent=(peer?'B · ':'A · ')+(pair?scheme+' · ':'')+labelName
   if(pair)badge.dataset.scheme=weightPair&&peer?'classic':p.jointMode
   else delete badge.dataset.scheme
   $('figureTools').hidden=peer||!fitted
   if(!$('stage').classList.contains('comparing')&&$('peerFigure').value===p.figure)$('peerFigure').value=referenceFigure(p.figure)
   $('figure').title=stock?'VaM · MeshedVR.PresetsPack.2 · '+figures[p.figure]:figures[p.figure]
   document.body.dataset.figure=fitted?'aofie':'lab'
   binding.hidden=!fitted
   $('binding').value=p.binding
   $('jointPanel').hidden=!usesVam(p)
   const original=!!p.BreastControl&&usesVam(p)
   nativePanel(original)
   $('jointPanel').querySelector(':scope > .row').hidden=original
   $('jointMode').value=p.jointMode
   $('contactTest').hidden=p.jointMode!=='joint'
   adjust.hidden=p.jointMode!=='joint'
   $('jointDetails').hidden=original||adjust.hidden||adjust.getAttribute('aria-expanded')!=='true'
   $('node-mesh').hidden=$('node-original').hidden=!usesVam(p)
   slider.title=usesVam(p)?'100% is the character preset; 750% equals VaM Breasts Size = 1':'Scales relative volume from 55% to 750%'
   $('nodeDetails').hidden=!usesVam(p)||$('wire').classList.contains('selected')===false
   $('grid').closest('.setting,.paramChoice').hidden=usesVam(p)
   $('wire').title=usesVam(p)?'Show VaM physics nodes':'Physics mesh'
   document.body.classList.toggle('canCompareNodes',!binding.hidden)
   const matte=fitted&&(!p.cloth||stock||usesVam(p))
   $('finish').closest('.setting,.paramChoice').hidden=fitted&&!matte
   const mapped=p.finish==='samSkin'
   $('garment').querySelector('option[value=""]').textContent=mapped?'Original skin · No top':fitted?'Unclothed · Matte':'No top'
   $('wardrobe').title=mapped?'Choose outer garment':matte&&!p.cloth?'Unclothed matte view — click to choose a garment':'Outfit'
   for(const option of $('garment').options){
     const hide=option.value==='aofie'&&!canWearScene
     if(option.value==='aofie')option.textContent=outfits.aofie.name
     option.disabled=option.hidden=hide
   }
   const nativePatches=hasPasties&&usesVam(p)
   const patches=$('pasties')
   if(nativePatches!==(patches.dataset.source==='korisaki')){
     patches.dataset.source=nativePatches?'korisaki':'lab'
     patches.innerHTML='<option value="">No pasties</option>'+(nativePatches?
       '<optgroup label="Korisaki · Pasties">'+choices(korisakiStyles)+'</optgroup>':choices(decals))
   }
   if(p.pasties&&isKorisaki(p.pasties)!==nativePatches){p.pasties='';p.peeled=0}
   const hidePatches=matte&&!nativePatches
   patches.closest('.patchRow').hidden=hidePatches
   $('patchSize').labels[0].textContent=nativePatches?'Pastie base size':'Pastie size'
   for(const b of document.querySelectorAll('[data-tool]')){
     b.disabled=matte&&!p.cloth&&['fabric','slide','remove'].includes(b.dataset.tool)&&
       !(nativePatches&&p.pasties&&b.dataset.tool==='remove')
     if(b.disabled&&b.classList.contains('selected'))document.querySelector('[data-tool="orbit"]').click()
   }
   $('censor').closest('.setting,.paramChoice').hidden=fitted
   $('azimuth').labels[0].textContent=p.lightRig==='aofie'?'Rig azimuth':'Light direction'
   $('shadows').closest('.paramChoice').hidden=p.lightRig!=='aofie'
   $('finish').value=p.finish
   for(const key of Object.keys(menus))$(key).value=p[key]
   $('feel').hidden=original
   $('mass').closest('details').hidden=original
   $('gland').closest('details').hidden=original
   for(const [key,[,,min,max,step,unit]] of Object.entries(ranges)){
     const input=$(key),value=p[key]
     rangePosition(input,value,max)
     $('val-'+key).textContent=value.toFixed(step===1||step>1?0:step<.1?2:1)+(['×','°','%','D',''].includes(unit)?'':' ')+unit
     if(key==='gland')$('val-'+key).textContent+=' · Fat '+(100-value)+'%'
     if(key==='jointMassOverride'&&!value)$('val-'+key).textContent='Auto'
   }
   amount.value=p.breastSize
   slider.setAttribute('aria-valuetext',p.breastSize+'%')
   $('resetSize').disabled=p.breastSize===100
   const feel=readSoftness(p)
   rangePosition(softness,feel.value,softnessMax)
   const label=feel.custom?(p.softnessExtra?'Custom · '+feel.value+'%':'Custom'):feel.value+'%'
   $('softnessValue').textContent=label
   softness.setAttribute('aria-valuetext',label)
   $('resetFeel').disabled=!feel.custom&&feel.value===50
   const grams=side=>Math.round(1000*tissueMass(p,shape(p,side)))
   if(usesVam(p)){
     const {name,value}=morphControl(p.figure,p.breastSize)
     $('massInfo').textContent='VaM · '+name+'  '+value.toFixed(3)
   }else $('massInfo').textContent='Mass  L '+grams(1)+' g · R '+grams(-1)+' g'
   $('garment').value=p.cloth?p.garment:''
   $('tint').value=p.tint
   $('palette').hidden=!p.cloth
   $('pasties').value=p.pasties
   refit.hidden=!p.cloth&&!p.pasties
   $('censor').checked=p.censor
   for(const key of ['nippleTint','areolaTint'])$(key).value=p[key]
   for(const key of ['nippleDiameter','nippleHeight','areolaDiameter','nippleTint','areolaTint'])$(key).closest('.setting,.paramChoice').hidden=fitted||p.censor
   $('patchTint').value=p.patchTint
   $('patchSize').closest('.setting,.paramChoice').hidden=hidePatches||!p.pasties
   $('wardrobe').classList.toggle('selected',!!(p.cloth||p.pasties))
   $('clothSolver').closest('.paramChoice').hidden=!p.cloth
   const sheer=p.cloth&&p.garment==='stocking'
   $('stockingStyle').closest('.paramChoice').hidden=!sheer
   $('stockingDenier').closest('.setting').hidden=!sheer
   $('stockingElastic').closest('.setting').hidden=!sheer
   $('stockingTear').closest('.paramChoice').hidden=!sheer
   $('stockingTear').checked=p.stockingTear!==false
   const tears=host.tearCount?.()??0
   stockingActions.hidden=!sheer
   undoTear.disabled=!host.hasUndoTear?.()
   repair.disabled=!tears
   repair.textContent=tears?'Repair ('+tears+')':'Repair (Intact)'
   for(const b of document.querySelectorAll('[data-hex]'))b.classList.toggle('picked',b.dataset.hex===p.tint)
   for(const k of ['support','compression','taut','folds','slipRate','pull'])$(k).closest('.setting,.paramChoice').hidden=!p.cloth
   const clip=torsoClips[p.mode]
   const testing=p.mode==='gravityPose'
   const canSpread=!original&&usesVam(p)&&p.jointMode==='joint'
   $('gravityControls').hidden=!testing&&!(p.mode==='supine'&&canSpread)
   $('poseAngle').closest('.setting').hidden=!testing
   $('gravitySpread').closest('.setting').hidden=!canSpread||(testing&&p.poseAngle>=0)
   $('compareGravity').hidden=original||peer||!usesVam(p)||p.jointMode!=='joint'||(!!$('compareView')&&!weightPair)
   document.body.classList.toggle('torsoClip',!!clip)
   $('mode').value=p.mode
   period.hidden=!clip
   period.textContent=clip?(clip.duration/p.speed).toFixed(2)+' s':''
   if(p.mode==='frontPress')period.textContent+=' · '+(clip.depth*p.amplitude/100).toFixed(2)+' cm'
   if(p.mode==='milk')period.textContent+=' · '+(Math.hypot(clip.stroke,clip.height)*p.amplitude/100).toFixed(2)+' cm'
   if(p.mode==='supine')period.textContent+=' · '+(clip.halfStroke*2*p.amplitude/100).toFixed(1)+' cm'
   period.title=p.mode==='milk'?'Single-person stroke test using the source scene two-segment timing and endpoint span':p.mode==='supine'?'Cycle duration and head-to-foot stroke distance':''
   $('heelHeight').closest('.setting,.paramChoice').hidden=p.mode!=='heels'
   const belt=p.mode==='treadmill'
   $('beltSpeed').closest('.setting,.paramChoice').hidden=!belt
   $('freq').closest('.setting,.paramChoice').hidden=belt
   if(belt)$('freq').closest('.more').open=true
   const gyro=p.mode==='gyro'
   if(!gyro)previousMode=p.mode
   phoneMode(gyro)
   syncGyroHud()
   for(const key of ['speed','amplitude'])$(key).closest('.setting,.paramChoice').hidden=gyro||belt||testing
   $('freq').closest('.more').hidden=gyro||!!clip||testing
   for(const {key,input,button,label} of resets){
     const value=controlDefault(key)
     button.disabled=input.disabled||(input.type==='checkbox'?input.checked===value:input.value===String(value))
     const choice=input.options&&Array.from(input.options).find(o=>o.value===value)
     const text=key==='clothSolver'?clothSolvers[value]:choice?.textContent??(input.type==='checkbox'?(value?'On':'Off'):value+(ranges[key]?.[5]??''))
     button.title='Reset '+label+' to '+(key==='jointMassOverride'?'Auto':text)
   }
   for(const refresh of listeners)refresh()
 }
 const stockingActions=document.createElement('div')
 stockingActions.id='stockingActions'
 stockingActions.hidden=true
 const undoTear=document.createElement('button')
 undoTear.id='undoTear';undoTear.className='box';undoTear.type='button'
 undoTear.textContent='Undo Tear'
 const repair=document.createElement('button')
 repair.id='repairStocking';repair.className='box';repair.type='button'
 repair.textContent='Repair (Intact)'
 stockingActions.append(undoTear,repair)
 $('stockingTear').closest('.paramChoice').after(stockingActions)
 undoTear.onclick=()=>{if(host.undoTear?.()){sync();notice('Last tear undone')}}
 repair.onclick=()=>{host.repair?.();sync();notice('Stocking repaired')}
 document.addEventListener('jiggle-stocking-tear',sync)
 const refit=document.createElement('button')
 refit.id='refit';refit.className='box'
 refit.textContent='Refit Garment & Pasties'
 $('pasties').closest('.patchRow').after(refit)
 refit.onclick=()=>{change('refit');sync();notice('Garment & pasties refitted')}
 sync()
 $('figure').oninput=settings.oninput=e=>{
   const key=e.target.id
   if(key==='peerFigure'||e.target.closest('[data-studio]'))return
   if(key==='softness'){
     setSoftness(p,+softness.value)
     sync()
     return
   }
   if(key==='garment'){
     const value=e.target.value
     if(change(key,value)){
       wear(p,value)
       if(!p.cloth&&isCharacter(p.figure)&&!isKorisaki(p.pasties)){p.pasties='';p.peeled=0}
     }
     sync()
     return
   }
   const val=e.target.type==='range'?+e.target.value:e.target.type==='checkbox'?e.target.checked:e.target.value
   if(!change(key,val)){sync();return}
   p[key]=val
   if(key==='stockingStyle'&&stockingPresets[val])p.tint=stockingPresets[val].color
   if(key==='pasties'&&isKorisaki(val))p.patchTint=pastiePreset(val).slots[0].color
   if(key==='lightRig'){
     for(const k of Object.keys(sceneLightDefaults))p[k]=parameterDefault(p,k)
   }
   if(key==='figure'&&isCharacter(val))p.censor=true
   if(key==='mode'&&isTorsoMode(val)){
     // A clip can refit the sports top. Keep the chosen feel across clips.
     if(!usesVam(p)&&p.cloth&&p.garment!=='sport'){
       const feel=readSoftness(p)
       wear(p,'sport')
       if(!feel.custom)setSoftness(p,feel.value)
     }
     p.fit=0
     p.censor=true
   }else if(key==='mode'&&val!=='gyro')p.freq=({heels:1.7,walk:1.7,run:2.6,bend:.55,jump:1.25,rest:1.7,squat:.45,lunge:.65,circle:.55,hips:.85,stairs:1.35,dance:1.7})[val]??1
   sync()
 }
 $('defaults').onclick=()=>{
   apply(globalThis.jigglePhysX?physxStart():milkEdition?milkStudy:{...studyStart,figure:isCharacter(p.figure)?p.figure:galleryStart.figure})
   sync();notice(milkEdition?'Restored '+figures[p.figure]+' defaults':'Restored figure defaults')
 }
 $('hidePanel').onclick=()=>{if(compact.matches)panel('');else{aside.hidden=true;$('showPanel').hidden=false}}
 $('showPanel').onclick=()=>{document.querySelector('aside').hidden=false;$('showPanel').hidden=true}
 $('hideChart').onclick=()=>{
   if(compact.matches&&!chart.classList.contains('mini')){panel('');return}
   $('chart').classList.remove('large')
   const mini=$('chart').classList.toggle('mini')
   icon($('hideChart'),mini?'plus':'minus');$('hideChart').title=mini?'Expand chart':'Collapse chart'
 }
 $('expand').onclick=()=>{
   $('chart').classList.remove('mini');icon($('hideChart'),'minus');$('chart').classList.toggle('large')
 }
 layout()
 compact.addEventListener('change',layout)
 const modal=$('modal'),article=modal.querySelector('article')
 $('close').onclick=()=>modal.close()
 function open(title){
   modal.querySelector('h2').textContent=title
   if(!modal.open)modal.showModal()
 }
 $('help').onclick=()=>{
   const blocks=[p.BreastControl&&usesVam(p)?nativeHelp:helpText]
   blocks.push('<p><strong>Phone Gyroscope</strong> — Tap <strong>Gyro</strong> in the top bar (or select <strong>Gyroscope</strong> under Motion) on a phone over HTTPS to tilt and shake the model in real time. Use <strong>Recenter</strong> anytime to match your holding posture, or set <strong>Tilt sensitivity</strong> to 0% for pure shake bounce.</p>')
   if(p.TittyMagic?.enabled&&usesVam(p))blocks.unshift('<p><strong>TittyMagic</strong> — Joint softness controls overall swing, soft softness governs local surface deformation, and quickness offset tunes rebound cadence; recalibrates automatically when shape or softness changes.</p>')
   if(globalThis.jigglePhysX)blocks.push('<p><strong>Dual Physics &amp; Neural Cloth</strong> — Switch live between Volume-Preserving and browser PhysX 5.12 or open synchronized A/B comparison; WebGPU devices also support NeDO neural cloth simulation.</p>')
   if(globalThis.jiggleMaps)blocks.push('<p><strong>Community CC Skin &amp; Assets</strong> — Includes PetaZwega Sam skin &amp; decals (CC BY), 12 SCAMP breast vein patterns (CC BY), 17 Korisaki pasties (CC BY), and SupaRioAmateur Geoshell oil sheen (CC BY-NC-SA), configurable under Parts → Skin / Clothing.</p>')
   blocks.push(`<div class="helpLinks">
     <a href="https://x.com/ChengBroth67598" target="_blank" rel="noopener noreferrer">X · @ChengBroth67598</a>
     <a href="https://github.com/Fater666/JiggleScope" target="_blank" rel="noopener noreferrer">GitHub · JiggleScope</a>
   </div>
   <p style="font-size:11px;color:var(--muted);margin-top:8px">JiggleScope is adapted from dubiousvibecoder/JiggleLab. Source code is MIT-licensed; derived models and community assets use CC BY-NC-SA 4.0 (see LICENSE-ASSETS.md and THIRD_PARTY_NOTICES.md). All simulation runs locally in your browser.</p>`)
   article.innerHTML=blocks.join('')
   open('Help · JiggleScope')
 }
 let saved=[]
 const presetKey=milkEdition?'jigglelab.milk.presets':'jigglelab.presets'
 function refreshPresets(){
   try{
     const current=localStorage.getItem(presetKey)
     const data=JSON.parse(current??(milkEdition?'[]':localStorage.getItem('forma.presets'))??'[]')
     if(Array.isArray(data))saved=data
     if(current===null&&saved.length)localStorage.setItem(presetKey,JSON.stringify(saved))
   }catch{}
 }
 function store(){
   try{localStorage.setItem(presetKey,JSON.stringify(saved));return true}
   catch{notice('Local storage unavailable');return false}
 }
 window.addEventListener('hashchange',()=>{
   const config=readConfiguration(location.hash)
   if(config===undefined)return
   if(!config){notice('Invalid settings link');return}
   phoneMode(false)
   apply(config)
   sync()
   modal.close()
   notice('Loaded shared settings')
 })
 $('presets').onclick=function show(){
   refreshPresets()
   const menu=presetMenu(article,icon)
   const copy=$('copyLink'),link=$('shareUrl'),status=$('shareStatus')
   copy.onclick=async()=>{
     const base=location.protocol==='about:'?parent.location.href:location.href
     link.value=configurationLink(p,base)
     try{
       await navigator.clipboard.writeText(link.value)
       status.textContent=base.startsWith('file:')?'Local link copied':'Share link copied'
     }catch{
       link.hidden=false
       link.focus()
       link.select()
       status.textContent='Select and copy the link above.'
     }
   }
   function add(name,values,category,afterLoad,remove){
     menu.add(name,category,()=>{
       apply({...initial,...(milkEdition?{hz:60}:{}),...values,censor:p.censor})
       sync();modal.close();notice(name)
       afterLoad?.()
     },remove)
   }
   if(milkEdition&&!peer){
     add('Takeoff · Support Compare',{...milkStudy,mode:'takeoff',engine:'lab',cloth:true,garment:'sport',support:80,compression:48,clothSolver:'classic',finish:'ice',tint:'#686bd4'},
       'Labs',()=>document.dispatchEvent(new CustomEvent('jiggle-support-demo')))
   }
   if(outfits.aofie){
     const scene={...aofieStart,mode:'rest',hz:60,lightRig:'aofie',...sceneLightDefaults}
     wear(scene,'aofie')
     add('Aofie V2 · Loose Crop Top',{...scene,mode:'takeoff'},'Outfits')
   }
   add('Aofie V2 · Sports Bra',aofieStart,'Outfits')
   add('Aofie V2 · Matte',studyStart,'Figures')
   if(milkEdition){
     for(const key of ['luna','redux','sam'])add(torsoFigures[key]+' · Light Support',liftStudy(key),'Figures')
     const dress={...milkStudy,mode:'takeoff',clothSolver:'nedo'}
     wear(dress,'satin')
     add('Sam · NeDO Satin Dress Takeoff',dress,'Outfits')
     const nylon={...milkStudy,mode:'rest',finish:globalThis.jiggleMaps?'samSkin':'hs',stockingStyle:'black',stockingDenier:20,stockingElastic:60,stockingTear:true}
     wear(nylon,'stocking')
     add('Sam · Sheer Black Bodystocking',nylon,'Outfits')
     if(hasPasties)add('Sam · Korisaki Large Round Pasties',{...milkStudy,mode:'rest',finish:'samSkin',pasties:'kWhiteFull',patchTint:'#ffffff'},'Outfits')
     add('Sam · Matched Stroke',milkStudy,'Motion')
     add('Sam · Takeoff',{...milkStudy,mode:'takeoff'},'Motion')
     add('Sam · Supine Stroke',{...milkStudy,mode:'supine'},'Motion')
     add('Sam · Horizontal Prone',{...milkStudy,mode:'sample'},'Motion')
   }
   if(p.TittyMagic){
     const magic=milkEdition?{...magicStudy,TittyMagic:{...milkStudy.TittyMagic,enabled:true}}:magicStudy
     add('Aofie V2 · TittyMagic Takeoff',magic,'Labs')
     add('Aofie V2 · TittyMagic 750% Takeoff',{...magic,breastSize:750},'Labs')
     add('Aofie V2 · Supine Stroke',{...magic,mode:'supine'},'Motion')
   }
   add('Aofie V2 · 750% Matte',{...studyStart,breastSize:750},'Labs')
   add('Victoria · Supine Stroke',supineStudy,'Motion')
   if(!p.BreastControl){
     add('Victoria · Softness 500% Takeoff',rangeStudy,'Labs')
     add('Victoria · Softness 175% Takeoff',softStudy,'Labs')
   }
   add('Victoria · 750% Static Prone',gravityStudy,'Labs')
   add('Victoria · 750% Takeoff',jumpStudy,'Labs')
   for(const [figure,name] of Object.entries(characterNames)){
     if(figure==='aofie'||isTorsoOnly(figure))continue
     add(name+' · Matte',{...galleryStart,figure},'Figures')
   }
   add('Default Model · Horizontal Prone',localStart,'Motion')
   for(const [name,values] of Object.entries(presets)){
     const category=['Zero gravity','Soft tissue'].includes(name)?'Labs':values.mode?'Motion':'Figures'
     add(presetLabels[name]??name,values,category)
   }
   for(const item of [...saved].reverse()){
     if(typeof item?.name!=='string'||!item.values)continue
     add(item.name,item.values,'Mine',null,()=>{
       const i=saved.indexOf(item)
       if(i<0)return false
       saved.splice(i,1)
       if(store())return true
       saved.splice(i,0,item)
       status.textContent='Local storage unavailable; delete failed'
       return false
     })
   }
   const {form}=menu
   form.onsubmit=e=>{
     e.preventDefault()
     const field=form.querySelector('input'),name=field.value.trim()
     if(!name){field.value='';field.reportValidity();return}
     refreshPresets()
     saved.push({name,values:{...p}})
     if(!store()){
       saved.pop()
       status.textContent='Local storage unavailable; save failed'
       return
     }
     modal.close();notice('Preset saved')
   }
   open('Presets')
 }
 // A joint comparison mirrors the same input settings through the ordinary
 // change hooks, so mode and figure swaps rebuild just as they do in A.
 function mirror(values){
   let updated=false
   for(const [key,value] of Object.entries(values)){
     if(p[key]===value||!change(key,value))continue
     p[key]=value
     updated=true
   }
   if(updated)sync()
 }
 // A garment node can be muted and restored without reapplying its factory
 // dye, compression and support settings via wear().
 function toggleCloth(on){
   const garment=outfits[p.garment]?p.garment:'sport'
   if(change('garment',on?garment:'')){
     p.cloth=on
     p.garment=garment
   }
   sync()
 }
 return {sync,panel,selectFigure,mirror,toggleCloth,gyro:phoneMode,apply(values){apply(values);sync()},onSync(callback){listeners.add(callback)}}
}
let axis=1
document.querySelectorAll('[data-axis]').forEach(button=>button.onclick=()=>{
 axis=+button.dataset.axis
 document.querySelectorAll('[data-axis]').forEach(b=>b.classList.toggle('selected',b===button))
})
export function plot(samples,now){
 const canvas=$('plot'),w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=w*2;canvas.height=h*2}
 const ctx=canvas.getContext('2d'),m=$('metric').selectedIndex
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h)
 $('units').textContent=['mm','cm/s','m/s²'][m]
 const series=samples.filter(a=>a.t>=now-4&&a.t<=now+.00001&&a.data?.[m]?.length===2)
 let peak=0
 $('span').textContent=[1,0].map(side=>{
   if(!series.length)return '—'
   const values=series.map(s=>s.data[m][side][axis])
   const min=Math.min(...values),max=Math.max(...values)
   peak=Math.max(peak,Math.abs(min),Math.abs(max))
   return (max-min).toFixed(1)
 }).join(' / ')
 const limit=Math.ceil(Math.max(peak,5)/5)*5
 ctx.font='10px Manrope';ctx.fillStyle='#92a1b4';ctx.textBaseline='middle'
 for(let i=-1;i<=1;i++){
   const y=h/2+i*(h/2-7)
   ctx.fillText(String(-i*limit),0,y)
   ctx.beginPath();ctx.moveTo(26,y);ctx.lineTo(w,y);ctx.strokeStyle=i?'#ffffff16':'#ffffff32';ctx.setLineDash([3,3]);ctx.stroke()
 }
 ctx.setLineDash([])
 for(let i=0;i<2;i++){
   ctx.beginPath();ctx.lineWidth=1.65;ctx.strokeStyle=i?'#b394ff':'#55e5c7'
   for(const s of series)ctx.lineTo(w-(now-s.t)/4*(w-27),h/2-s.data[m][1-i][axis]/limit*(h/2-7))
   ctx.stroke()
 }
}
