import {samSurface} from './samSurface.js'
import {loadSamMaps} from './samMaps.js'
import {samShader,samMapDefaults} from './samShader.js'
import {createHSSkin} from './hsSkin.js'

export function createSamAppearance(renderer,canvas){
  let request,asset,skin,owner,surface,style,oilUV
  const data=canvas.dataset
  function status(state,label){
    data.mapStatus=state
    const target=document.getElementById('mapStatus')
    if(target)target.textContent=label
  }
  function release(){
    skin?.dispose();asset?.dispose()
    skin=asset=null
    style=undefined
    delete data.resolution;delete data.mapCount;delete data.veinStyle;delete data.oil
  }
  function loadOil(oil){
    return oil.loading??=oil.load().catch(error=>{
      oil.error=error
      console.error(error)
    }).finally(()=>{oil.loading=null})
  }
  function start(quality){
    const current=request={quality}
    status('loading','Loading maps')
    loadSamMaps(renderer,quality).then(async loaded=>{
      // Keep the existing coat visible while the replacement maps decode.
      if(request===current&&loaded.oil&&Number(data.oil)>0)await loadOil(loaded.oil)
      if(request!==current){loaded.dispose();return}
      release()
      asset=loaded
      skin=createHSSkin(renderer,samShader(asset))
      data.mapCount=String(Object.keys(asset.textures).length)
      data.resolution=String(asset.resolution)
      status('ready',asset.resolution/1024+'K · Original skin')
    }).catch(error=>{
      if(request!==current)return
      console.error(error)
      status('error',skin?'Keeping previous quality':'Map load failed')
    })
  }
  function prepareOil(strength){
    const {oil,resolution}=asset
    if(!oil)return
    let value='0'
    if(strength>0){
      if(oil.texture)value=String(strength)
      else if(oil.error)value='error'
      else{
        value='loading'
        loadOil(oil)
      }
    }else oil.error=null
    if(data.oil===value)return
    data.oil=value
    if(data.mapStatus!=='ready')return
    const label=value==='loading'?'Loading oil':value==='error'?'Oil load failed':strength>0?'Geoshell · Oil':'Original skin'
    status('ready',resolution/1024+'K · '+label)
  }
  function prepare(mesh,camera,p,view,quality){
    if(request?.quality!==quality)start(quality)
    if(!skin)return
    prepareOil(p.samOil)
    const selected=p.samVeinStyle??samMapDefaults.samVeinStyle
    if(style!==selected){
      style=selected
      const current=asset
      current.selectVeinStyle(selected).then(applied=>{
        if(applied&&asset===current&&style===selected)data.veinStyle=String(selected)
      }).catch(error=>{
        if(asset!==current||style!==selected)return
        console.error(error)
        status('error','Vein pattern load failed')
      })
    }
    if(owner!==view||oilUV!==asset.oil?.uv){
      surface?.dispose()
      oilUV=asset.oil?.uv
      owner=view;surface=samSurface(view,oilUV)
    }
    mesh.geometry=surface.follow()
    const levels=skin.prepare(mesh,camera,p)
    view.caps.material.color.setHex(0xba8c77).multiplyScalar(.72)
    return levels
  }
  function dispose(){
    request=null;release()
    surface?.dispose()
    owner=surface=oilUV=null
    delete data.mapStatus
  }
  return {prepare,dispose}
}
