import {hsDefaults} from './hsSkin.js'
import {samMapDefaults} from './samShader.js'
import {milkStudy,usesVam} from './settings.js'
import {personDefaults} from './vamParameters.js'
import {wear} from './wardrobe.js'
import {motionFields} from './performance.js'

// The active Person is always the live profile. Keep only the other torsos'
// editable components here, leaving the playback clock, lights and camera in the scene.
export function createPersonComponents(){
  const defaults={...milkStudy,...hsDefaults,...samMapDefaults,mode:'walk',finish:'samSkin',fit:0,peeled:0}
  wear(defaults,'sport')
  const fields=[
    'finish',...Object.keys(hsDefaults),...Object.keys(samMapDefaults),
    ...motionFields,'tiltGain','shakeGain',
    'breastSize','sag','fullness','size','depth','roundness','spacing','height','asym',
    'samShape','samFat','samImprint',
    'cloth','garment','clothSolver','tint','support','compression','taut','folds','slipRate','pull','fit',
    'pasties','patchSize','patchTint','peeled'
  ]
  const appearance=p=>Object.fromEntries(fields.map(k=>[k,p[k]??defaults[k]]))
  const saved=new Map()
  let borrowed=false

  function remember(p){
    if(usesVam(p)){
      const {figure,personPhysics,BreastControl,BreastPhysicsMesh,geometry,TittyMagic}=p
      // Switching under the physics lock temporarily borrows another person's
      // solver inputs. Keep this person's own settings for their next visit.
      const physics=borrowed&&p.milkLock?saved.get(figure)?.physics:
        structuredClone({personPhysics,BreastControl,BreastPhysicsMesh,geometry,TittyMagic})
      saved.set(figure,{values:appearance(p),physics})
    }
    borrowed=false
  }

  function switchTo(p,selection){
    const next={...p,...selection}
    if(usesVam(next)&&usesVam(p)&&next.figure===p.figure)return false
    remember(p)
    if(!usesVam(next))return false
    const entry=saved.get(next.figure)
    // On first entering a torso from a full-body outfit or grid, preserve the
    // scene's own settings. Fresh figure selections get the dressed defaults.
    if(!entry&&next.figure===p.figure)return false
    Object.assign(p,entry?.values??appearance(defaults))
    borrowed=!!p.milkLock
    if(!borrowed){
      const physics=entry?.physics??{...personDefaults(next.figure,true),personPhysics:true,TittyMagic:defaults.TittyMagic}
      Object.assign(p,structuredClone(physics))
    }
    return true
  }
  return {remember,switchTo,sync(p){if(!p.milkLock)borrowed=false}}
}
