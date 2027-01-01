// Clothed Aofie V2 by Lox, CC BY-NC-SA. Offline Inertia adaptation.
// The native foot rig supplies shoes and the stage/torso transform.
import * as T from 'three'
import {growthFor,scalePoint} from './sizeProfile.js'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {armPose} from './performance.js'
import {segmentMatrix} from './athlete.js'
import {refine} from './finish.js'
import {fullInfo,fullPacked,faceJpeg} from './aofieFullData.js'
import {fullFigures,figureFullInfo} from './figureFullData.js'
import {aofieMaps} from './aofieData.js'
import {fullOutfit} from './aofieOutfit.js'

const V=T.Vector3,M=T.Matrix4,rad=Math.PI/180
const ease=(a,b,x)=>{
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
function unpack(variant){
  const {vertices:n,triangles:f}=fullInfo
  const bytes=inflateSync(Uint8Array.from(atob(fullPacked),c=>c.charCodeAt(0)))
  if(bytes.length!==23*n+6*f)throw Error('Invalid full Aofie mesh')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  // The studies share the checked seam split, indices and normalized weights.
  // Their first nine bytes per vertex supply the fitted pose and its normals.
  let surface=view
  if(variant){
    const raw=inflateSync(Uint8Array.from(atob(variant.packed),c=>c.charCodeAt(0)))
    if(raw.length!==9*n||figureFullInfo.vertices!==n||figureFullInfo.triangles!==f)
      throw Error('Incompatible full figure template')
    surface=new DataView(raw.buffer,raw.byteOffset,raw.length)
  }
  let offset=0
  const geo=new T.BufferGeometry()
  function field(name,size,type,scale=1,src=view){
    const a=new Float32Array(n*size)
    for(let k=0;k<size;k++)for(let i=k;i<a.length;i+=size){
      a[i]=src[type](offset,true)/scale
      offset+=type.endsWith('16')?2:1
    }
    geo.setAttribute(name,new T.BufferAttribute(a,size))
  }
  field('position',3,'getInt16',175,surface)
  field('normal',3,'getInt8',127,surface)
  if(variant)offset+=4*n
  else field('uv',2,'getUint16',65535)
  field('skinIndex',4,'getUint8')
  field('skinWeight',4,'getUint8',255)
  field('zone',1,'getUint8')
  field('soft',1,'getUint8',255)
  const index=new Uint16Array(3*f)
  for(let i=0;i<index.length;i++,offset+=2)index[i]=view.getUint16(offset,true)
  geo.setIndex(new T.BufferAttribute(index,1))
  geo.normalizeNormals()
  return geo
}

// PMX stores top-down texture coordinates. Leave the JPEGs untouched, and
// only use them on their original face, hand and neck UV charts.
async function loadMap(slot,source,disposed){
  if(!source||typeof Image==='undefined')return false
  const img=new Image()
  img.src='data:image/jpeg;base64,'+source
  try{await img.decode()}catch{return false}
  if(disposed())return false
  const tex=new T.Texture(img)
  tex.colorSpace=T.SRGBColorSpace
  tex.flipY=false
  tex.anisotropy=4
  tex.needsUpdate=true
  slot.value=tex
  return true
}
const color=()=>({value:new T.Color()})
function outfit(disposed){
  const u={
    topTint:color(),legTint:color(),irisColor:color(),skinTone:color(),capTint:color(),
    faceAtlas:{value:null},limbAtlas:{value:null},neckAtlas:{value:null},
    hasCharts:{value:new V()},softLight:{value:0}
  }
  const mat=new T.MeshStandardMaterial({roughness:.69})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u)
    shader.vertexShader=`
      attribute float zone;
      attribute vec3 bindPoint;
      varying vec3 vGarment;
      varying vec2 vChart;
      varying float vZone;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vGarment=bindPoint;
      vChart=uv;
      vZone=zone;
    `)
    shader.fragmentShader=`
      varying vec3 vGarment;
      varying vec2 vChart;
      varying float vZone;
      uniform sampler2D faceAtlas,limbAtlas,neckAtlas;
      uniform vec3 hasCharts,topTint,legTint,irisColor,skinTone,capTint;
      uniform float softLight;
      float piping(float d,float w){
        float aa=max(.015,.55*fwidth(d));
        return 1.-smoothstep(w-aa,w+aa,abs(d));
      }
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 p=vGarment;
      float x=abs(p.x),y=p.y,z=p.z;
      float gloss=.69;
      float skin=0.;
      vec2 uvDx=dFdx(vChart),uvDy=dFdy(vChart);
      float belt=y+15.-.006*x*x;
      float shoulder=y-(17.7+5.3*(1.-smoothstep(7.,22.,x)))+.15*z;
      float sideSeam=z-.7+.11*x+.63*sin(y*.116);
      float outer=smoothstep(10.,17.,x)*(1.-smoothstep(24.,31.,x));
      float line=piping(sideSeam,.19)*outer;
      float sidePanel=piping(sideSeam-1.5,1.32)*outer;
      float lower=1.-smoothstep(-.07,.07,belt);
      float arm=smoothstep(18.,24.,x);
      float sleeveFade=1.-smoothstep(35.2,36.,x);
      float neck=y-21.3-.028*x*x+.13*z;
      float stripe=piping(shoulder,.14)*smoothstep(6.3,8.8,x)*sleeveFade;
      float hem=piping(belt+2.4,2.4)+piping(neck,1.1)+piping(x-36.95,1.15)*arm;
      float stitch=piping(belt-.31,.075)+piping(belt+4.45,.075)+piping(neck+1.1,.065)+piping(x-36.,.073)*arm;
      float mark=(piping(p.x-8.+.48*(y-12.),.15)+piping(p.x-8.8+.48*(y-12.),.15))
        *piping(y-12.,.77)*smoothstep(5.,10.,z);
      float scalp=y-(34.3+6.2*smoothstep(-6.,-.5,z)+5.05*smoothstep(0.,10.,z)+.02*x*x);
      float band=piping(scalp-1.14,.17);
      // Between 34 and 37 cm the PMX sleeve edge zigzags along triangles.
      // Extend it over the original arm chart and finish in bind coordinates.
      if(vZone<.5||(vZone<1.5&&x<38.1)){
        // No body atlas is sampled anywhere under the suit.
        vec3 top=topTint*.58+vec3(.011,.016,.023);
        vec3 tights=legTint*.16+vec3(.009,.011,.024);
        vec3 dye=mix(top,tights,lower);
        dye*=1.-.28*min(1.,hem);
        dye*=.72+.28*smoothstep(-4.,3.,z)+.14*sidePanel;
        dye+=top*(.19*sidePanel+.46*line)+vec3(.33,.52,.56)*(.36*stripe+.24*stitch);
        dye+=vec3(.67,.78,.8)*mark;
        float fold=sin(y*3.5+.33*x+.42*z)*.038+sin(y*1.35-.36*p.x)*.05;
        dye*=1.+fold*(piping(belt-1.,3.)+.58*piping(y+82.,4.));
        diffuseColor.rgb=dye;
      }else if(vZone<2.5||vZone>6.5){
        vec3 col=vec3(.64,.39,.28);
        bool face=vZone>1.5&&vZone<2.5;
        if(face&&hasCharts.x>.5)col=textureGrad(faceAtlas,vChart,uvDx,uvDy).rgb;
        if(vZone<1.5&&hasCharts.y>.5)col=textureGrad(limbAtlas,vChart,uvDx,uvDy).rgb;
        if(vZone>6.5&&hasCharts.z>.5)col=textureGrad(neckAtlas,vChart,uvDx,uvDy).rgb;
        col*=skinTone*vec3(.92,.91,.9);
        float cap=face?smoothstep(-.11,.11,scalp):0.;
        vec3 capColor=capTint*1.5+vec3(.012,.015,.027)+topTint*(.08+.74*band);
        capColor*=.83+.17*smoothstep(1.55,1.75,scalp);
        diffuseColor.rgb=mix(col,capColor,cap);
        skin=1.-cap;
        gloss=mix(.54,.75,cap);
      }else{
        vec2 eye=vec2(x-3.323,y-40.466);
        float r=length(eye);
        vec3 iris=irisColor*(.54-.41*smoothstep(.57,.87,r))+.008;
        iris*=.64+.35*smoothstep(-.1,.55,-eye.y);
        diffuseColor.rgb=vZone<3.5?iris:vZone<4.5?vec3(.007,.005,.012):
            vZone<5.5?vec3(.60,.52,.50):vec3(.115,.031,.022);
        if(vZone<4.5){
          vec2 glint=eye-vec2(sign(p.x)*.23,.32);
          diffuseColor.rgb+=vec3(.77,.81,.87)*exp(-dot(glint,glint)*55.);
        }
        gloss=.2;
      }
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=gloss;')
    .replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float nl=dot(normal,directionalLights[0].direction);
        float wrap=max(0.,(nl+.46)/1.46)-max(0.,nl);
        outgoingLight+=skin*softLight*diffuseColor.rgb*vec3(.8,.37,.22)*wrap;
      #endif
      vec3 peak=max(outgoingLight-.68,vec3(0.));
      outgoingLight-=peak-peak/(1.+peak*3.125);
      #include <opaque_fragment>
    `)
  }
  const ready=Promise.all([loadMap(u.faceAtlas,faceJpeg,disposed),loadMap(u.limbAtlas,aofieMaps.limbsDiffuse,disposed),
    loadMap(u.neckAtlas,aofieMaps.torsoDiffuse,disposed)]).then(flags=>{
      if(disposed())return false
      u.hasCharts.value.fromArray(flags.map(Number))
      return flags[0]
    })
  return {mat,u,ready}
}

// Use the original Inertia binding on top of the clothing contour. Keep both
// sides connected at the sternum. The frame origins already include gravity.
function movingSurface(geo){
  const {position,soft}=geo.attributes
  const rest=position.array.slice()
  geo.setAttribute('bindPoint',new T.BufferAttribute(rest,3))
  position.setUsage(T.DynamicDrawUsage)
  const live=[]
  for(let i=0;i<position.count;i++){
    const j=i*3,x=rest[j],y=rest[j+1],z=rest[j+2],w=soft.getX(i)
    if(y>21||Math.abs(x)>27||y< -118)continue
    const upper=ease(-13,-6,y)*ease(20,12,y)*ease(4,15,z)*ease(20,15,Math.abs(x))
    const chest=.71*w+.29*upper
    const waist=ease(-36,-23,y)*ease(-3,-16,y)
    const seat=ease(-66,-48,y)*ease(-22,-36,y)*ease(-2,-12,z)
    const thigh=ease(-83,-70,y)*ease(-44,-56,y)
    const calf=ease(-119,-108,y)*ease(-83,-92,y)
    const blend=ease(-4,4,x)
    if(chest+waist+seat+thigh+calf>0)live.push({j,x,y,z,chest,waist,seat,thigh,calf,blend})
  }
  return function deform(p,shape,d,motion,breathing){
    const v=position.array,growth=growthFor(p.breastSize/Math.min(150,p.breastSize)*100)
    for(const a of live){
      const {j,x,y,z,chest,seat,waist,thigh,calf,blend:t}=a
      const l=x<0?3:9
      const base=waist*ease(2,10,z)
      const size=(Math.min(150,p.breastSize)-100)*.01+(p.depth-118)*.003+(p.size-7.5)*.07
      const sign=t*2-1
      v[j]=x*(1+waist*(shape.waist-1))+
        chest*(d[0].x+(d[1].x-d[0].x)*t+sign*((p.spacing-15.6)*.23+size*.9))+
        seat*(d[2].x+(d[3].x-d[2].x)*t)+base*motion[0]+thigh*motion[l]+calf*motion[l+3]
      v[j+1]=y+chest*(d[0].y+(d[1].y-d[0].y)*t+.2*breathing+(p.height-7)*.64-(p.sag-25)*.024)+
        seat*(d[2].y+(d[3].y-d[2].y)*t)+base*motion[1]+thigh*motion[l+1]+calf*motion[l+4]
      v[j+2]=z*(1+waist*(shape.depth-1))+
        chest*(d[0].z+(d[1].z-d[0].z)*t+.32*breathing+size*4.4+.03*p.asym*sign)+
        seat*(d[2].z+(d[3].z-d[2].z)*t-(p.buttSize-126)*.041-(p.buttDepth-109)*.034)+
        base*motion[2]+thigh*motion[l+2]+calf*motion[l+5]
      if(growth&&z>5)scalePoint(v,j,growth)
    }
    position.needsUpdate=true
  }
}

export function createAofieFull(figure='aofie'){
  if(figure!=='aofie'&&!Object.hasOwn(fullFigures,figure))throw Error('Unknown full-body figure')
  const variant=fullFigures[figure]
  const matte=variant||(typeof MILK_EDITION!=='undefined'&&MILK_EDITION)
  let disposed=false
  const group=new T.Group(),coarse=unpack(variant)
  // No image loader or textured shader is constructed for a study figure.
  const {mat,u,ready}=matte?{ready:Promise.resolve(true)}:outfit(()=>disposed)
  const bones=Array.from({length:11},()=>new T.Bone())
  const matrices=bones.map(b=>b.matrixWorld)
  // The study figure has its own non-textured material for the whole body.
  const study=new T.MeshStandardMaterial({color:0xb5c3d4,roughness:.83,metalness:0})
  study.name=(variant?.name||'Aofie V2')+' · sculpt study'
  const body=new T.SkinnedMesh(coarse,matte?study:mat)
  body.name=variant?study.name:'Aofie V2 · Lox · fitted training suit'
  if(variant)body.userData.appearance={...figureFullInfo,name:variant.name,preset:variant.preset}
  body.bindMode=T.DetachedBindMode
  body.bind(new T.Skeleton(bones,bones.map(()=>new M())),new M())
  body.frustumCulled=false
  body.castShadow=true
  body.receiveShadow=true
  group.add(body)
  const source=(variant||fullInfo).joints.map(side=>side.map(xyz=>new V(...xyz)))
  const neutral=new T.Color('#c27b58')
  const drift=Array.from({length:4},()=>new V())
  const coarseMotion=movingSurface(coarse)
  let fineGeo,fineMotion,sceneOutfit
  function update(p,pose,phase,time,q,shape,motion,rig,pelvis,bodies,glutes,fine){
    if(fine&&!fineGeo){
      coarse.attributes.position.array.set(coarse.attributes.bindPoint.array)
      fineGeo=refine(coarse)
      fineMotion=movingSurface(fineGeo)
    }
    body.geometry=fine?fineGeo:coarse
    const dressed=!variant&&p.cloth&&p.garment==='aofie'&&!!globalThis.jiggleMaps?.outfit
    body.material=matte||p.cloth===false||dressed?study:mat
    study.color.set(({ice:0xb5c3d4,jade:0x61d1ba,clay:0xd9826e,graphite:0x57617a})[p.finish]??0xb5c3d4)
    const arms=['right','left'].map(s=>armPose(p,s,phase,time,q))
    const turn=new T.Euler((q?.nod||0)*rad-pose[3]*.52+(q?0:.023*Math.sin(2*time)),
      (q?.look||0)*rad-pose[4]*.72+(q?0:.042*Math.sin(.85*time)),-.56*pose[5],'YXZ')
    const chest=matrices[0].makeScale(shape.shoulder,1,1)
    matrices[1].makeScale(shape.hip*p.pelvis/106,1,1).premultiply(pelvis)
    const pivot=new V(0,26,-1.8)
    const head=matrices[2].makeRotationFromEuler(turn).scale(new V(p.faceWidth/100,1,1))
    head.setPosition(pivot.clone().applyMatrix4(chest).sub(pivot.clone().applyMatrix4(head)))
    for(let i=0;i<2;i++){
      const [s,e,w,h,k,a]=source[i],{shoulder,elbow,wrist}=arms[i],{hip,knee,ankle}=rig.legs[i],j=3+4*i
      segmentMatrix(matrices[j],s,e,shoulder,elbow,shape.arm)
      segmentMatrix(matrices[j+1],e,w,elbow,wrist,shape.arm)
      segmentMatrix(matrices[j+2],h,k,hip,knee,shape.leg*Math.sqrt(p.thigh/111)).premultiply(pelvis)
      segmentMatrix(matrices[j+3],k,a,knee,ankle,shape.leg).premultiply(pelvis)
      for(const [index,b] of [[i,bodies[i]],[i+2,glutes[i]]]){
        if(b?.baseline)drift[index].copy(b.marker()).sub(b.baseline).clampLength(0,4.5).multiplyScalar(.86)
        else drift[index].set(0,0,0)
      }
    }
    const breathing=q?0:p.breath*.01*Math.sin(time*1.55)
    const deform=fine?fineMotion:coarseMotion
    deform(p,shape,drift,motion,breathing)
    if(dressed)sceneOutfit??=fullOutfit(body,coarse,movingSurface)
    sceneOutfit?.update(dressed,p,shape,drift,motion,breathing)
    if(matte)return arms
    u.topTint.value.set(p.tint)
    u.legTint.value.set(p.bottomTint)
    u.capTint.value.set(p.hairColor)
    u.skinTone.value.set(p.skinColor)
    for(const c of ['r','g','b'])u.skinTone.value[c]=Math.pow(u.skinTone.value[c]/neutral[c],.64)
    u.irisColor.value.set(p.eyeColor)
    u.softLight.value=p.scattering*.01
    return arms
  }
  function dispose(){
    if(disposed)return
    disposed=true
    sceneOutfit?.dispose()
    group.removeFromParent()
    group.clear()
    body.skeleton.dispose()
    fineGeo?.dispose()
    coarse.dispose()
    study.dispose()
    mat?.dispose()
    if(u)for(const slot of [u.faceAtlas,u.limbAtlas,u.neckAtlas]){
      slot.value?.dispose()
      slot.value=null
    }
  }
  return {figure,group,update,ready,dispose}
}
