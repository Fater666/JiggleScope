import {presetMenu} from './presetMenu.js'
import {isCharacter,isStock,isTorsoOnly,torsoFigures,characterNames,adjacentFigure,referenceFigure} from './figureLibrary.js'
import {softnessStep,softnessMax,setSoftness,readSoftness} from './softness.js'
import {parameterDefault,setControl,editNumber,rangePosition} from './parameterDefaults.js'
import {experimentRanges,rangeStudy,supineStudy,magicStudy} from './settings.js'
import {sectionNames,parameterTips,helpText,nativeHelp} from './labelsZh.js'
import {characterPanel} from './characterPanel.js'
import {menus as appearanceMenus,palettes,sceneLightDefaults} from './appearance.js'
import {combined,figures,aofieStart,studyStart,galleryStart,jumpStudy,gravityStudy,softStudy,nodeModes,usesVam,jointModes,jointRanges,clothSolvers} from './settings.js'
import {ChevronLeft,ChevronRight,Spline,MoveHorizontal,Pin,createElement,Bookmark,ChevronDown,CircleHelp,Box,Orbit,Move,Hand,HandGrab,Pointer,Scan,RotateCcw,Pause,Play,StepForward,Repeat2,PanelRight,SlidersHorizontal,Activity,Layers,Shirt,Dna,Earth,Cpu,ChartSpline,Maximize2,Minus,X,Trash2,Volleyball,Waypoints,Flame,Move3d,PersonStanding,Footprints,Plus,Square} from 'lucide'
import {regions,bottoms,finishes,ranges,modes,torsoModes,isTorsoMode,localStart,sections,initial,presets,presetLabels} from './settings.js'
import {torsoClips} from './torsoClips.js'
import {hipForm,hipParameters} from './hips.js'
import {shape,tissueMass} from './physics.js'
import {morphControl} from './nativeTorso.js'
import {outfits,wear} from './wardrobe.js'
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
const icons={prev:ChevronLeft,next:ChevronRight,paths:Spline,slide:MoveHorizontal,pin:Pin,bookmark:Bookmark,down:ChevronDown,help:CircleHelp,box:Box,orbit:Orbit,move:Move,hand:Hand,grab:HandGrab,press:Pointer,focus:Scan,reset:RotateCcw,pause:Pause,play:Play,step:StepForward,replay:Repeat2,panel:PanelRight,settings:SlidersHorizontal,activity:Activity,layers:Layers,shirt:Shirt,dna:Dna,earth:Earth,cpu:Cpu,chart:ChartSpline,expand:Maximize2,minus:Minus,close:X,trash:Trash2,sphere:Volleyball,mesh:Waypoints,heat:Flame,vectors:Move3d,body:PersonStanding,walk:Footprints,plus:Plus,stop:Square}
export const $=id=>document.getElementById(id)
const menus={...appearanceMenus,clothSolver:clothSolvers}
const clothStatus={loading:'NeDO · 加载中',fallback:'NeDO · 暂用经典',interaction:'NeDO · 交互时经典'}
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
 button.setAttribute('aria-label','重置'+label)
 button.setAttribute('aria-controls',input.id)
 button.title='重置'+label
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
export function ui(p,change,apply,phone){
 const settings=$('settings')
 const choices=items=>Object.entries(items).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
 $('region').innerHTML=choices(regions)
 $('figure').innerHTML='<optgroup label="VaM 人物">'+choices(characterNames)+'</optgroup>'+choices({lab:figures.lab})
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
 $('prevFigure').onclick=()=>selectFigure(adjacentFigure(p.figure,-1,p.region!=='breasts'))
 $('nextFigure').onclick=()=>selectFigure(adjacentFigure(p.figure,1,p.region!=='breasts'))
 const names={hairstyle:'发型',locationSet:'场景',mirror:'镜子',shadows:'阴影',clothSolver:'布料求解器',lightRig:'布光'}
 function field(key){
   if(Object.hasOwn(palettes,key))return '<label class="row switch tintRow">'+palettes[key]+'<input type="color" id="'+key+'"></label>'
   if(Object.hasOwn(menus,key))return '<label class="menuLine">'+names[key]+'<select id="'+key+'">'+choices(menus[key])+'</select></label>'
   if(key==='bottomTint')return '<label class="row switch tintRow">下装颜色<input type="color" id="bottomTint"></label>'
   if(key==='bottom'||key==='finish')return '<label class="select mode"><select id="'+key+'" aria-label="'+(key==='bottom'?'下装':'模型材质')+'">'+choices(key==='bottom'?bottoms:finishes)+'</select><i data-i="down"></i></label>'
   if(key==='censor')return '<label class="row switch">隐藏敏感部位<input id="censor" type="checkbox" checked></label>'
   if(key==='nippleTint'||key==='areolaTint')return '<label class="row switch tintRow">'+(key==='nippleTint'?'乳头颜色':'乳晕颜色')+'<input type="color" id="'+key+'"></label>'
   if(key==='pasties')return '<div class="patchRow"><label class="select mode"><select id="pasties" aria-label="胸贴"><option value="">无胸贴</option>'+choices(decals)+'</select><i data-i="down"></i></label><input type="color" id="patchTint" title="胸贴颜色" aria-label="胸贴颜色"></div>'
   if(key==='mode')return '<label class="select mode"><i data-i="walk"></i><select id="mode" aria-label="动作"><optgroup id="torsoOptions" label="导入动作">'+choices(torsoModes)+'</optgroup><optgroup label="内置动作">'+choices(modes)+'</optgroup></select><i data-i="down"></i></label>'
   if(key==='garment')return '<label class="select mode"><i data-i="shirt"></i><select id="garment" aria-label="服装"><option value="">不穿外衣</option>'+Object.entries(outfits).map(([id,item])=>'<option value="'+id+'">'+item.name+'</option>').join('')+'</select><i data-i="down"></i></label>'
   if(key==='tint'){
     const colors={'石墨黑':'#232438','象牙白':'#e6dbc7','樱桃红':'#991e46','丁香紫':'#9771ca','海蓝':'#246071','翡翠绿':'#136860','棕褐色':'#874329'}
     return '<div id="palette">'+Object.entries(colors).map(([name,hex])=>'<button title="'+name+'" data-hex="'+hex+'" style="background:'+hex+'"></button>').join('')+'<input id="tint" type="color" aria-label="自选颜色" title="自选颜色"></div>'
   }
   const [name,,min,max,step]=ranges[key]
   return `<div class="setting"${parameterTips[key]?` title="${parameterTips[key]}"`:''}><div><label for="${key}">${name}</label><output id="val-${key}" for="${key}"></output></div><input aria-label="${name}" id="${key}" type="range" min="${min}" max="${max}" step="${step}"></div>`
 }
 settings.insertAdjacentHTML('afterbegin','<div class="sizing">'+['sag','fullness'].map(field).join('')+'<div id="massInfo"></div></div>')
 sections.forEach(([symbol,title,keys],i)=>{
   const details=document.createElement('details')
   details.dataset.section=title
   details.open=i<2||title==='Tissue properties'
   if(['Butt geometry','Butt tissue','Pelvis','Lower clothing'].includes(title))details.dataset.zone='lower'
   if(['Tissue properties','Geometry','Anatomy','Clothing'].includes(title))details.dataset.zone='upper'
   if(['Character','Face & hair','Scene & camera'].includes(title))details.dataset.zone='full'
   if(symbol==='shirt')details.dataset.group='clothes'
   if(symbol==='hand')details.dataset.group='contact'
   const head='<summary><i data-i="'+symbol+'"></i>'+sectionNames[title]+'<i data-i="down"></i></summary>'
   const visible=keys.includes('heelHeight')?4:3
   details.innerHTML=head+(i<2?keys.slice(0,visible).map(field).join('')+'<details class="more"><summary>高级设置<i data-i="down"></i></summary>'+keys.slice(visible).map(field).join('')+'</details>':keys.map(field).join(''))
   if(title==='Butt geometry')details.insertAdjacentHTML('beforeend','<div id="hipMassInfo"></div>')
   settings.append(details)
   details.ontoggle=()=>{if(i>1&&details.open&&details.matches(':focus-within'))details.scrollIntoView({block:'nearest',behavior:'smooth'})}
 })
 // Keep the character tools above the open geometry groups.
 const character=$('stature').closest('details')
 const sizing=settings.querySelector('.sizing')
 sizing.before(character,$('jaw').closest('details'),$('locationSet').closest('details'))
 characterPanel(character,p,values=>{
   if(!change('region'))return
   apply({...p,...values})
   sync()
   notice('已载入人物')
 },notice)
 const modeRow=$('mode').closest('label')
 const motion=modeRow.closest('details')
 settings.prepend(motion)
 const quick=document.createElement('div')
 quick.className='setting'
 quick.id='feel'
 quick.dataset.zone='upper'
 quick.innerHTML=`<div><label for="softness">胸部柔软度</label><output id="softnessValue" for="softness"></output><button type="button" id="resetFeel" title="只将柔软度恢复到 50%" aria-label="重置胸部柔软度" data-i="reset"></button></div>
   <input id="softness" aria-label="胸部柔软度" type="range" min="0" max="${softnessMax}" step="${softnessStep}" value="50" title="滑块 0–1000%，点击数值可输入至 10000%。联动弹性、韧带、阻尼和服装承托。">`
 const binding=document.createElement('section')
 binding.id='nodePanel'
 binding.innerHTML=`<div class="row"><label class="select mode"><select id="binding" aria-label="物理绑定">${choices(nodeModes)}</select><i data-i="down"></i></label>
   <button id="toggleNodes" class="box" aria-pressed="false" title="显示或隐藏物理节点">显示节点</button></div>
   <div id="nodeDetails" hidden>
     <div id="nodeKey"><span>主体 96</span><span>外圈 100</span><span>乳晕 24</span><span>末端 2</span></div>
     <div id="nodeLayers">
     <button id="node-mesh" aria-pressed="false" title="按原始多边形显示网格边线">原生网格</button>
     <button id="node-original" aria-pressed="false" title="查看当前 Morph 和姿势，暂时隐藏软体与显示平滑">原始形态</button>
     <button id="node-anchors" aria-pressed="false" title="显示锚点和对应的目标点连线">锚点</button>
     <button id="node-influences" aria-pressed="false" title="144 个显式影响顶点">影响点</button>
     <button id="node-links" aria-pressed="true" title="24 条显式连接">连接线</button>
     <button id="node-xray" aria-pressed="false" title="同时查看被模型遮挡的节点">透视</button>
     </div>
   </div>
   <div id="jointPanel" hidden>
     <div class="row">
       <label class="select mode"><select id="jointMode" aria-label="关节模式">${choices(jointModes)}</select><i data-i="down"></i></label>
       <button type="button" class="box" id="jointToggle" aria-expanded="false" aria-controls="jointDetails">微调<i data-i="down"></i></button>
       <button type="button" class="box" id="compareJoints" aria-pressed="false" ${peer?'hidden':''}>新旧对比</button>
     </div>
     <div id="contactTest">
       <button type="button" id="onePush" class="box" aria-pressed="false" title="左右轮流向内拖动，再松手。再次点击停止">单侧内推</button>
       <button type="button" id="twoPush" class="box" aria-pressed="false" title="同时向内拖动两侧，再松手。再次点击停止">双侧挤压</button>
       <output id="contactState" title="按原始顶点归属统计跨过躯干中线的最远距离。接触指两侧之间的碰撞约束正在生效"></output>
     </div>
     <div id="jointDetails" hidden>${Object.keys(jointRanges).map(field).join('')}${field('gravityPull')}
       <details id="experimentPanel">
         <summary>实验参数<i data-i="down"></i></summary>
         <output id="jointLimits" title="最近一秒内，任一侧主关节达到行程边界或网格保护介入的求解步占比"></output>
         <div class="experimentFields">${Object.keys(experimentRanges).map(field).join('')}</div>
       </details>
       <output id="jointMass" title="自动时按形态估算，也可用实验参数指定质量"></output>
     </div>
   </div>`
 const size=document.createElement('div')
 size.id='sizeControl'
 size.className='setting'
 size.dataset.zone='upper'
 const [sizeName,,minSize,maxSize]=ranges.breastSize
 size.innerHTML=`<div><label for="breastSize">${sizeName}</label><span class="sizeEdit"><input id="sizeInput" type="number" inputmode="numeric" step="1" min="${minSize}" max="${maxSize}" aria-label="胸部大小百分比">%</span>
 <button type="button" id="resetSize" data-i="reset" title="只将大小恢复到 100%" aria-label="重置胸部大小"></button></div>
 <input type="range" id="breastSize" min="${minSize}" max="${maxSize}" step="1" title="按相对体积缩放，范围 55% 至 750%" aria-label="胸部大小">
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
   <button type="button" class="box" id="compareGravity" aria-pressed="false" ${peer?'hidden':''}>重力对比</button></div>`)
 period.id='clipPeriod'
 motion.querySelector('summary i:last-child').before(period)
 modeRow.insertAdjacentHTML('afterend',`<div id="gyroPanel" hidden>
   <p role="status"></p><div class="row"><button class="box" id="enableGyro">开启体感</button><button class="box" id="recenter" disabled>重新校准</button></div>
   ${field('tiltGain')}${field('shakeGain')}</div>`)
 const phoneMode=bindPhone(phone,$('gyroPanel'))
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
 const choiceLabels={...names,...palettes,bottomTint:'下装颜色',nippleTint:'乳头颜色',areolaTint:'乳晕颜色',censor:'隐藏敏感部位'}
 for(const key of ['mode','binding','jointMode','bottom','garment','finish','pasties',...Object.keys(choiceLabels)]){
   const label=$(key).closest('label')
   const wrapper=document.createElement('div')
   wrapper.className='paramChoice'
   label.before(wrapper)
   wrapper.append(label,addReset(key,choiceLabels[key]))
 }
 const shadowRow=$('shadows').closest('.paramChoice'),shadowHome=document.createComment('shadows')
 shadowRow.before(shadowHome)
 for(const key of ['patchTint','tint'])$(key).after(addReset(key,key==='tint'?'服装颜色':'胸贴颜色'))
 const rate=$('rate')
 const rateReset=resetControl(rate,'播放速度',()=>setControl(rate,parameterDefault(p,'rate')))
 rate.closest('label').after(rateReset)
 rateReset.title='将播放速度恢复为 1×'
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
   if(name==='clothes'&&p.region!=='breasts')$('bottom').closest('details').open=true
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
 document.querySelectorAll('#dock button').forEach(btn=>btn.onclick=()=>panel(btn.dataset.panel===opened?'':btn.dataset.panel))
 const garmentControl=()=>(p.region==='butt'||(combined(p.region)&&!p.cloth&&p.bottom!=='none'))?$('bottom'):$('garment')
 $('wardrobe').onclick=()=>{
   $('showPanel').click()
   const section=garmentControl().closest('details')
   section.open=true
   section.scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 function sync(){
   const lower=p.region!=='breasts',upper=p.region!=='butt'
   const fullAofie=p.figure==='aofie'&&p.region==='full'
   const canWearScene=!!outfits.aofie&&(usesVam(p)||fullAofie)
   if(p.cloth&&p.garment==='aofie'&&!canWearScene)wear(p,'sport')
   const sceneSuit=fullAofie&&p.cloth&&p.garment==='aofie'
   if(sceneSuit)p.bottom='briefs'
   syncSkin?.()
   if(syncMilk){
     syncMilk()
     const torsoOnly=isTorsoOnly(p.figure)
     for(const id of ['figure','peerFigure'])for(const key of Object.keys(torsoFigures)){
       const option=$(id).querySelector('option[value="'+key+'"]')
       option.disabled=option.hidden=lower
     }
     if(lower&&isTorsoOnly($('peerFigure').value))$('peerFigure').value=referenceFigure(p.figure)
     $('binding').disabled=torsoOnly
     if($('compareNodes'))$('compareNodes').disabled=torsoOnly
     slider.closest('.setting').querySelector('label').textContent=torsoOnly?'额外尺寸':'胸部大小'
   }
   $('region').value=p.region
   $('figureRow').hidden=lower&&p.region!=='full'
   $('panelTitle').hidden=!$('figureRow').hidden
   $('figure').value=p.figure
   const fitted=isCharacter(p.figure)&&!$('figureRow').hidden
   const stock=isStock(p.figure)
   const badge=$('figureBadge'),pair=document.body.classList.contains('jointPair')
   const solver=globalThis.jigglePhysX&&usesVam(p)?(p.engine==='physx'?'PhysX':'体积保持')+' · ':''
   const labelName=$('figureRow').hidden?regions[p.region]:solver+figures[p.figure]
   const weightPair=document.body.classList.contains('gravityPair')
   const scheme=weightPair?(peer?'原重力':p.mode==='supine'?'仰卧铺展':'姿态重力'):jointModes[p.jointMode]
   badge.textContent=(peer?'B · ':'A · ')+(pair?scheme+' · ':'')+labelName
   if(pair)badge.dataset.scheme=weightPair&&peer?'classic':p.jointMode
   else delete badge.dataset.scheme
   $('prevFigure').hidden=$('nextFigure').hidden=$('figureRow').hidden
   $('figureTools').hidden=peer||!fitted
   if(!$('stage').classList.contains('comparing')&&$('peerFigure').value===p.figure)$('peerFigure').value=referenceFigure(p.figure)
   $('figure').title=stock?'VaM · MeshedVR.PresetsPack.2 · '+figures[p.figure]:figures[p.figure]
   document.body.dataset.figure=fitted?'aofie':'lab'
   binding.hidden=!fitted||lower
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
   slider.title=usesVam(p)?'100% 为人物预设，750% 对应 VaM 的 Breasts Size = 1':'按相对体积缩放，范围 55% 至 750%'
   $('nodeDetails').hidden=!usesVam(p)||$('wire').classList.contains('selected')===false
   $('grid').closest('.setting,.paramChoice').hidden=usesVam(p)
   $('wire').title=usesVam(p)?'显示 VaM 物理节点':'物理网格'
   document.body.classList.toggle('canCompareNodes',!binding.hidden)
   const matte=fitted&&(!p.cloth||stock||usesVam(p)||sceneSuit)
   $('finish').closest('.setting,.paramChoice').hidden=fitted&&!matte
   const fixedSuit=fitted&&p.region==='full'
   const mapped=p.finish==='samSkin'
   $('garment').querySelector('option[value=""]').textContent=mapped?'原始皮肤 · 无外衣':fitted?'无衣物 · 素模':'不穿外衣'
   $('wardrobe').title=mapped?'选择外层服装':matte&&!p.cloth?'当前为无衣物素模，点击选择服装':'服装'
   $('wardrobe').disabled=fixedSuit&&stock
   $('garment').closest('.setting,.paramChoice').hidden=fixedSuit&&stock
   $('hairstyle').closest('.setting,.paramChoice').hidden=fixedSuit
   $('jaw').closest('.setting,.paramChoice').hidden=fixedSuit
   for(const option of $('garment').options){
     const hide=option.value==='aofie'?!canWearScene:fixedSuit&&option.value!==''&&option.value!=='sport'
     if(option.value==='aofie')option.textContent=fullAofie?'Aofie · 原场景套装':outfits.aofie.name
     option.disabled=option.hidden=hide
   }
   $('garment').querySelector('option[value="sport"]').textContent=fixedSuit?'运动套装':outfits.sport.name
   for(const key of ['eyeColor','skinColor','hairColor'])$(key).closest('.setting,.paramChoice').hidden=fixedSuit&&matte
   const nativePatches=hasPasties&&usesVam(p)
   const patches=$('pasties')
   if(nativePatches!==(patches.dataset.source==='korisaki')){
     patches.dataset.source=nativePatches?'korisaki':'lab'
     patches.innerHTML='<option value="">无胸贴</option>'+(nativePatches?
       '<optgroup label="Korisaki · Pasties">'+choices(korisakiStyles)+'</optgroup>':choices(decals))
   }
   if(p.pasties&&isKorisaki(p.pasties)!==nativePatches){p.pasties='';p.peeled=0}
   const hidePatches=fixedSuit||(matte&&!nativePatches)
   patches.closest('.patchRow').hidden=hidePatches
   $('patchSize').labels[0].textContent=nativePatches?'胸贴基准尺寸':'胸贴大小'
   $('hairColor').closest('label').firstChild.textContent=fixedSuit?'训练帽颜色':'发色'
   $('tint').setAttribute('aria-label',sceneSuit?'上衣颜色':fixedSuit?'训练服颜色':'自选颜色')
   for(const b of document.querySelectorAll('[data-tool]')){
     b.disabled=(fixedSuit&&!['move','orbit'].includes(b.dataset.tool))||
       (matte&&!p.cloth&&['fabric','slide','remove'].includes(b.dataset.tool)&&
         !(nativePatches&&p.pasties&&b.dataset.tool==='remove'))
     if(b.disabled&&b.classList.contains('selected'))document.querySelector('[data-tool="orbit"]').click()
   }
   $('censor').closest('.setting,.paramChoice').hidden=fitted
   $('portraitOption').hidden=p.region!=='full'
   document.body.dataset.region=p.region
   $('trace').hidden=!combined(p.region)
   $('bottom').value=p.bottom
   $('bottomTint').value=p.bottomTint
   $('azimuth').labels[0].textContent=p.lightRig==='aofie'?'灯组方向':'主光方向'
   const shadowAnchor=p.lightRig==='aofie'?$('lightRig').closest('.paramChoice'):shadowHome
   if(shadowAnchor.nextSibling!==shadowRow)shadowAnchor.after(shadowRow)
   $('finish').value=p.finish
   for(const key of [...Object.keys(menus),...Object.keys(palettes)])$(key).value=p[key]
   $('focusDepth').closest('.setting,.paramChoice').hidden=!p.aperture
   $('scattering').closest('.setting,.paramChoice').hidden=p.region!=='full'
   $('hairMotion').closest('.setting,.paramChoice').hidden=fixedSuit||p.hairstyle==='bun'
   settings.querySelector('.sizing').hidden=!upper
   for(const d of settings.querySelectorAll('[data-zone]'))d.hidden=d.dataset.zone==='full'?p.region!=='full':d.dataset.zone==='upper'?!upper:!lower
   if(original){
     $('feel').hidden=true
     $('mass').closest('details').hidden=true
     $('gland').closest('details').hidden=true
   }
   const extended=combined(p.region)&&p.cloth&&[6,7,8].includes(outfits[p.garment]?.id)
   if(lower){
     const mass=side=>tissueMass(hipParameters(p),hipForm(p,side)).toFixed(2)
     $('hipMassInfo').textContent='质量　左 '+mass(1)+' kg　右 '+mass(-1)+' kg'
   }
   $('bottom').disabled=extended
   $('bottom').closest('.setting,.paramChoice').hidden=extended||fixedSuit
   for(const k of ['bottomTight','bottomFolds','bottomSupport','bottomSlip','bottomPull'])$(k).closest('.setting,.paramChoice').hidden=fixedSuit?matte||k!=='bottomSupport':!extended&&p.bottom==='none'
   $('bottom').title=extended?'由连衣裙或连体衣控制':'下装'
   $('bottomTint').closest('.setting,.paramChoice').hidden=!sceneSuit&&(matte||(!fixedSuit&&(extended||p.bottom==='none')))
   for(const [key,[,,min,max,step,unit]] of Object.entries(ranges)){
     const input=$(key),value=p[key]
     rangePosition(input,value,max)
     $('val-'+key).textContent=value.toFixed(step===1||step>1?0:step<.1?2:1)+(['×','°','%',''].includes(unit)?'':' ')+unit
     if(key==='gland')$('val-'+key).textContent+=' · 脂肪 '+(100-value)+'%'
     if(key==='jointMassOverride'&&!value)$('val-'+key).textContent='自动'
   }
   amount.value=p.breastSize
   slider.setAttribute('aria-valuetext',p.breastSize+'%')
   $('resetSize').disabled=p.breastSize===100
   const feel=readSoftness(p)
   rangePosition(softness,feel.value,softnessMax)
   const label=feel.custom?(p.softnessExtra?'自定义 · '+feel.value+'%':'自定义'):feel.value+'%'
   $('softnessValue').textContent=label
   softness.setAttribute('aria-valuetext',label)
   $('resetFeel').disabled=!feel.custom&&feel.value===50
   const grams=side=>Math.round(1000*tissueMass(p,shape(p,side)))
   if(usesVam(p)){
     const {name,value}=morphControl(p.figure,p.breastSize)
     $('massInfo').textContent='VaM · '+name+'　'+value.toFixed(3)
   }else $('massInfo').textContent='质量　左 '+grams(1)+' g　右 '+grams(-1)+' g'
   $('garment').value=p.cloth?(fixedSuit&&!sceneSuit?'sport':p.garment):''
   $('tint').value=p.tint
   $('palette').hidden=!p.cloth||(fixedSuit&&stock)
   $('pasties').value=p.pasties
   refit.hidden=fixedSuit||(!p.cloth&&!p.pasties)
   $('censor').checked=p.censor
   for(const key of ['nippleTint','areolaTint'])$(key).value=p[key]
   for(const key of ['nippleDiameter','nippleHeight','areolaDiameter','nippleTint','areolaTint'])$(key).closest('.setting,.paramChoice').hidden=fitted||p.censor
   $('patchTint').value=p.patchTint
   $('patchSize').closest('.setting,.paramChoice').hidden=hidePatches||!p.pasties
   const dressed=(upper&&p.cloth)||(lower&&p.bottom!=='none')
   $('wardrobe').classList.toggle('selected',!!(dressed||(upper&&p.pasties)))
   // Both panels share a solver. Keep its single control next to the active garment.
   const garment=garmentControl().closest('.paramChoice'),solverRow=$('clothSolver').closest('.paramChoice')
   if(garment.nextElementSibling!==solverRow)garment.after(solverRow)
   solverRow.hidden=fixedSuit||!dressed
   for(const b of document.querySelectorAll('[data-hex]'))b.classList.toggle('picked',b.dataset.hex===p.tint)
   for(const k of ['support','compression','taut','folds','slipRate','pull'])$(k).closest('.setting,.paramChoice').hidden=!p.cloth||(fixedSuit&&!['support','compression'].includes(k))
   const clip=torsoClips[p.mode]
   const testing=p.mode==='gravityPose'
   for(const option of $('mode').querySelectorAll('option[value=gravityPose],option[value=supine]')){
     option.hidden=option.disabled=lower
   }
   const canSpread=!original&&usesVam(p)&&p.jointMode==='joint'
   $('gravityControls').hidden=!testing&&!(p.mode==='supine'&&canSpread)
   $('poseAngle').closest('.setting').hidden=!testing
   $('gravitySpread').closest('.setting').hidden=!canSpread||(testing&&p.poseAngle>=0)
   $('compareGravity').hidden=original||peer||!usesVam(p)||p.jointMode!=='joint'||(!!$('compareView')&&!weightPair)
   document.body.classList.toggle('torsoClip',!!clip)
   $('torsoOptions').hidden=$('torsoOptions').disabled=lower
   $('mode').value=p.mode
   period.hidden=!clip
   period.textContent=clip?(clip.duration/p.speed).toFixed(2)+' 秒':''
   if(p.mode==='frontPress')period.textContent+=' · '+(clip.depth*p.amplitude/100).toFixed(2)+' cm'
   if(p.mode==='milk')period.textContent+=' · '+(Math.hypot(clip.stroke,clip.height)*p.amplitude/100).toFixed(2)+' cm'
   if(p.mode==='supine')period.textContent+=' · '+(clip.halfStroke*2*p.amplitude/100).toFixed(1)+' cm'
   period.title=p.mode==='milk'?'单人往返测试，采用原场景的两段时长和端点距离':p.mode==='supine'?'每次往返用时和头脚方向两端之间的距离':''
   $('heelHeight').closest('.setting,.paramChoice').hidden=p.mode!=='heels'
   const belt=p.mode==='treadmill'
   for(const key of ['beltSpeed','incline'])$(key).closest('.setting,.paramChoice').hidden=!belt
   $('freq').closest('.setting,.paramChoice').hidden=belt
   if(belt)$('freq').closest('.more').open=true
   const gyro=p.mode==='gyro'
   phoneMode(gyro)
   for(const key of ['speed','amplitude'])$(key).closest('.setting,.paramChoice').hidden=gyro||belt||testing
   $('freq').closest('.more').hidden=gyro||!!clip||testing
   for(const {key,input,button,label} of resets){
     const value=controlDefault(key)
     button.disabled=input.disabled||(input.type==='checkbox'?input.checked===value:input.value===String(value))
     const choice=input.options&&Array.from(input.options).find(o=>o.value===value)
     const text=key==='clothSolver'?clothSolvers[value]:choice?.textContent??(input.type==='checkbox'?(value?'开':'关'):value+(ranges[key]?.[5]??''))
     button.title='重置'+label+'为 '+(key==='jointMassOverride'?'自动':text)
   }
   for(const refresh of listeners)refresh()
 }
 const refit=document.createElement('button')
 refit.id='refit';refit.className='box'
 refit.textContent='恢复服装与胸贴'
 $('pasties').closest('.patchRow').after(refit)
 refit.onclick=()=>{change('refit');sync();notice('已恢复服装与胸贴')}
 sync()
 $('figure').oninput=$('region').oninput=settings.oninput=e=>{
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
       if(isCharacter(p.figure)&&p.region==='full')p.bottom=value==='aofie'?'briefs':value?'leggings':'none'
       if(!p.cloth&&isCharacter(p.figure)&&!isKorisaki(p.pasties)){p.pasties='';p.peeled=0}
     }
     sync()
     return
   }
   const val=e.target.type==='range'?+e.target.value:e.target.type==='checkbox'?e.target.checked:e.target.value
   if(!change(key,val)){sync();return}
   p[key]=val
   if(key==='pasties'&&isKorisaki(val))p.patchTint=pastiePreset(val).slots[0].color
   if(key==='lightRig'){
     for(const k of Object.keys(sceneLightDefaults))p[k]=parameterDefault(p,k)
   }
   if(key==='figure'&&isCharacter(val)){
     p.censor=true
     if(p.region==='full'&&!p.cloth)p.bottom='none'
   }
   if(key==='region'){
     if(val!=='breasts'&&(isTorsoMode(p.mode)||p.mode==='gravityPose')){
       p.mode='heels';p.freq=initial.freq
       if(p.bottom==='none'&&p.cloth)p.bottom='leggings'
     }
     if(val==='full'){
       if(isCharacter(p.figure)){
         p.censor=true
         if(isStock(p.figure))p.cloth=false
         if(!p.cloth)p.bottom='none'
         else if(p.bottom==='none')p.bottom='leggings'
       }else{
         if(!p.cloth)wear(p,'sport')
         if(p.bottom==='none')p.bottom='leggings'
       }
     }
     settings.scrollTop=0
     if(opened==='clothes')panel('clothes')
   }
   if(key==='muscle')p.fat=100-val
   if(key==='fat')p.muscle=100-val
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
   sync();notice(milkEdition?'已恢复 '+figures[p.figure]+' 默认设置':'已恢复当前人物的默认设置')
 }
 $('hidePanel').onclick=()=>{if(compact.matches)panel('');else{aside.hidden=true;$('showPanel').hidden=false}}
 $('showPanel').onclick=()=>{document.querySelector('aside').hidden=false;$('showPanel').hidden=true}
 $('hideChart').onclick=()=>{
   if(compact.matches&&!chart.classList.contains('mini')){panel('');return}
   $('chart').classList.remove('large')
   const mini=$('chart').classList.toggle('mini')
   icon($('hideChart'),mini?'plus':'minus');$('hideChart').title=mini?'展开图表':'收起图表'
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
   if(p.TittyMagic?.enabled&&usesVam(p))blocks.unshift('<p><strong>TittyMagic</strong>　关节柔软度控制整体摆动，软体柔软度控制表层局部形变，反应速度偏移调整回弹节奏；修改体型或柔软度后自动重新校准。</p>')
   if(globalThis.jigglePhysX)blocks.push('<p><strong>双物理引擎 &amp; 神经布料</strong>　可在「体积保持」与浏览器版 PhysX 5.12 间实时切换或开启 A/B 同步对比；支持 WebGPU 的设备可启用 NeDO 神经网络布料求解。</p>')
   if(globalThis.jiggleMaps)blocks.push('<p><strong>社区 CC 皮肤与外观</strong>　内置 PetaZwega Sam 皮肤与贴花（CC BY）、SCAMP 12 款青筋（CC BY）、Korisaki 17 款胸贴（CC BY）及 SupaRioAmateur Geoshell 精油（CC BY-NC-SA），可在「组件 → 皮肤 / 服装」自由开关与调节。</p>')
   blocks.push(`<div class="helpLinks">
     <a href="https://x.com/ChengBroth67598" target="_blank" rel="noopener noreferrer">X · @ChengBroth67598</a>
     <a href="https://github.com/Fater666/JiggleScope" target="_blank" rel="noopener noreferrer">GitHub · JiggleScope</a>
   </div>
   <p style="font-size:11px;color:var(--muted);margin-top:8px">JiggleScope 基于 dubiousvibecoder/JiggleLab 改编，代码采用 MIT，衍生模型与社区材质采用 CC BY-NC-SA 4.0（详见 LICENSE-ASSETS.md 与 THIRD_PARTY_NOTICES.md）。所有计算均在本地浏览器完成。</p>`)
   article.innerHTML=blocks.join('')
   open('使用说明 · JiggleScope')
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
   catch{notice('本机存储不可用');return false}
 }
 window.addEventListener('hashchange',()=>{
   const config=readConfiguration(location.hash)
   if(config===undefined)return
   if(!config){notice('设置链接无效');return}
   phoneMode(false)
   apply(config)
   sync()
   modal.close()
   notice('已载入分享的设置')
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
       status.textContent=base.startsWith('file:')?'已复制本机链接':'已复制分享链接'
     }catch{
       link.hidden=false
       link.focus()
       link.select()
       status.textContent='请选中并复制上方链接。'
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
     add('起跳 · 承托对比',{...milkStudy,mode:'takeoff',engine:'lab',cloth:true,garment:'sport',support:80,compression:48,clothSolver:'classic',finish:'ice',tint:'#686bd4'},
       '实验',()=>document.dispatchEvent(new CustomEvent('jiggle-support-demo')))
   }
   if(outfits.aofie){
     const scene={...aofieStart,mode:'rest',hz:60,lightRig:'aofie',...sceneLightDefaults}
     wear(scene,'aofie')
     add('Aofie V2 · 原场景套装',{...scene,region:'full',bottom:'briefs',locationSet:'neutral'},'服装')
     add('Aofie V2 · 宽松短上衣',{...scene,mode:'takeoff'},'服装')
   }
   add('Aofie V2 · 运动内衣',aofieStart,'服装')
   add('Aofie V2 · 素模',studyStart,'人物')
   add('Aofie V2 · 摄影棚',{...aofieStart,region:'full',mode:'walk',bottom:'leggings',locationSet:'neutral'},'人物')
   if(milkEdition){
     for(const key of ['luna','redux','sam'])add(torsoFigures[key]+' · 轻托',liftStudy(key),'人物')
     const dress={...milkStudy,mode:'takeoff',clothSolver:'nedo'}
     wear(dress,'satin')
     add('Sam · NeDO 缎面裙起跳',dress,'服装')
     if(hasPasties)add('Sam · Korisaki 大圆胸贴',{...milkStudy,mode:'rest',finish:'samSkin',pasties:'kWhiteFull',patchTint:'#ffffff'},'服装')
     add('Sam · 同节奏往返',milkStudy,'动作')
     add('Sam · 起跳',{...milkStudy,mode:'takeoff'},'动作')
     add('Sam · 平躺前后移动',{...milkStudy,mode:'supine'},'动作')
     add('Sam · 水平俯身',{...milkStudy,mode:'sample'},'动作')
   }
   if(p.TittyMagic){
     const magic=milkEdition?{...magicStudy,TittyMagic:{...milkStudy.TittyMagic,enabled:true}}:magicStudy
     add('Aofie V2 · TittyMagic 起跳',magic,'实验')
     add('Aofie V2 · TittyMagic 750% 起跳',{...magic,breastSize:750},'实验')
     add('Aofie V2 · 平躺前后移动',{...magic,mode:'supine'},'动作')
   }
   add('Aofie V2 · 750% 素模',{...studyStart,breastSize:750},'实验')
   add('Victoria · 平躺前后移动',supineStudy,'动作')
   if(!p.BreastControl){
     add('Victoria · 柔软度 500% 起跳',rangeStudy,'实验')
     add('Victoria · 柔软度 175% 起跳',softStudy,'实验')
   }
   add('Victoria · 750% 静态俯身',gravityStudy,'实验')
   add('Victoria · 750% 起跳',jumpStudy,'实验')
   for(const [figure,name] of Object.entries(characterNames)){
     if(figure==='aofie'||isTorsoOnly(figure))continue
     add(name+' · 素模',{...galleryStart,figure},'人物')
   }
   add('原模型 · 水平俯身',localStart,'动作')
   for(const [name,values] of Object.entries(presets)){
     const category=['Zero gravity','Soft tissue'].includes(name)?'实验':values.mode?'动作':'人物'
     add(presetLabels[name]??name,values,category)
   }
   for(const item of [...saved].reverse()){
     if(typeof item?.name!=='string'||!item.values)continue
     add(item.name,item.values,'我的',null,()=>{
       const i=saved.indexOf(item)
       if(i<0)return false
       saved.splice(i,1)
       if(store())return true
       saved.splice(i,0,item)
       status.textContent='本机存储不可用，删除失败'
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
       status.textContent='本机存储不可用，保存失败'
       return
     }
     modal.close();notice('预设已保存')
   }
   open('预设')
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
 return {sync,panel,selectFigure,mirror,toggleCloth,apply(values){apply(values);sync()},onSync(callback){listeners.add(callback)}}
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
 const zone=combined($('region').value)?$('trace').value:$('region').value
 const keys=zone==='both'?['data','hip']:zone==='butt'?['hip']:['data']
 const series=samples.filter(a=>a.t>=now-4&&a.t<=now+.00001&&keys.every(key=>a[key]?.[m]?.length===2))
 let peak=0
 const ranges=keys.map(key=>[1,0].map(side=>{
   if(!series.length)return '—'
   const values=series.map(s=>s[key][m][side][axis])
   const min=Math.min(...values),max=Math.max(...values)
   peak=Math.max(peak,Math.abs(min),Math.abs(max))
   return (max-min).toFixed(1)
 }).join(' / '))
 $('span').textContent=ranges.join(' · ')
 const limit=Math.ceil(Math.max(peak,5)/5)*5
 ctx.font='10px Manrope';ctx.fillStyle='#92a1b4';ctx.textBaseline='middle'
 for(let i=-1;i<=1;i++){
   const y=h/2+i*(h/2-7)
   ctx.fillText(String(-i*limit),0,y)
   ctx.beginPath();ctx.moveTo(26,y);ctx.lineTo(w,y);ctx.strokeStyle=i?'#ffffff16':'#ffffff32';ctx.setLineDash([3,3]);ctx.stroke()
 }
 ctx.setLineDash([])
 for(const key of keys)for(let i=0;i<2;i++){
   ctx.setLineDash(key==='hip'&&keys.length===2?[4,3]:[])
   ctx.beginPath();ctx.lineWidth=1.65;ctx.strokeStyle=i?'#b394ff':'#55e5c7'
   for(const s of series)ctx.lineTo(w-(now-s.t)/4*(w-27),h/2-s[key][m][1-i][axis]/limit*(h/2-7))
   ctx.stroke()
 }
}
