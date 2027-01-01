import * as T from 'three'
import {aofieLights as source} from './aofieLightsData.js'

// The local VaM SkyMuseum probe (z_cor) stores irradiance as RGB polynomial
// coefficients. Rotate it out of scene space, including the X reflection,
// then express it in the nine basis functions used by Three's LightProbe.
const sky=[
  [.393244475,.319184422,.285258859],[.122022554,.147812665,.175063565],
  [-.167842939,-.182898909,-.185685277],[.262401283,.257857054,.248489127],
  [.041056905,.092726476,.135245174],[-.060619306,-.093383968,-.122167125],
  [.002323296,.002527983,.000467439],[-.051753964,-.052891478,-.049420435],
  [.102849938,.080768719,.063543215]
].map(c=>new T.Vector3(...c))
const rad=Math.PI/180
// Retain the front key and side light first on sampler-limited GPUs.
const priority=['InvisibleLight#3','InvisibleLight#5','InvisibleLight#4','FrontLightRightish','InvisibleLight']
function rotateSky(probe,yaw){
  const a=source.control.rotation[1]*rad+yaw,c=Math.cos(a),s=Math.sin(a)
  const out=probe.sh.coefficients
  // Original sky coordinates x'=-c*x+s*z, z'=s*x+c*z.
  out[0].copy(sky[0])
  out[1].copy(sky[1])
  out[2].copy(sky[2]).multiplyScalar(c).addScaledVector(sky[3],s)
  out[3].copy(sky[3]).multiplyScalar(-c).addScaledVector(sky[2],s)
  out[4].copy(sky[4]).multiplyScalar(-c).addScaledVector(sky[5],s)
  out[5].copy(sky[5]).multiplyScalar(c).addScaledVector(sky[4],s)
  out[6].copy(sky[6]).multiplyScalar((3*c*c-1)/2).addScaledVector(sky[7],s*c/2).addScaledVector(sky[8],s*s/2)
  out[7].copy(sky[7]).multiplyScalar(s*s-c*c).addScaledVector(sky[6],6*s*c).addScaledVector(sky[8],-2*s*c)
  out[8].copy(sky[8]).multiplyScalar((1+c*c)/2).addScaledVector(sky[6],1.5*s*s).addScaledVector(sky[7],-s*c/2)
  const basis=[.886227,1.023328,1.023328,1.023328,.858086,.858086,.247708,.858086,.429043]
  for(let i=0;i<9;i++)out[i].multiplyScalar(Math.PI/basis[i])
}

// World-fixed lights. The camera, torso and arms move independently of the rig.
// Unity's legacy radial table is approximated by matching Three's distance
// falloff over the working volume of the figure. Distances here are in cm.
export function sceneLights(scene){
  const group=new T.Group()
  group.name='Lox · AofieScene'
  const ambient=new T.AmbientLight(new T.Color().fromArray(source.ambient).convertSRGBToLinear())
  const probe=new T.LightProbe()
  group.add(ambient,probe)
  const lamps=source.spots.map(record=>{
    const light=new T.SpotLight(0xffffff,1,record.range,record.angle*rad/2,.48,1.4)
    light.name=record.id
    light.shadow.camera.near=25
    light.shadow.mapSize.set(512,512)
    light.shadow.bias=-.002
    light.shadow.intensity=.2
    const color=new T.Color().fromArray(record.color).multiplyScalar(record.intensity).convertSRGBToLinear()
    group.add(light,light.target)
    const rank=priority.indexOf(record.id)
    return {light,record,color,rank:rank<0?Infinity:rank}
  })
  const warm=new T.Color(0xffd2ab),cool=new T.Color(0xbedaff),tint=new T.Color()
  group.visible=false
  scene.add(group)
  let lastYaw
  function update(p,shadowCount=0){
    const on=group.visible=p.lightRig==='aofie'
    if(!on)return false
    const full=p.region==='full',scale=full?p.stature/185:1
    // Full stands on the rig floor. Register the cropped study at the
    // chest joint of the saved pose, independent of the display cuts.
    const height=full?130.85:125.164,z=full?0:1.482
    const yaw=group.rotation.y=p.azimuth*rad
    if(lastYaw!==yaw){rotateSky(probe,yaw);lastYaw=yaw}
    const key=p.keyLight*.01,fill=p.fillLight*.01
    ambient.intensity=Math.PI*fill
    probe.intensity=source.skyIntensity*fill
    tint.setScalar(1).lerp(p.warmth>=0?warm:cool,Math.abs(p.warmth)*.01)
    for(const {light,record:r,color,rank} of lamps){
      light.position.set(r.position[0],r.position[1]-height,r.position[2]-z).multiplyScalar(scale)
      light.target.position.fromArray(r.direction).multiplyScalar(100*scale).add(light.position)
      light.distance=r.range*scale
      light.castShadow=r.shadows&&rank<shadowCount
      light.color.copy(color).multiply(tint)
      const gain=r.position[2]>50?key:fill
      light.intensity=gain*Math.PI*Math.pow(.28*light.distance,light.decay)/(1+25*.28**2)
    }
    return true
  }
  return {group,update}
}

// The torso's display and diffusion passes use the same Three light uniforms
// as the skinned clothing. The original studio path stays intact with no spots.
export function lightUniforms(){
  return T.UniformsUtils.clone(T.UniformsLib.lights)
}
export const spotVertexPars=`
  #if NUM_SPOT_LIGHT_COORDS > 0
    uniform mat4 spotLightMatrix[NUM_SPOT_LIGHT_COORDS];
    varying vec4 vSpotLightCoord[NUM_SPOT_LIGHT_COORDS];
  #endif
`
export const spotVertex=`
  #if NUM_SPOT_LIGHT_COORDS > 0
    vec4 world=modelMatrix*vec4(position,1.);
    for(int i=0;i<NUM_SPOT_LIGHT_COORDS;i++)vSpotLightCoord[i]=spotLightMatrix[i]*world;
  #endif
`
export const sceneLightShader=`
  #include <common>
  #include <lights_pars_begin>
  #if NUM_SPOT_LIGHTS > 0
    #include <packing>
    #include <shadowmap_pars_fragment>
    void sceneTerms(vec3 eye,vec3 nd,vec3 ns,float exponent,vec3 wrap,out vec3 baseLight,out vec3 glossLight){
      vec3 env=ambientLightColor;
      #ifdef USE_LIGHT_PROBES
        env+=getLightProbeIrradiance(lightProbe,ns);
      #endif
      baseLight=abs(env)*RECIPROCAL_PI;
      glossLight=vec3(0.);
      vec3 viewDir=normalize(eye);
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
        {
          IncidentLight light;
          getSpotLightInfo(spotLights[ i ],-eye,light);
          #if defined(USE_SHADOWMAP) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS
            SpotLightShadow s=spotLightShadows[ i ];
            if(light.visible&&receiveShadow)light.color*=getShadow(spotShadowMap[ i ],s.shadowMapSize,
              s.shadowIntensity,s.shadowBias,s.shadowRadius,vSpotLightCoord[ i ]);
          #endif
          float nl=saturate(dot(nd,light.direction));
          vec3 diffuse=2.*(1.-wrap)*mix(wrap,vec3(1.),nl)*pow2(.5+.5*nl);
          float nh=saturate(dot(ns,normalize(light.direction+viewDir)));
          float shine=(exponent+2.)*(.25*RECIPROCAL_PI)*pow(nh,exponent)*saturate(10.*nl);
          baseLight+=light.color*RECIPROCAL_PI*diffuse;
          glossLight+=light.color*RECIPROCAL_PI*shine;
        }
      }
      #pragma unroll_loop_end
    }
    vec3 sceneSurface(vec3 eye,vec3 nd,vec3 ns,vec3 base,vec3 spec,float exponent,vec3 wrap){
      vec3 diffuse,gloss;
      sceneTerms(eye,nd,ns,exponent,wrap,diffuse,gloss);
      return base*diffuse+spec*gloss;
    }
  #endif
`
