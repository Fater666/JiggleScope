import * as T from 'three'
import {clamp} from './physics.js'
import {sceneLights} from './sceneLighting.js'

export function lights(scene,renderer){
  const sky=new T.HemisphereLight(0xffffff,0x7ca5c6,2.1)
  const key=new T.DirectionalLight(0xffffff,1.9)
  const rim=new T.DirectionalLight(0x87cbff,1.1)
  rim.position.set(1,.45,-1)
  renderer.shadowMap.type=T.PCFSoftShadowMap
  scene.add(key,key.target,sky,rim)
  const rig=sceneLights(scene)
  const warm=new T.Color(0xffd2ab),cool=new T.Color(0xbedaff)
  return (p,uniforms,camera)=>{
    const theta=p.azimuth*Math.PI/180
    sky.intensity=2.1*p.fillLight/100
    key.intensity=1.9*p.keyLight/100
    rim.intensity=p.fillLight*.009
    const soft=p.shadows==='soft'&&p.lightRig==='aofie'
    // Sam uses 13 skin maps and a scattering buffer in the compose pass.
    const slots=p.finish==='samSkin'?Math.max(0,renderer.capabilities.maxTextures-14):5
    const imported=rig.update(p,soft?slots:0)
    sky.visible=key.visible=rim.visible=!imported
    renderer.shadowMap.enabled=soft
    key.target.position.y=0
    key.position.set(Math.sin(theta),.88,Math.cos(theta)).multiplyScalar(305)
    key.color.setScalar(1).lerp(p.warmth>=0?warm:cool,clamp(Math.abs(p.warmth)*.01,0,1))
    uniforms.lightDir.value.copy(key.position).transformDirection(camera.matrixWorldInverse)
    uniforms.lightColor.value.set(key.color.r,key.color.g,key.color.b).multiplyScalar(p.keyLight*.01)
    uniforms.ambient.value=p.fillLight*.01
    return imported
  }
}
