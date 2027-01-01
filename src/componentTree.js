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
export function componentTree(p,panels,{show,icon,slider}){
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
    fold.textContent=rows.some(r=>r.open&&!r.item.hidden)?'全部收起':'全部展开'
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
        toggle.title=(on()?'关闭':'开启')+label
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
  const skin=branch(root,'skin','皮肤',{symbol:'layers',open:true,value:()=>name('finish'),
    on:mapped,set:on=>send('finish',on?'samSkin':'hs')})
  field(skin,'finish','材质',()=>!mapped())
  if($('samOil')){
    const status=$('mapStatus')
    function oilLabel(){
      const label=status.textContent.split(' · ').pop()
      return p.samOil&&(label==='精油加载中'||label==='精油载入失败')?label:'Geoshell'
    }
    const oil=branch(skin,'oil','精油',{open:true,value:oilLabel,visible:mapped,...layer('samOil',75)})
    range(oil,'samOil')
    const summary=skin.querySelector('#nodeLabel-oil .treeValue')
    new MutationObserver(()=>{summary.textContent=oilLabel()}).observe(status,{childList:true})
  }
  const veins=branch(skin,'veins','青筋',{visible:mapped,value:()=>name('samVeinStyle'),...layer('samVeins',samMapDefaults.samVeins)})
  field(veins,'samVeinStyle','纹路')
  range(veins,'samVeins')
  const maps=branch(skin,'maps','贴图与散射',{visible:()=>mapped()||p.finish==='hs'})
  range(maps,'samGloss',mapped)
  for(const [id,label] of [['samNormals','法线贴图'],['samDecal','躯干贴花'],['samMask','分区对照']])field(maps,id,label,mapped)
  range(maps,'hsIntensity')
  range(maps,'hsRadius')

  const cloth=branch(root,'cloth','服装',{symbol:'shirt',value:()=>outfits[p.garment]?.name,
    on:()=>p.cloth,set:panels.toggleCloth})
  field(cloth,'garment','上衣')
  field(cloth,'tint','颜色',()=>p.cloth)
  field(cloth,'clothSolver','布料求解器',()=>p.cloth)
  for(const key of ['support','compression'])range(cloth,key,()=>p.cloth&&p.engine!=='physx')
  field(cloth,'pasties','胸贴',()=>!$('pasties').closest('.patchRow').hidden)
  more(cloth,'服装设置','clothes','garment')

  const shape=branch(root,'shape','体型',{symbol:'body',value:()=>p.breastSize+'%'})
  range(shape,'breastSize')
  for(const key of ['samShape','samFat'])range(shape,key,()=>p.figure==='sam')
  for(const key of ['sag','fullness','spacing'])range(shape,key,()=>p.engine!=='physx')
  more(shape,'体型设置','body','breastSize')

  // Muting motion switches to the neutral pose without pausing physics or
  // resetting the edited frequency as a fresh action selection would.
  const moving=()=>p.mode!=='rest'
  const motionKey=()=>p.figure+'/mode'
  updates.push(()=>{if(moving())memory.set(motionKey(),p.mode)})
  const motion=branch(root,'motion','动作',{symbol:'walk',value:()=>name('mode'),on:moving,
    set:on=>panels.mirror({mode:on?memory.get(motionKey())??'walk':'rest'})})
  field(motion,'mode','动作类型')
  const timed=()=>!['rest','manual','gyro','gravityPose','sit','treadmill'].includes(p.mode)
  range(motion,'speed',timed)
  range(motion,'amplitude',()=>timed()||p.mode==='sit')
  range(motion,'freq',()=>timed()&&!torsoClips[p.mode])
  range(motion,'sway',()=>['walk','run','jump','heels','treadmill','stairs','lunge','hips','circle','dance'].includes(p.mode))
  range(motion,'heelHeight',()=>p.mode==='heels')
  range(motion,'beltSpeed',()=>p.mode==='treadmill')
  range(motion,'poseAngle',()=>p.mode==='gravityPose')
  more(motion,'动作设置','motion','mode')

  const physics=branch(root,'physics','物理',{symbol:'activity',open:true,
    value:()=>!p.personPhysics?'已冻结':p.engine==='physx'?'PhysX':'体积保持',
    on:()=>p.personPhysics,set:personPhysics=>panels.mirror({personPhysics})})
  const joints=branch(physics,'joint','关节',{visible:()=>!magic()})
  for(const key of ['spring','damper','mass','targetRotationX','targetRotationY'])range(joints,'BreastControl-'+key)
  more(joints,'关节设置','physics','BreastControl-spring')
  const softId=()=>magic()?'tm-on':'BreastPhysicsMesh-on'
  const soft=branch(physics,'soft','软体物理',{on:()=>$(softId()).checked,set:on=>send(softId(),on)})
  for(const key of ['softVerticesCombinedSpring','softVerticesCombinedDamper','softVerticesMass']){
    range(soft,'BreastPhysicsMesh-'+key,()=>!magic())
  }
  field(soft,'BreastPhysicsMesh-allowSelfCollision','自碰撞',()=>!magic())
  for(const key of ['fatK','fatD'])range(soft,'tm-'+key,magic)
  more(soft,'软体与分区设置','physics',softId)
  const solver=branch(physics,'solver','求解器')
  field(solver,'engine','算法')
  field(solver,'milkLock','锁定物理')
  field(solver,'tm-enabled','TittyMagic')
  more(solver,'物理设置','physics','engine')
  function sync(){
    for(const update of updates)update()
    foldLabel()
  }
  return {root,fold,sync}
}
