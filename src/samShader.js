import * as T from 'three'
import {sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'

export const samMapDefaults={samGloss:.5494199,samOil:0,samVeins:30,samVeinStyle:8,samDecal:true,samNormals:true,samMask:false}
export const samOilMax=100
export const samVeinMax=100
export const samVeinStyles=12

// Scene's gloss control drives four separate saved VaM parameters. Keep the
// serialized float values at the default even when interpolation rounds.
export function samLighting(profile,t=profile.glossControl){
  const values={...profile.params}
  if(t!==profile.glossControl)for(const [key,[a,b]] of Object.entries(profile.linked)){
    values[key]=a+(b-a)*Math.max(0,Math.min(1,t))
  }
  return values
}

const vertex=`
  ${spotVertexPars}
  attribute vec3 atlas;
  varying vec3 tex,eye,nView;
  varying vec2 coatUV;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    tex=atlas;coatUV=uv;eye=-p.xyz;nView=normalMatrix*normal;
    ${spotVertex}
    gl_Position=projectionMatrix*p;
  }`
const illumination=`
  ${sceneLightShader}
  varying vec3 tex,eye,nView;
  uniform sampler2D torsoD,limbsD,decal,veins,torsoN,limbsN,torsoS,limbsS,torsoG,limbsG;
  uniform sampler2D torsoMask,limbsMask;
  uniform vec3 key,skinTint,specTint,subTint;
  uniform float mainPower,fillPower,specPower,diffOffset,diffBump,specBump;
  uniform float glossPower,specOffset,fresnel,glossOffset,veinStrength;
  uniform bool freckles,bumps,skinBumps;

  vec3 mappedNormal(vec3 n,vec3 dx,vec3 dy,vec2 du,vec2 dv,vec4 nm){
    vec2 xy=2.*vec2(nm.r*nm.a,nm.g)-1.;
    vec3 xperp=cross(dy,n),yperp=cross(n,dx);
    vec3 t=xperp*du.x+yperp*dv.x,b=xperp*du.y+yperp*dv.y;
    float inv=inversesqrt(max(1.e-18,max(dot(t,t),dot(b,b))));
    return (t*xy.x+b*xy.y)*inv+n*sqrt(max(0.,1.-dot(xy,xy)));
  }

  float specularPower(vec3 ns,vec3 v,float intensity,float edge){
    float q=1.-clamp(dot(ns,v),0.,1.);
    float f=.05+.95*mix(mix(1.,q,edge),mix(q,q*q*q,edge),edge);
    float power=intensity*f;
    return mix(sqrt(power),power,.922444);
  }

  vec3 shade(out vec3 diffusion,out vec4 vessels){
    vec3 n=normalize(nView)*(gl_FrontFacing?1.:-1.);
    vec3 v=normalize(eye),l=normalize(mat3(viewMatrix)*key);
    vec3 h=normalize(l+v),fill=normalize(vec3(-.73,.38,.5));
    vec3 dx=dFdx(-eye),dy=dFdy(-eye);
    vec2 uv=tex.xy,du=dFdx(uv),dv=dFdy(uv);
    diffusion=vec3(0.);
    // The original skin maps cover the whole surface. The scene's fixed tank
    // top is no longer drawn, so no fabric patch masks the chest.
    bool arm=tex.z>.5;
    vec3 albedo=arm?textureGrad(limbsD,uv,du,dv).rgb:textureGrad(torsoD,uv,du,dv).rgb;
    albedo=clamp(albedo+diffOffset,0.,1.)*skinTint;
    // Keep the fine branches out of the blur. Both layers use the same light.
    vessels=vec4(0.);
    if(!arm&&veinStrength>0.){
      vessels=textureGrad(veins,uv,du,dv);
      if(vessels.a>0.){
        vessels.rgb=min(vessels.rgb/vessels.a,vec3(1.));
        vessels=sRGBTransferEOTF(vessels);
      }
    }
    if(freckles&&!arm){
      vec4 marks=textureGrad(decal,uv,du,dv);
      albedo=mix(albedo,marks.rgb,marks.a);
      vessels.a*=1.-marks.a;
    }
    vec3 nd=n,ns=n;
    if(skinBumps){
      vec4 nm=arm?textureGrad(limbsN,uv,du,dv):textureGrad(torsoN,uv,du,dv);
      vec3 mapped=mappedNormal(n,dx,dy,du,dv,nm);
      nd=normalize(mix(n,mapped,diffBump));
      ns=normalize(mix(n,mapped,specBump));
    }
    vec3 spec=arm?textureGrad(limbsS,uv,du,dv).rgb:textureGrad(torsoS,uv,du,dv).rgb;
    float g=arm?textureGrad(limbsG,uv,du,dv).r:textureGrad(torsoG,uv,du,dv).r;
    g=1.-clamp(g+glossOffset,0.,1.);
    float exponent=exp2(mix(glossPower,1.,g*g));
    spec=clamp(spec+specOffset,0.,1.)*specTint*specularPower(ns,v,specPower,fresnel);
    #if NUM_SPOT_LIGHTS > 0
    vec3 diffuseLight,glossLight;
    sceneTerms(eye,nd,ns,exponent,.5*subTint,diffuseLight,glossLight);
    vec3 direct=albedo*diffuseLight+spec*glossLight;
    vessels.rgb=vessels.rgb*diffuseLight+spec*glossLight;
    #else
    float nl=dot(nd,l);
    spec*=(exponent+2.)*.07957747*pow(clamp(dot(ns,h),0.,1.),exponent)*clamp(nl*10.,0.,1.);
    float ambient=.135+fillPower*(.092+.22*smoothstep(-.85,1.,dot(nd,fill)));
    float light=ambient+.64*mainPower*smoothstep(-.33,1.,nl);
    vec3 direct=albedo*light+mainPower*spec;
    vessels.rgb=vessels.rgb*light+mainPower*spec;
    #endif
    vec3 channel=arm?textureGrad(limbsMask,uv,du,dv).rgb:textureGrad(torsoMask,uv,du,dv).rgb;
    diffusion=channel*subTint;
    return direct;
  }`
const maskFragment=illumination+`
  uniform vec3 scatter;
  void main(){
    vec3 diffusion;
    vec4 unused;
    vec3 direct=shade(diffusion,unused);
    gl_FragColor=vec4(direct*scatter*diffusion,1.);
  }`
const composeFragment=illumination+`
  uniform sampler2D scatterMap;
  uniform vec2 pixel;
  uniform float intensity;
  varying vec2 coatUV;
  uniform sampler2D oilNormal;
  uniform float oilAlpha,oilExponent,oilPower,oilFresnel,oilSpecBump,oilDiffuseBump;

  // The Oily shell has black diffuse, white specular and no alpha map.
  // Composite its reflection after diffusion, on the skin's own depth.
  vec3 oilReflection(){
    vec3 n=normalize(nView)*(gl_FrontFacing?1.:-1.),v=normalize(eye);
    vec3 nd=n,ns=n;
    if(bumps){
      vec2 du=dFdx(coatUV),dv=dFdy(coatUV);
      vec4 nm=textureGrad(oilNormal,coatUV,du,dv);
      vec3 mapped=mappedNormal(n,dFdx(-eye),dFdy(-eye),du,dv,nm);
      ns=normalize(mix(n,mapped,oilSpecBump));
      nd=normalize(mix(n,mapped,oilDiffuseBump));
    }
    vec3 reflection;
    #if NUM_SPOT_LIGHTS > 0
      vec3 unused;
      sceneTerms(eye,nd,ns,oilExponent,vec3(0.),unused,reflection);
    #else
      // The studio's white key has intensity 1.9 at 100%. Include its
      // cooler rim as well, with both lights in camera space.
      reflection=vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        for(int i=0;i<NUM_DIR_LIGHTS;i++){
          vec3 l=directionalLights[i].direction;
          float nh=saturate(dot(ns,normalize(l+v)));
          float shine=(oilExponent+2.)*.07957747*pow(nh,oilExponent)*saturate(dot(nd,l)*10.);
          reflection+=directionalLights[i].color*(shine/1.9);
        }
      #endif
    #endif
    return reflection*specularPower(ns,v,oilPower,oilFresnel);
  }
  void main(){
    vec3 diffusion;
    vec4 vessels;
    vec3 direct=shade(diffusion,vessels);
    vec3 bloom=texture2D(scatterMap,gl_FragCoord.xy*pixel).rgb;
    vec3 lit=direct+diffusion.r*intensity*bloom;
    if(vessels.a>0.){
      // Scale the authored Transp25 alpha in sRGB, retaining its soft edges.
      vec3 skin=sRGBTransferOETF(vec4(clamp(lit,0.,1.),1.)).rgb;
      vec3 pigment=sRGBTransferOETF(clamp(vessels,0.,1.)).rgb;
      lit=sRGBTransferEOTF(vec4(mix(skin,pigment,vessels.a*veinStrength),1.)).rgb;
    }
    if(oilAlpha>0.)lit=mix(lit,oilReflection(),oilAlpha);
    gl_FragColor=vec4(lit,1.);
    #include <colorspace_fragment>
  }`

export function samShader({textures,profile,oil,hasNormals=true}){
  const p=profile.params,vec=a=>new T.Vector3().fromArray(a)
  const values={...textures,
    skinTint:vec(p['Skin Color']),specTint:vec(p['Specular Color']),subTint:vec(p['Subsurface Color']),
    specPower:p['Specular Intensity'],diffOffset:p['Diffuse Texture Offset'],
    diffBump:p['Diffuse Bumpiness'],specBump:p['Specular Bumpiness'],
    veinStrength:0,freckles:true,bumps:true,skinBumps:hasNormals,specOffset:0,glossOffset:0,fresnel:0,glossPower:0,
    torsoMask:textures.mask,limbsMask:textures.mask,oilNormal:null,oilAlpha:0,
    oilExponent:0,oilPower:0,oilFresnel:0,oilSpecBump:0,oilDiffuseBump:0}
  const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
  let last
  function apply({samDecal=true,samNormals=true,samMask=false,samGloss=profile.glossControl,samVeins=samMapDefaults.samVeins,samOil=0}){
    uniforms.freckles.value=samDecal;uniforms.bumps.value=samNormals;uniforms.skinBumps.value=hasNormals&&samNormals
    // Swap mask inputs instead of reserving three slots. Including oil and
    // the scatter buffer, the display pass still fits 14 texture units.
    uniforms.torsoMask.value=samMask?textures.torsoCompare:textures.mask
    uniforms.limbsMask.value=samMask?textures.limbsCompare:textures.mask
    uniforms.veinStrength.value=Math.max(0,Math.min(1,samVeins/samVeinMax))
    if(oil?.texture){
      const q=oil.params
      uniforms.oilNormal.value=oil.texture
      uniforms.oilAlpha.value=(1+q['Alpha Adjust'])*Math.max(0,Math.min(1,samOil/samOilMax))
      uniforms.oilExponent.value=2**q.Gloss
      uniforms.oilPower.value=q['Specular Intensity']
      uniforms.oilFresnel.value=q['Specular Fresnel']
      uniforms.oilSpecBump.value=q['Specular Bumpiness']
      uniforms.oilDiffuseBump.value=q['Diffuse Bumpiness']
    }
    if(last===samGloss)return
    last=samGloss
    const q=samLighting(profile,samGloss)
    uniforms.specOffset.value=q['Specular Texture Offset']
    uniforms.glossOffset.value=q['Gloss Texture Offset']
    uniforms.glossPower.value=q.Gloss
    uniforms.fresnel.value=q['Specular Fresnel']
  }
  return {vertex,maskFragment,composeFragment,uniforms,apply}
}
