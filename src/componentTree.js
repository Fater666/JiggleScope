import {setControl} from './parameterDefaults.js'
import {outfits} from './wardrobe.js'
import {samMapDefaults} from './samShader.js'
import {torsoClips} from './torsoClips.js'

const $=id=>document.getElementById(id)
function node(parent,tag,cls,text=''){
  const n=document.createElement(tag)
  n.className=cls
  n.textContent=text
  parent?.append(n)
  return n
}

// A person owns the values. The tree is a second view of the live controls,
// including validation, comparison, undo and the current solver's limits.
export function componentTree(p,panels,{show,icon,notice,locked,slider}){
  const root=node(null,'section','personTree')
  root.id='componentTree'
  root.dataset.page='components'
  root.setAttribute('aria-labelledby','figure')
  root.addEventListener('input',event=>event.stopPropagation())
  const rows=[],updates=[],memory=new Map()
  const mapped=()=>p.finish==='samSkin'
  const magic=()=>!!p.TittyMagic?.enabled
  const send=(id,value)=>setControl($(id),value)
  const name=id=>$(id).selectedOptions[0]?.text||''
  const fold=node(null,'button','treeFold')
  fold.id='foldComponents'
  function foldLabel(){
    fold.textContent=rows.some(r=>r.open&&!r.item.hidden)?'Collapse All':'Expand All'
  }
  fold.onclick=()=>{
    const open=!rows.some(r=>r.open&&!r.item.hidden)
    for(const row of rows)row.expand(open)
    foldLabel()
  }
  function branch(parent,id,label,{symbol,open=false,value,on,set,visible}={}){
    const item=node(parent,'section','treeBranch'),row=node(item,'div','treeRow')
    const title=node(row,'button','treeLabel')
    title.id='nodeLabel-'+id
    icon(node(title,'span','treeArrow'),'next')
    if(symbol)icon(node(title,'span','treeIcon'),symbol)
    node(title,'span','',label)
    const summary=node(title,'span','treeValue')
    const body=node(item,'div','treeChildren')
    body.id='nodeFields-'+id
    title.setAttribute('aria-controls',body.id)
    item.setAttribute('aria-labelledby',title.id)
    const entry={item,get open(){return !body.hidden},expand(show){
      body.hidden=!show
      title.setAttribute('aria-expanded',String(show))
    }}
    rows.push(entry)
    entry.expand(open)
    title.onclick=()=>{entry.expand(!entry.open);foldLabel()}
    if(on){
      const toggle=node(row,'button','treeSwitch')
      toggle.id='toggle-'+id
      toggle.setAttribute('aria-label',label)
      toggle.onclick=()=>set(!on())
      updates.push(()=>{
        toggle.setAttribute('aria-pressed',String(on()))
        toggle.title=(on()?'Disable ':'Enable ')+label
      })
    }
    updates.push(()=>{
      item.hidden=!!visible&&!visible()
      const text=value?.()??''
      if(summary.textContent!==text)summary.textContent=text
    })
    return body
  }
  function range(parent,id,visible=()=>true){
    const control=slider(id)
    parent.append(control.row)
    updates.push(()=>{
      control.row.hidden=!visible()
      if(!control.row.hidden)control.update()
    })
  }
  function field(parent,id,label,visible=()=>true){
    const source=$(id),row=node(parent,'label','treeField',label)
    const input=node(row,source.options?'select':'input','')
    input.id='component-'+id
    input.setAttribute('aria-label',label)
    if(!source.options)input.type=source.type
    input.oninput=()=>send(id,input.type==='checkbox'?input.checked:input.value)
    let signature
    updates.push(()=>{
      row.hidden=!visible()
      if(row.hidden)return
      if(source.options){
        const options=Array.from(source.options).filter(o=>!o.hidden&&!o.disabled&&!o.parentElement.hidden&&!o.parentElement.disabled)
        const next=options.map(o=>o.value+'='+o.text).join('|')
        if(signature!==next){
          input.replaceChildren(...options.map(o=>new Option(o.text,o.value)))
          signature=next
        }
      }
      input.disabled=source.disabled
      if(input.type==='checkbox')input.checked=source.checked
      else input.value=source.value
    })
  }
  function more(parent,label,page,id){
    const link=node(parent,'button','treeLink',label)
    icon(node(link,'i',''),'next')
    link.onclick=()=>show(page,$(typeof id==='function'?id():id))
  }
  // Muting a layer uses its existing zero value. Remember the last enabled
  // amount for each person, even if it was edited from the detailed panel.
  function layer(id,initial){
    const key=()=>p.figure+'/'+id
    updates.push(()=>{if(p[id]>0)memory.set(key(),p[id])})
    return {on:()=>p[id]>0,set:on=>send(id,on?memory.get(key())??initial:0)}
  }
  const skin=branch(root,'skin','Skin',{symbol:'layers',open:true,value:()=>name('finish'),
    on:mapped,set:on=>send('finish',on?'samSkin':'hs')})
  field(skin,'finish','Material',()=>!mapped())
  if($('samOil')){
    const status=$('mapStatus')
    function oilLabel(){
      const label=status.textContent.split(' · ').pop()
      return p.samOil&&(label==='Loading oil'||label==='Oil load failed')?label:'Geoshell'
    }
    const oil=branch(skin,'oil','Oil Sheen',{open:true,value:oilLabel,visible:mapped,...layer('samOil',75)})
    range(oil,'samOil')
    const summary=skin.querySelector('#nodeLabel-oil .treeValue')
    new MutationObserver(()=>{summary.textContent=oilLabel()}).observe(status,{childList:true})
  }
  const veins=branch(skin,'veins','Veins',{visible:mapped,value:()=>name('samVeinStyle'),...layer('samVeins',samMapDefaults.samVeins)})
  field(veins,'samVeinStyle','Pattern')
  range(veins,'samVeins')
  const maps=branch(skin,'maps','Maps & SSS',{visible:()=>mapped()||p.finish==='hs'})
  range(maps,'samGloss',mapped)
  for(const [id,label] of [['samNormals','Normal map'],['samDecal','Torso decal'],['samMask','Zone mask']])field(maps,id,label,mapped)
  range(maps,'hsIntensity')
  range(maps,'hsRadius')

  const cloth=branch(root,'cloth','Clothing',{symbol:'shirt',value:()=>outfits[p.garment]?.name,
    on:()=>p.cloth,set:panels.toggleCloth})
  field(cloth,'garment','Top')
  const isStocking=()=>p.cloth&&p.garment==='stocking'
  field(cloth,'stockingStyle','Weave',isStocking)
  range(cloth,'stockingDenier',isStocking)
  range(cloth,'stockingElastic',isStocking)
  field(cloth,'stockingTear','Tear on pull',isStocking)
  const treeRepair=node(cloth,'button','treeLink','Repair Stocking')
  treeRepair.id='component-repairStocking'
  treeRepair.type='button'
  treeRepair.onclick=()=>$('repairStocking')?.click()
  updates.push(()=>{
    const src=$('repairStocking')
    treeRepair.hidden=!isStocking()||!src||src.disabled
    if(!treeRepair.hidden)treeRepair.textContent=src.textContent
  })
  field(cloth,'tint','Color',()=>p.cloth)
  field(cloth,'clothSolver','Cloth solver',()=>p.cloth)
  for(const key of ['support','compression'])range(cloth,key,()=>p.cloth&&p.engine!=='physx')
  field(cloth,'pasties','Pasties',()=>!$('pasties').closest('.patchRow').hidden)
  more(cloth,'Clothing settings','clothes','garment')

  const shape=branch(root,'shape','Body',{symbol:'body',value:()=>p.breastSize+'%'})
  range(shape,'breastSize')
  for(const key of ['samShape','samFat'])range(shape,key,()=>p.figure==='sam')
  for(const key of ['sag','fullness','spacing'])range(shape,key,()=>p.engine!=='physx')
  more(shape,'Body settings','body','breastSize')

  // Muting motion switches to the neutral pose without pausing physics or
  // resetting the edited frequency as a fresh action selection would.
  const moving=()=>p.mode!=='rest'
  const motionKey=()=>p.figure+'/mode'
  updates.push(()=>{if(moving())memory.set(motionKey(),p.mode)})
  const motion=branch(root,'motion','Motion',{symbol:'walk',value:()=>name('mode'),on:moving,
    set:on=>panels.mirror({mode:on?memory.get(motionKey())??'walk':'rest'})})
  field(motion,'mode','Motion type')
  const treeGyro=node(motion,'div','treeGyro')
  treeGyro.id='componentGyro'
  treeGyro.hidden=true
  const treeGyroStatus=node(treeGyro,'p','gyroStatus')
  const treeGyroRow=node(treeGyro,'div','row')
  const treeGyroToggle=node(treeGyroRow,'button','box gyroPrimary','Enable Sensors')
  treeGyroToggle.type='button'
  treeGyroToggle.id='componentEnableGyro'
  treeGyroToggle.onclick=()=>{if(!locked?.())panels.gyro.toggle()}
  const treeGyroCenter=node(treeGyroRow,'button','box','Recenter')
  treeGyroCenter.type='button'
  treeGyroCenter.id='componentRecenter'
  treeGyroCenter.onclick=()=>{panels.gyro.recenter();notice?.('Gyroscope recentered')}
  panels.gyro.subscribe(state=>{
    treeGyroStatus.textContent=state.message
    treeGyroToggle.disabled=state.pending
    treeGyroToggle.textContent=state.listening?'Disable Sensors':state.pending?'Requesting…':'Enable Sensors'
    treeGyroCenter.disabled=!state.canRecenter
  })
  updates.push(()=>{treeGyro.hidden=p.mode!=='gyro'})
  range(motion,'tiltGain',()=>p.mode==='gyro')
  range(motion,'shakeGain',()=>p.mode==='gyro')
  const timed=()=>!['rest','gyro','gravityPose','treadmill'].includes(p.mode)
  range(motion,'speed',timed)
  range(motion,'amplitude',timed)
  range(motion,'freq',()=>timed()&&!torsoClips[p.mode])
  range(motion,'sway',()=>['walk','run','jump','heels','treadmill','stairs','lunge','hips','circle','dance'].includes(p.mode))
  range(motion,'heelHeight',()=>p.mode==='heels')
  range(motion,'beltSpeed',()=>p.mode==='treadmill')
  range(motion,'poseAngle',()=>p.mode==='gravityPose')
  more(motion,'Motion settings','motion','mode')

  const physics=branch(root,'physics','Physics',{symbol:'activity',open:true,
    value:()=>!p.personPhysics?'Frozen':p.engine==='physx'?'PhysX':'Volume',
    on:()=>p.personPhysics,set:personPhysics=>panels.mirror({personPhysics})})
  const joints=branch(physics,'joint','Joints',{visible:()=>!magic()})
  for(const key of ['spring','damper','mass','targetRotationX','targetRotationY'])range(joints,'BreastControl-'+key)
  more(joints,'Joint settings','physics','BreastControl-spring')
  const softId=()=>magic()?'tm-on':'BreastPhysicsMesh-on'
  const soft=branch(physics,'soft','Soft Physics',{on:()=>$(softId()).checked,set:on=>send(softId(),on)})
  for(const key of ['softVerticesCombinedSpring','softVerticesCombinedDamper','softVerticesMass']){
    range(soft,'BreastPhysicsMesh-'+key,()=>!magic())
  }
  field(soft,'BreastPhysicsMesh-allowSelfCollision','Self collision',()=>!magic())
  for(const key of ['fatK','fatD'])range(soft,'tm-'+key,magic)
  more(soft,'Soft & zone settings','physics',softId)
  const solver=branch(physics,'solver','Solver')
  field(solver,'engine','Engine')
  field(solver,'milkLock','Lock physics')
  field(solver,'tm-enabled','TittyMagic')
  more(solver,'Physics settings','physics','engine')
  function sync(){
    for(const update of updates)update()
    foldLabel()
  }
  return {root,fold,sync}
}
