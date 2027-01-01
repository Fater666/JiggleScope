import * as T from 'three'
import {vamNodes} from './vamNodesData.js'

export const vamGroupColors=['#4DE8D1','#83BAFF','#FFD166','#FF7398']
const colors=vamGroupColors.map(hex=>new T.Color(hex))
const white=new T.Color('#F5FBFF')
const dotScale=[1,.92,1.13,1.47]

// A small depth bias clears the fitted top without changing the projected
// centre of a marker or the position recorded by the simulation.
const vertexShader=`
  #ifdef SYMBOL
    uniform vec2 screen;
    attribute vec3 ink;
    attribute float diameter;
    varying vec3 mark;
  #endif
  void main(){
    vec4 view=modelViewMatrix*vec4(position,1.);
    vec4 projected=projectionMatrix*view;
    vec4 biased=projectionMatrix*(view+vec4(0.,0.,.88,0.));
    projected.z=biased.z*projected.w/max(.01,biased.w);
    gl_Position=projected;
    #ifdef SYMBOL
      float pixelsPerCm=.5*screen.x*projectionMatrix[1][1]/max(.01,projected.w);
      gl_PointSize=diameter*clamp(.52*pixelsPerCm,5.*screen.y,14.*screen.y);
      mark=ink;
    #endif
  }
`
const dotShader=`
  varying vec3 mark;
  uniform float glyph;
  void main(){
    vec2 p=abs(2.*gl_PointCoord-1.);
    float d=glyph==1.?p.x+p.y:length(p);
    float aa=clamp(fwidth(d)*.53,.025,.32);
    float alpha=1.-smoothstep(1.-aa,1.+aa,d);
    float edge=smoothstep(.68-aa,.68+aa,d);
    if(glyph==1.){
      // Hollow diamonds allow the target to remain visible at shared vertices.
      alpha*=smoothstep(.45-aa,.45+aa,d);
      edge=smoothstep(.79-aa,.79+aa,d);
    }else if(glyph==2.)alpha*=.82;
    vec3 color=mix(mark,vec3(.008,.016,.038),edge);
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
  }
`
const lineShader=`
  uniform vec3 ink;
  uniform float strength;
  void main(){
    gl_FragColor=vec4(ink,strength);
    #include <colorspace_fragment>
  }
`

export function createVamOverlay(root,sets=vamNodes.sets){
  const targets=sets.map(s=>s.target)
  const anchors=sets.map(s=>s.anchor)
  const influences=[...new Set(sets.flatMap(s=>s.influence))]
  const targetSet=new Set(targets)
  const anchorLines=sets.flatMap(s=>[s.target,s.anchor])
  // Links refer to the unfiltered set list, not the per-side solver index.
  const links=sets.flatMap(s=>s.links.flatMap(i=>[s.target,sets[i].target]))
  const maxVertex=Math.max(...targets,...anchors,...influences)
  const group=new T.Group()
  group.name='VaM surface nodes'
  group.visible=false
  root.add(group)
  const screen=new T.Vector2(),bufferSize=new T.Vector2()
  function resize(renderer){
    renderer.getDrawingBufferSize(bufferSize)
    screen.set(bufferSize.y,renderer.getPixelRatio())
  }
  // Layers hold welded indices only. Every marker, including each anchor, is
  // resampled from this frame's posed skin. A chest reference is not a fixed pin.
  const layers=[]
  function layer(name,ids,toggle,glyph,color,scale){
    const dots=glyph!==null
    const geometry=new T.BufferGeometry()
    const xyz=new T.BufferAttribute(new Float32Array(3*ids.length),3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position',xyz)
    if(dots){
      const ink=new Float32Array(3*ids.length)
      const diameter=new Float32Array(ids.length)
      for(let i=0;i<ids.length;i++){
        color(i).toArray(ink,3*i)
        diameter[i]=scale(i)
      }
      geometry.setAttribute('ink',new T.BufferAttribute(ink,3))
      geometry.setAttribute('diameter',new T.BufferAttribute(diameter,1))
    }
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader:dots?dotShader:lineShader,defines:dots?{SYMBOL:1}:{},
      transparent:true,depthWrite:false,toneMapped:false,
      uniforms:dots?{screen:{value:screen},glyph:{value:glyph}}:
        {ink:{value:new T.Color(color)},strength:{value:scale}}
    })
    const object=dots?new T.Points(geometry,material):new T.LineSegments(geometry,material)
    object.name=name
    object.frustumCulled=false
    object.renderOrder=11+layers.length
    object.raycast=()=>{}
    if(dots)object.onBeforeRender=resize
    group.add(object)
    layers.push({object,xyz,toggle,indices:Uint32Array.from(ids,i=>3*i)})
  }
  layer('VaM anchor guides',anchorLines,'anchors',null,'#D6EEFF',.38)
  layer('VaM links',links,'links',null,'#FFF0BB',.94)
  layer('VaM influences',influences,'influences',2,()=>white,()=>.54)
  layer('VaM anchors',anchors,'anchors',1,()=>white,i=>targetSet.has(anchors[i])?2.1:1.42)
  layer('VaM targets',targets,null,0,i=>colors[sets[i].group],i=>dotScale[sets[i].group])

  function update(bodies,geometry,enabled,options={}){
    const p=geometry?.attributes?.position?.array
    group.visible=!!(enabled&&p&&p.length>=3*(maxVertex+1)&&
      bodies?.[0]?.sets?.length===sets.length/2&&bodies[1]?.sets?.length===sets.length/2)
    if(!group.visible)return
    for(const {object,xyz,indices,toggle} of layers){
      object.visible=!toggle||!!(options[toggle]??(toggle==='links'))
      if(!object.visible)continue
      object.material.depthTest=!options.xray
      const dst=xyz.array
      for(let i=0;i<indices.length;i++){
        const j=indices[i],k=3*i
        dst[k]=p[j];dst[k+1]=p[j+1];dst[k+2]=p[j+2]
      }
      xyz.needsUpdate=true
    }
  }

  function dispose(){
    root.remove(group)
    for(const {object} of layers){
      object.geometry.dispose()
      object.material.dispose()
    }
    group.clear()
  }
  return {group,update,dispose}
}
