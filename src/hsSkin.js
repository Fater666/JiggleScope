import * as T from 'three'
import {sceneLights,lightUniforms,sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'

// Hunting-Succubus High Performance Subsurface Scattering Skin Beta, package 2.
// Independent screen-space adaptation for the matte teaching torso. The
// supplied default SSS map is uniformly white. No plugin code runs.
export const hsDefaults={hsIntensity:.25,hsRadius:2.5}
export const hsColor=0xe0a084
export function scatteringPlan(width,height,radius){
  const half=Math.max(1,Math.floor(height/2))
  const raw=Math.log2(half)+radius-8
  const count=Math.min(16,Math.max(1,Math.trunc(raw)))
  const levels=[]
  let w=Math.max(1,Math.floor(width/4)),h=Math.max(1,Math.floor(height/4))
  levels.push([w,h])
  for(let i=0;i<count&&(i===0||w>1||h>1);i++){
    w=Math.max(1,w>>1);h=Math.max(1,h>>1)
    levels.push([w,h])
  }
  return {levels,scale:Math.max(.05,.5+raw-Math.trunc(raw))}
}
const vertex=`
  ${spotVertexPars}
  varying vec3 eye,nView;
  void main(){
    vec4 positionView=modelViewMatrix*vec4(position,1.);
    eye=-positionView.xyz;
    nView=normalMatrix*normal;
    ${spotVertex}
    gl_Position=projectionMatrix*positionView;
  }`
const illumination=`
  ${sceneLightShader}
  varying vec3 eye,nView;
  uniform vec3 pigment,key;
  uniform float mainPower,fillPower;
  vec3 shade(){
    vec3 n=normalize(nView)*(gl_FrontFacing?1.:-1.);
    #if NUM_SPOT_LIGHTS > 0
      return sceneSurface(eye,n,n,pigment,vec3(.08,.071,.065),18.,vec3(.5,.38,.33));
    #endif
    vec3 v=normalize(eye),l=normalize(mat3(viewMatrix)*key);
    float rim=pow(1.-max(dot(v,n),0.),3.);
    float light=smoothstep(-.34,1.,dot(l,n));
    float fill=smoothstep(-.85,1.,dot(n,normalize(vec3(-.73,.38,.5))));
    vec3 color=pigment*(.12+fillPower*(.088+.21*fill)+.60*mainPower*light);
    color+=vec3(.11,.10,.095)*rim*fillPower;
    float highlight=max(0.,dot(n,normalize(v+l)));
    color+=vec3(1.,.91,.83)*(.087*pow(highlight,21.)+.044*pow(highlight,6.))*mainPower;
    return color;
  }`
const maskFragment=illumination+`
  uniform vec3 scatter;
  void main(){
    // Draw only the skin into the diffusion input, with its own depth test.
    gl_FragColor=vec4(shade()*scatter,1.);
  }`
const composeFragment=illumination+`
  uniform sampler2D scatterMap;
  uniform vec2 pixel;
  uniform float intensity;
  void main(){
    vec3 direct=shade();
    vec3 bloom=texture2D(scatterMap,gl_FragCoord.xy*pixel).rgb;
    // Final compositing occurs on the very same skinned triangles.
    // Fabric, axes, selection points and the background stay independent.
    vec3 color=direct+intensity*bloom;
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`
const down=`
  varying vec2 st;
  uniform sampler2D source;
  uniform vec2 tap;
  uniform bool first;
  float weight(vec3 c){return first?1./(1.+max(c.r,max(c.g,c.b))):1.;}
  void main(){
    vec3 a=texture2D(source,st+tap).rgb;
    vec3 b=texture2D(source,st-tap).rgb;
    vec3 c=texture2D(source,st+vec2(tap.x,-tap.y)).rgb;
    vec3 d=texture2D(source,st+vec2(-tap.x,tap.y)).rgb;
    vec4 k=vec4(weight(a),weight(b),weight(c),weight(d));
    gl_FragColor=vec4((a*k.x+b*k.y+c*k.z+d*k.w)/dot(k,vec4(1.)),1.);
  }`
const up=`
  varying vec2 st;
  uniform sampler2D source,detail;
  uniform vec2 tap;
  uniform float gain;
  void main(){
    vec3 a=texture2D(source,st).rgb*4.;
    vec2 x=vec2(tap.x,0.),y=vec2(0.,tap.y);
    a+=2.*(texture2D(source,st+x).rgb+texture2D(source,st-x).rgb+
           texture2D(source,st+y).rgb+texture2D(source,st-y).rgb);
    a+=texture2D(source,st+x+y).rgb+texture2D(source,st+x-y).rgb+
       texture2D(source,st-x+y).rgb+texture2D(source,st-x-y).rgb;
    gl_FragColor=vec4(gain*texture2D(detail,st).rgb+a*.0625,1.);
  }`
export function createHSSkin(renderer,mapped){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const type=hdr?T.HalfFloatType:T.UnsignedByteType
  const target=(width,height,depthBuffer=false)=>new T.WebGLRenderTarget(width,height,{
    type,depthBuffer,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false
  })
  const light={pigment:{value:new T.Color(hsColor)},key:{value:new T.Vector3()},mainPower:{value:1},
    fillPower:{value:1},scatter:{value:new T.Vector3(1,.5,.5)},...mapped?.uniforms}
  const main={...light,intensity:{value:0},scatterMap:{value:null},pixel:{value:new T.Vector2()}}
  function surface(uniforms,fragmentShader){
    return new T.ShaderMaterial({uniforms:{...lightUniforms(),...uniforms},lights:true,
      vertexShader:mapped?.vertex??vertex,fragmentShader,side:T.DoubleSide,toneMapped:false})
  }
  const mask=surface(light,mapped?.maskFragment??maskFragment),material=surface(main,mapped?.composeFragment??composeFragment)
  material.name='HS · SSS study'
  const input=new T.Scene(),screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const rig=sceneLights(input)
  const sample={source:{value:null},detail:{value:null},tap:{value:new T.Vector2()},first:{value:true},gain:{value:1}}
  const blit=fragmentShader=>new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,
    uniforms:sample,vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader})
  const shrink=blit(down),expand=blit(up)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),shrink)
  screen.add(quad)
  const proxy=new T.Mesh(new T.BufferGeometry(),mask)
  proxy.matrixAutoUpdate=false;proxy.frustumCulled=false
  const placeholder=proxy.geometry
  input.add(proxy)
  const oldColor=new T.Color()
  let full,smaller=[],larger=[],signature='',plan
  function free(){
    if(!full)return
    for(const t of [full,...smaller,...larger])t.dispose()
    full=null;signature='';smaller=[];larger=[]
    main.scatterMap.value=sample.source.value=sample.detail.value=null
    proxy.geometry=placeholder
  }
  function prepare(mesh,camera,p){
    rig.update(p)
    const {width,height}=renderer.domElement
    if(!width||!height)return
    const radius=p.hsRadius??hsDefaults.hsRadius,amount=p.hsIntensity??hsDefaults.hsIntensity
    const key=width+'/'+height+'/'+radius
    if(key!==signature){
      const next=scatteringPlan(width,height,radius)
      if(!full||full.width!==width||full.height!==height||next.levels.length!==plan.levels.length){
        free()
        full=target(width,height,true)
        smaller=next.levels.map(([w,h])=>target(w,h))
        larger=next.levels.slice(0,-1).map(([w,h])=>target(w,h))
      }
      plan=next;signature=key
    }
    const theta=p.azimuth*Math.PI/180
    light.key.value.set(Math.sin(theta),.88,Math.cos(theta)).normalize()
    light.mainPower.value=p.keyLight/100;light.fillPower.value=p.fillLight/100
    mapped?.apply(p)
    proxy.geometry=mesh.geometry
    mesh.updateWorldMatrix(true,false)
    proxy.matrix.copy(mesh.matrixWorld);proxy.matrixWorldNeedsUpdate=true
    const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    renderer.getClearColor(oldColor)
    try{
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(full)
      renderer.render(input,camera)
      let src=full
      quad.material=shrink
      for(const [i,t] of smaller.entries()){
        sample.source.value=src.texture
        sample.first.value=i<2
        const stride=i===0?1.25:.5
        sample.tap.value.set(stride/src.width,stride/src.height)
        renderer.setRenderTarget(t);renderer.render(screen,ortho)
        src=t
      }
      quad.material=expand
      const n=smaller.length-1
      for(let i=n-1;i>=0;i--){
        sample.source.value=src.texture
        sample.detail.value=smaller[i].texture
        sample.tap.value.set(plan.scale/src.width,plan.scale/src.height)
        sample.gain.value=i===0?0:1
        renderer.setRenderTarget(larger[i]);renderer.render(screen,ortho)
        src=larger[i]
      }
      main.pixel.value.set(1/width,1/height)
      main.scatterMap.value=src.texture
      main.intensity.value=amount
      mesh.material=material
      return n
    }finally{
      renderer.setRenderTarget(prev);renderer.setClearColor(oldColor,alpha)
    }
  }
  function dispose(){
    free()
    for(const item of [mask,material,shrink,expand,quad.geometry,placeholder])item.dispose()
  }
  return {prepare,free,dispose}
}
