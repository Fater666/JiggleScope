import {editNumber,rangePosition} from './parameterDefaults.js'
import {hsDefaults} from './hsSkin.js'
import {milkStudy,liftStudy,usesVam} from './settings.js'
import {samMapDefaults,samOilMax,samVeinMax,samVeinStyles} from './samShader.js'
import {wear} from './wardrobe.js'

export function physxStart(){
  if(globalThis.document?.documentElement.hasAttribute('data-luna'))return liftStudy('luna')
  if(globalThis.document?.documentElement.hasAttribute('data-milk')&&!new URLSearchParams(location.search).has('classic')){
    const profile={...liftStudy('aofie'),mode:'walk',engine:'lab',finish:globalThis.jiggleMaps?'samSkin':'hs'}
    wear(profile,'stocking')
    if(globalThis.jiggleMaps?.pasties){
      profile.pasties='kBlackHeart'
      profile.patchTint='#202020'
    }
    return profile
  }
  return {...milkStudy,mode:'frontPress',...(globalThis.jiggleMaps?{finish:'samSkin'}:{})}
}

export function skinPanel(p,resetControl,sync){
  const select=document.getElementById('finish'),wrapper=select.closest('.paramChoice')
  const marker=document.createComment('finish')
  wrapper.before(marker)
  const maps=!!globalThis.jiggleMaps
  const options=[new Option(maps?'Warm Matte · HS':'Skin · HS SSS','hs')]
  options[0].title='Screen-space subsurface scattering skin material'
  if(maps)options.push(new Option('Sam Skin · HS','samSkin'))
  for(const option of options)select.add(option,1)
  const box=document.createElement('div')
  box.id='skinStudy'
  box.innerHTML=`<div class="row"><label for="finish">Material</label></div>
    <details id="skinTune" hidden><summary><span>SSS Settings</span>${maps?'<span id="mapStatus" hidden>Loading maps</span>':''}</summary><div></div></details>`
  const home=box.firstElementChild,tune=box.querySelector('details')
  const summary=tune.querySelector('span'),status=tune.querySelector('#mapStatus')
  document.getElementById('solverInfo').before(box)
  const widgets=[],defaults={...hsDefaults,...samMapDefaults}
  function bind(row,el,label,out,max,step){
    const key=el.id
    const reset=resetControl(el,label,()=>{p[key]=defaults[key];sync()})
    if(out){
      row.firstChild.append(reset)
      editNumber(el,out)
    }else row.append(reset)
    el.oninput=e=>{e.stopPropagation();p[key]=el.type==='checkbox'?el.checked:+el.value;sync()}
    tune.querySelector('div').append(row)
    widgets.push({key,row,el,out,max,step,reset})
  }
  const sliders=[['hsIntensity','Intensity',1,.01],['hsRadius','Blur radius',6,.1]]
  if(maps){
    sliders.push(['samGloss','Gloss',1,.0000001])
    if(globalThis.jiggleMaps.oil)sliders.push(['samOil','Oil sheen',samOilMax,1])
    sliders.push(['samVeins','Vein opacity',samVeinMax,1])
  }
  for(const [key,title,max,step] of sliders){
    const row=document.createElement('div')
    if(key==='samVeins'){
      const choice=document.createElement('div')
      choice.className='row veinStyle'
      choice.innerHTML='<label for="samVeinStyle">Vein pattern</label><select id="samVeinStyle"></select>'
      const style=choice.querySelector('select')
      for(let i=1;i<=samVeinStyles;i++)style.add(new Option('SCAMP '+String(i).padStart(2,'0'),i))
      bind(choice,style,'Vein pattern')
    }
    const label=Object.hasOwn(hsDefaults,key)?'SSS '+title:title
    row.className='setting'
    row.innerHTML=`<div><label for="${key}">${title}</label><output id="val-${key}" for="${key}"></output></div>
      <input type="range" min="0" max="${max}" step="${step}" id="${key}" aria-label="${label}">`
    bind(row,row.querySelector('input'),label,row.querySelector('output'),max,step)
  }
  if(maps)for(const [key,title] of [['samDecal','Torso decal'],['samNormals','Normal map'],['samMask','Zone mask']]){
    const row=document.createElement('div')
    row.className='mapCheck'
    row.innerHTML=`<label><input type="checkbox" id="${key}">${title}</label>`
    if(key==='samMask')row.title='Compare subsurface scattering using the original plugin zone mask'
    bind(row,row.querySelector('input'),title)
  }
  return ()=>{
    const native=usesVam(p)
    if(native&&wrapper.parentNode!==home)home.append(wrapper)
    if(!native&&wrapper.parentNode===home)marker.after(wrapper)
    for(const option of options)option.hidden=option.disabled=box.hidden=!native
    if(!native&&(p.finish==='hs'||p.finish==='samSkin'))p.finish='ice'
    const mapped=maps&&p.finish==='samSkin'
    tune.hidden=!mapped&&p.finish!=='hs'
    if(status)status.hidden=!mapped
    summary.textContent=mapped?'Maps & SSS':'SSS Settings'
    for(const {key,row,el,out,max,step,reset} of widgets){
      const value=p[key]??defaults[key]
      row.hidden=!mapped&&Object.hasOwn(samMapDefaults,key)
      if(out){
        rangePosition(el,value,max)
        out.textContent=key==='samVeins'||key==='samOil'?value+'%':key==='samGloss'?String(value):value.toFixed(step===.01?2:1)
        el.setAttribute('aria-valuetext',out.textContent)
      }else if(el.type==='checkbox')el.checked=value
      else el.value=value
      reset.disabled=value===defaults[key]
    }
  }
}
