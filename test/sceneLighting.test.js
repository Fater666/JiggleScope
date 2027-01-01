import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {aofieLights} from '../src/aofieLightsData.js'
import {lights} from '../src/stage.js'
import {initial,aofieStart} from '../src/settings.js'
import {sceneLightDefaults} from '../src/appearance.js'
import {parameterDefault} from '../src/parameterDefaults.js'
import {configurationLink,readConfiguration} from '../src/share.js'

const preset={...aofieStart,...sceneLightDefaults,lightRig:'aofie',mode:'rest',region:'full',stature:185}
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' / '+y)
function fixture(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const renderer={shadowMap:{},capabilities:{maxTextures:16}}
  const apply=lights(scene,renderer)
  const uniforms={lightColor:{value:new T.Vector3()},lightDir:{value:new T.Vector3()},ambient:{value:0}}
  return p=>{
    apply(p,uniforms,camera)
    const all=[]
    scene.updateMatrixWorld(true)
    scene.traverseVisible(node=>{if(node.isLight)all.push(node)})
    return {spots:all.filter(l=>l.isSpotLight),directions:all.filter(l=>l.isDirectionalLight),
      sky:all.find(l=>l.isLightProbe),ambient:all.find(l=>l.isAmbientLight),shadow:renderer.shadowMap.enabled}
  }
}

test('AofieScene replaces the studio lamps and keeps each controller in stage space',()=>{
  const show=fixture()
  const {spots,directions,sky,ambient}=show(preset)
  assert.equal(spots.length,6)
  assert.equal(directions.length,0)
  assert.equal(spots.filter(l=>l.castShadow).length,5)
  assert.equal(sky.intensity,aofieLights.skyIntensity)
  close(ambient.intensity,Math.PI)
  assert.equal(new Set(spots.map(l=>l.position.toArray().join())).size,6)
  const front=spots.find(l=>l.name==='InvisibleLight#3')
  close(front.position.x,9.816521)
  close(front.position.y,166.612708-130.85)
  close(front.position.z,124.778149)
  close(front.angle*360/Math.PI,101.681)
  close(front.distance,208.7889)
  const rim=spots.find(l=>l.name==='InvisibleLight#2')
  assert.equal(rim.castShadow,false)
  const inward=rim.target.position.clone().sub(rim.position).normalize()
  close(inward.x,-.957744978)
  close(inward.z,.287390104)
  const power=front.intensity
  show({...preset,azimuth:90,keyLight:50})
  const world=front.getWorldPosition(new T.Vector3())
  close(world.x,124.778149)
  close(world.z,-9.816521)
  close(front.intensity,power/2)
  const native=show({...preset,region:'breasts',finish:'samSkin'})
  assert.equal(native.spots.length,6)
  assert.equal(native.spots.filter(s=>s.castShadow).length,2)
  close(front.position.y,166.612708-125.164)
  const studio=show(initial)
  assert.equal(studio.spots.length,0)
  assert.equal(studio.directions.length,2)
  assert.equal(studio.sky,undefined)
  assert.equal(studio.shadow,false)
})

test('probe follows the light group and its gain is independent of direct light',()=>{
  const show=fixture(),n=new T.Vector3(.2,.5,.8).normalize()
  const {sky,spots}=show(preset)
  const v=sky.sh.getIrradianceAt(n,new T.Vector3())
  const gain=spots[0].intensity
  show({...preset,fillLight:45,azimuth:42})
  close(sky.intensity,.45*aofieLights.skyIntensity)
  close(spots[0].intensity,gain)
  n.applyAxisAngle(new T.Vector3(0,1,0),42*Math.PI/180)
  close(v.distanceTo(sky.sh.getIrradianceAt(n,new T.Vector3())),0)
})

test('lighting links preserve edits and reset to the selected setup',()=>{
  const p={...preset,azimuth:-77,fillLight:55,keyLight:120,warmth:-10}
  const restored=readConfiguration(new URL(configurationLink(p,'file:///studio.html')).hash)
  assert.equal(restored.lightRig,'aofie')
  for(const [key,value] of Object.entries(sceneLightDefaults)){
    assert.equal(restored[key],p[key])
    assert.equal(parameterDefault(restored,key),value)
  }
  assert.equal(readConfiguration('#jl=1').lightRig,'studio')
  assert.equal(readConfiguration('#jl=1&lightRig=unknown'),null)
})
