import {pixelRatio,compactSurface,gpuTimer} from './renderBudget.js'
import {athlete} from './athlete.js'
import {isCharacter,isStock} from './figureLibrary.js'
import {createAofieFull} from './aofieFull.js'
import {torsoReference} from './studyAsset.js'
import {nativeTorso,nativeSets} from './nativeTorso.js'
import {createSamAppearance} from './samAppearance.js'
import {createHSSkin,hsColor} from './hsSkin.js'
import {nativeView} from './nativeView.js'
import {nativeClothSurface} from './nativeCloth.js'
import {createAofieAsset} from './aofieAsset.js'
import {prepareVamSurface} from './vamBinding.js'
import {createVamOverlay} from './vamOverlay.js'
import {prepareAofie,AOFIE_Y} from './aofieBinding.js'
import {createAofiePosture} from './aofiePosture.js'
import * as T from 'three'
import {rooms} from './rooms.js'
import {lens} from './lens.js'
import {contour,proportions} from './appearance.js'
import {poseHandles} from './handles.js'
import {lights,floorEffects} from './stage.js'
import {lightUniforms,sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'
import {character} from './character.js'
import {combined,torsoModes} from './settings.js'
import {gait} from './performance.js'
import {prepareSurface} from './sculpt.js'
import {skeleton,stairStep} from './skeleton.js'
import {articulatedRig} from './footwear.js'
import {hipSurface,bendLegs} from './hips.js'
import {lowerClothing} from './lowerCloth.js'
import {createSculpture} from './sculpt.js'
import {clamp} from './physics.js'
import {layers,setTint} from './layers.js'
import {hasPasties,isKorisaki} from './pastieStyles.js'
import {outfit} from './wardrobe.js'
import {covered} from './fasteners.js'
const V=T.Vector3
// Determine ownership in material space. The camera ray and nearest face are
// evaluated on the live surface, which can move across the sagittal plane.
// Native torso triangles retain source vertex IDs except at the display cuts.
export function materialSide(hit,neutral){
 const {face,barycoord:w,object}=hit
 const ref=neutral??object.geometry.attributes.original?.array
 if(!ref||!face||!w)return 0
 const x=w.x*(ref[3*face.a]??0)+w.y*(ref[3*face.b]??0)+w.z*(ref[3*face.c]??0)
 return Math.abs(x)>1e-6?Math.sign(x):0
}

// A drape index is a vertex on the cut layer, not a body vertex. Use it only
// for the cloth tool's hand orientation, never to index either tissue solver.
export function garmentSide(hit){
 const geo=hit.patch?hit.drape.geo:hit.drape.layer.geo
 const x=geo.attributes.original?.getX(hit.index)
 return Math.sign(x)||0
}

const material=new T.ShaderMaterial({
 lights:true,
 uniforms:{...lightUniforms(),lightDir:{value:new V()},lightColor:{value:new V()},ambient:{value:1},baseTint:{value:new V()},covered:{value:new T.Vector2()},anatomy:{value:new V()},nippleTint:{value:new V()},areolaTint:{value:new V()},
   tint:{value:new V()},heat:{value:0},cloth:{value:0},stiffness:{value:1},hem:{value:-3.6},apex:{value:[new V(),new V()]}},
 vertexShader:`
 ${spotVertexPars}
 attribute vec3 original;
 attribute float strain;
 uniform vec3 apex[2];
 uniform vec3 anatomy;
 uniform vec2 covered;
 varying vec3 localP,N,V;
 varying float stress;
 void main(){
   localP=original; N=normalMatrix*normal;
   vec3 delta=original-(original.x>0.?apex[1]:apex[0]);
   float r2=dot(delta,delta);
   vec3 vertex=position;
   if(anatomy.x>0. && r2<6.25 && (original.x>0.?covered.y:covered.x)<.5){
     // Two smooth relief scales, in cm. The detail follows the moving normal.
     float width=pow(anatomy.x,4.);
     float dome=.24*anatomy.y*exp(-r2/1.45);
     float tip=.76*anatomy.y*exp(-r2*r2/width);
     vertex+=normal*(dome+tip);
     vec3 tangent=delta-normal*dot(normal,delta);
     N=normalMatrix*(normal+tangent*(2.*dome/1.45+4.*r2*tip/width));
   }
   vec4 p=modelViewMatrix*vec4(vertex,1.);
   ${spotVertex}
   V=-p.xyz;stress=strain;gl_Position=projectionMatrix*p;
 }`,
 fragmentShader:`
 varying vec3 localP,N,V;
 varying float stress;
 uniform float heat,stiffness;uniform vec3 baseTint;
 ${sceneLightShader}
 uniform vec3 anatomy,nippleTint,areolaTint,lightDir,lightColor;
 uniform float ambient;
 uniform vec3 apex[2];
 float sq(float a){return a*a;}
 vec3 spectrum(float v){
   vec3 c=mix(vec3(.16,.29,.6),vec3(.14,.9,.84),smoothstep(.0,.35,v));
   c=mix(c,vec3(1.,.81,.28),smoothstep(.35,.72,v));
   return mix(c,vec3(.98,.16,.24),smoothstep(.72,1.,v));
 }
 void main(){
   vec3 n=normalize(N),v=normalize(V),p=localP;
   vec3 key=lightDir,fill=normalize(vec3(.62,.42,.51));
   float x=abs(p.x),y=p.y,z=p.z;
   float diff=max(0.,dot(n,key)*.73+.27);
   float second=max(0.,dot(n,fill));
   float rim=pow(1.-max(0.,dot(n,v)),3.);
   float edge1=pow(max(0.,dot(n,normalize(vec3(-1.,.24,-.4)))),2.);
   float edge2=pow(max(0.,dot(n,normalize(vec3(1.,.32,-.53)))),2.);
   vec3 base=baseTint;
   if(heat<.5 && anatomy.z>0.){
      float radius=distance(p,p.x>0.?apex[1]:apex[0]);
      base=mix(base,areolaTint,1.-smoothstep(.84*anatomy.z,anatomy.z,radius));
      base=mix(base,nippleTint,1.-smoothstep(.73*anatomy.x,1.19*anatomy.x,radius));
   }
   vec3 color=base*(ambient*(vec3(.21,.24,.32)+second*vec3(.21,.2,.21))+lightColor*diff*vec3(.76,.75,.71));
   color+=vec3(.09,.105,.12)*pow(max(0.,dot(n,normalize(key+v))),19.);
   color+=vec3(.08,.12,.18)*pow(second,10.);
   color+=vec3(.15,.49,.52)*edge1+vec3(.36,.37,.59)*edge2;
   color+=rim*mix(vec3(.2,.43,.45),vec3(.29,.28,.46),smoothstep(-.4,.4,n.x));
   float ao=1.-.19*exp(-sq(x/3.2)-sq((y-6.)/6.))*smoothstep(4.,10.,z);
   ao-=.19*exp(-sq((x-15.)/2.)-sq((y-11.)/6.));
   // Suppress studio rim light inside the shaded intergluteal cleft.
   ao-=.42*exp(-sq(x/2.2)-sq((y+38.)/9.))*smoothstep(7.,12.,-z);
   color*=ao;
   if(heat>.5)color=mix(color*.59,spectrum(stress*stiffness)*(.54+.46*diff),smoothstep(.001,.063,stress));
   gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
   #if NUM_SPOT_LIGHTS > 0
     if(heat<.5)gl_FragColor.rgb=sceneSurface(V,n,n,sRGBTransferEOTF(vec4(base,1.)).rgb*ao,vec3(.05),16.,vec3(.32));
   #endif
   #include <colorspace_fragment>
 }`
})

function platform(){
 const group=new T.Group()
 for(const [r,opacity] of [[23,.34],[24,.11],[29,.18],[35,.075]]){
   const points=[]
   for(let i=0;i<200;i++)points.push(new V(r*Math.cos(i*Math.PI/100),-32,r*Math.sin(i*Math.PI/100)))
   group.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0x75baae,transparent:true,opacity})))
 }
 const marks=[]
 for(let i=0;i<120;i++){
   const a=i*Math.PI/60
   for(const r of [25,i%10===0?27:25.65])marks.push(new V(r*Math.cos(a),-32,r*Math.sin(a)))
 }
 group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(marks),new T.LineBasicMaterial({color:0x85c9c2,transparent:true,opacity:.38})))
 return group
}
export function studio(canvas,axes){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 const timer=gpuTimer(renderer.getContext())
 const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(26,1,1,2000)
 const pelvis=new T.Group(),inversePelvis=new T.Matrix4()
 root.add(pelvis)
 const base=platform(),upper=layers(root,material.uniforms),bottom=lowerClothing(pelvis)
 const clothing={
   reset(){upper.reset();bottom.reset()},
   snapshot(live){return {top:upper.snapshot(live),bottom:bottom.snapshot(live)}},
   get status(){
     const a=upper.nedo.status,b=bottom.nedo.status
     for(const status of ['fallback','interaction','loading','ready'])if(a===status||b===status)return status
     return 'idle'
   }
 }
 const hips=new T.Mesh(new T.BufferGeometry(),material)
 const cage=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x64ffe1,transparent:true,opacity:.59,depthTest:false}))
 cage.renderOrder=1
 const seatMesh=new T.Mesh(new T.BoxGeometry(49,3,46),new T.MeshStandardMaterial({color:0x305868,roughness:.6}))
 pelvis.add(hips,cage,seatMesh)
 hips.visible=cage.visible=seatMesh.visible=false
 let lower,glutes=[],region='breasts',compact=false,previousMode
 let torsoSurface,legSurface
 function replaceSurfaces(next){
   compact=next
   clothing.reset()
   mesh.geometry.dispose()
   model=createSculpture(bodies,torsoSurface,region==='full',compact)
   mesh.geometry=model.geo
   crop()
   if(lower){
     hips.geometry.dispose()
     lower=createSculpture(glutes,legSurface,false,compact)
     hips.geometry=lower.geo
     lower.geo.boundingSphere.radius=105
   }
 }
 function crop(){
   if(!combined(region))return
   const indices=model.geo.index.array,y=model.geo.attributes.original
   const kept=[]
   for(let i=0;i<indices.length;i+=3){
     if(y.getY(indices[i])>=-15.6||y.getY(indices[i+1])>=-15.6||y.getY(indices[i+2])>=-15.6)kept.push(indices[i],indices[i+1],indices[i+2])
   }
   model.geo.setIndex(kept)
 }
 function setLower(next,p,surface){
   bottom.reset()
   region=p.region;glutes=next
   skeletonView.center.visible=!!next.length
   skeletonView.helper.visible=false
   mesh.visible=region!=='butt'
   if(!surface)crop()
   hips.geometry.dispose()
   hips.visible=!!next.length
   legSurface=next.length?(surface||hipSurface(p,next,true)):null
   lower=legSurface?createSculpture(next,legSurface,false,compact):null
   if(lower){
     hips.geometry=lower.geo
     bindWire(cage,glutes)
     lower.geo.boundingSphere.radius=105
   }
   if(surface)return
   framing=region==='full'?3.1:region==='both'?2.55:region==='butt'?1.9:1
   center=region==='full'?-39:region==='both'?-50:region==='butt'?-73:0
 }
 const skeletonView=articulatedRig(pelvis)
 const ground=new T.Group()
 ground.matrixAutoUpdate=false
 const tread=new T.BoxGeometry(48,1.5,28)
 const steps=Array.from({length:4},()=>{
   const plate=new T.Mesh(tread,new T.MeshStandardMaterial({
     color:0x305868,transparent:true,depthWrite:false,roughness:.62
   }))
   ground.add(plate)
   return plate
 })
 ground.add(base)
 const setLights=lights(scene,renderer),effects=floorEffects(ground)
 const room=rooms(ground),render=lens(renderer)
 const stage=new T.Group()
 stage.add(root)
 scene.add(stage,ground,skeletonView.helper)
 let scatterSkin,samAppearance
 let avatar,hd,aofie,torsoAsset,aofieFull,applyPosture,garmentSurface,clothSamples
 async function installHD(bytes){
   hd=await athlete(bytes)
   hd.group.visible=false
   root.add(hd.group)
 }

 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 root.add(mesh)
 const arrows=[0xb394ff,0x55e5c7,0xb394ff,0x55e5c7].map((color,i)=>{
   const arrow=new T.ArrowHelper(new V(0,1,0),new V(),7,color)
   ;(i<2?root:pelvis).add(arrow);return arrow
 })
 const wire=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x64ffe1,transparent:true,opacity:.59,depthTest:false}))
 wire.renderOrder=1
 root.add(wire)
 let yaw,pitch,distance,model,bodies,framing=1,center=0,portrait=false,reach=0,torsoWidth=137,profileMode,sectionZ=0
 const aim=new V()
 function viewpoint(name){
   portrait=name==='portrait'
   ;[yaw,pitch]=({portrait:[.18,.035],default:[region==='butt'?2.86:region==='both'?2.32:region==='full'?.41:.32,.115],front:[0,0],side:[Math.PI/2,0],raised:[1.29,.68],opposite:[-Math.PI/2,0],back:[Math.PI,0],top:[0,1.54]})[name]
   distance=1
   cameraUpdate()
 }
 function cameraUpdate(){
   const mobileFocus=region==='breasts'&&!portrait&&camera.aspect<1.12&&matchMedia('(max-width:900px)').matches
   const sheetOpen=mobileFocus&&!!document.body.dataset.panel
   const room=mobileFocus?(sheetOpen?.9:.84):clamp(1-114/Math.max(canvas.clientHeight,1),.52,.8)
   // On a phone, extended arms in profile can reach behind the tool strip.
   // Fit the whole gesture once per mode, without following individual steps.
   const profile=reach*Math.sin(yaw)**2*clamp((.95-camera.aspect)/.36,0,1)
   if(portrait)aim.set(0,36,0).applyMatrix4(root.matrixWorld)
   else if(mobileFocus)aim.set(0,(sheetOpen?3.2:1.6)+center,profile*20+sectionZ)
   else aim.set(0,-2.6+center,profile*20+sectionZ)
   // Reserve the left tool strip and chart without tracking the oscillation.
   if(profileMode==='bend')aim.z-=8
   else if(profileMode&&!mobileFocus){
     const shift=profileMode==='bounce'?9*clamp((1.65-camera.aspect)/.45,0,1):5*clamp((1.25-camera.aspect)/.55,0,1)
     aim.x-=shift*Math.cos(yaw)
     aim.z+=shift*Math.sin(yaw)
   }
   const r=(portrait?Math.max(124,84/camera.aspect):
     mobileFocus?Math.max((sheetOpen?124:134)*framing,(104+210*profile)/camera.aspect):
     Math.max(178*framing*.8/room,(torsoWidth+252*profile)/camera.aspect))*distance
   camera.position.set(Math.sin(yaw)*Math.cos(pitch)*r,Math.sin(pitch)*r,Math.cos(yaw)*Math.cos(pitch)*r).add(aim)
   camera.lookAt(aim)
   camera.updateMatrixWorld()
   drawAxes()
 }
 function drawAxes(){
   const ctx=axes.getContext('2d')
   ctx.clearRect(0,0,176,176)
   const points=[[1,0,0,'#ed8495','X'],[0,1,0,'#62dfc6','Y'],[0,0,1,'#83aefa','Z']].map(([x,y,z,color,label])=>({dir:new V(x,y,z).transformDirection(camera.matrixWorldInverse),color,label}))
   for(const {dir:d,color,label} of points.sort((a,b)=>a.dir.z-b.dir.z)){
     const x=88+d.x*57,y=88-d.y*57
     ctx.beginPath();ctx.moveTo(88-d.x*35,88+d.y*35);ctx.lineTo(x,y)
     ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
     ctx.beginPath();ctx.arc(x,y,14,0,7);ctx.fillStyle=color;ctx.fill()
     ctx.fillStyle='#13202c';ctx.font='bold 18px Arial';ctx.textAlign='center';ctx.fillText(label,x,y+6)
   }
 }
 let quality=1
 function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const ratio=pixelRatio(w,h,devicePixelRatio,matchMedia('(pointer:coarse)').matches,quality)
   renderer.setDrawingBufferSize(w,h,ratio)
   camera.aspect=w/h;camera.updateProjectionMatrix();cameraUpdate()
 }
 viewpoint('default')
 new ResizeObserver(resize).observe(canvas);resize()
 const nodeView=createVamOverlay(root)
 const nativeNodes=createVamOverlay(root,nativeSets)
 function torsoSource(p){
   if(p.binding==='vam')return nativeTorso(p.figure,p.breastSize,p)
   if(!aofie){
     aofie=createAofieAsset()
     aofie.ready.then(ok=>{canvas.dataset.textures=ok?'loaded':'fallback'})
   }
   return torsoReference(aofie,p.cloth,p.figure)
 }
 function rebuild(next,surface,full=region==='full',light=compact,p){
   const fitted=isCharacter(p?.figure)&&p.region==='breasts'
   canvas.dataset.figure=p?.figure??'lab'
   canvas.dataset.solver=next[0].px?'physx':'lab'
   const source=fitted?torsoSource(p):null
   canvas.dataset.binding=next[0].sets?'vam':'grid'
   if(torsoAsset){
     model.geo.dispose()
     if(torsoAsset.native)torsoAsset.dispose()
   }
   else mesh.geometry.dispose()
   torsoAsset=source?.native?nativeView(source,!!next[0].px):fitted?aofie:null
   canvas.dataset.topology=source?.native?'Genesis2Female':fitted?'fitted':'lab'
   if(source?.native){
     mesh.add(torsoAsset.wire,torsoAsset.caps)
     canvas.dataset.collider=String(source.radius)
     if(p.milkLock!==undefined){
       canvas.dataset.autoCollider=String(source.radius)
       canvas.dataset.samImprint=String(source.samImprint)
       canvas.dataset.samShape=String(source.samShape)
       canvas.dataset.samFat=String(source.samFat)
     }
   }else delete canvas.dataset.collider
   if(fitted){
     // Keep a welded collision surface underneath the seam-split render surface.
     // The two use identical deformed positions and share the same local frame.
     surface=(next[0].sets?prepareVamSurface:prepareAofie)(source,next,p)
     applyPosture=createAofiePosture(source,AOFIE_Y)
     canvas.dataset.profile=!source.native&&p.cloth&&!isStock(p.figure)?'fitted':'study'
     canvas.dataset.size=String(p.breastSize)
     light=false
   }
   compact=light
   upper.reset()
   bodies=next
   torsoSurface=surface||prepareSurface(next,full,true)
   model=createSculpture(next,torsoSurface,full,compact)
   bodies.forEach((b,i)=>material.uniforms.apex.value[i].fromArray(b.rest,b.tip))
   // Keep the band below the rest surface, including on low-set, fuller shapes.
   let hem=-3.6
   for(const b of bodies)for(let i=1;i<b.rest.length;i+=3)hem=Math.min(hem,b.rest[i]-2.35)
   material.uniforms.hem.value=torsoAsset?-5.2:hem
   mesh.geometry=torsoAsset?.geometry||model.geo
   clothSamples=null
   if(torsoAsset){
     // Seam vertices are duplicated for UVs only. Drape on the moving welded
     // skeleton rather than cutting across the texture chart boundaries.
     garmentSurface={
       index:model.geo.index,userData:{aofieEdge:torsoAsset.clothEdge},
       attributes:{original:model.geo.attributes.original,
         position:new T.BufferAttribute(torsoAsset.positions,3),
         normal:new T.BufferAttribute(torsoAsset.normals,3)}
     }
   }else garmentSurface=null
   if(surface&&!torsoAsset)crop()
   bindWire(wire,bodies)
 }
 function bindWire(wire,bodies){
   wire.geometry.dispose();wire.geometry=new T.BufferGeometry()
   const ids=[]
   for(let b=0;b<2;b++){
     const {edges,count}=bodies[b]
     for(let i=0;i<edges.length;i+=5)ids.push(b*count+edges[i]/3,b*count+edges[i+1]/3)
   }
   wire.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(bodies[0].x.length*2),3))
   wire.geometry.setIndex(ids);wire.frustumCulled=false
 }
 function draw(p,display,pads,swing,time,drive,pull,replay,inertia,legs,seat,hipInertia,hipDrive,phase,pose,q,secondary,posture){
   const full=region==='full'
   p=gait(p)
   const lighting=setLights(p,material.uniforms,camera)?'aofie':'studio'
   if(canvas.dataset.lighting!==lighting)canvas.dataset.lighting=lighting
   const fittedFull=full&&isCharacter(p.figure)
   if(fittedFull&&aofieFull?.figure!==p.figure){
     aofieFull?.dispose()
     aofieFull=createAofieFull(p.figure)
     aofieFull.group.visible=false
     root.add(aofieFull.group)
     const active=aofieFull
     canvas.dataset.face='loading'
     active.ready.then(ok=>{if(active===aofieFull)canvas.dataset.face=ok?'loaded':'fallback'})
   }
   const detailModel=fittedFull?aofieFull:display.hd?hd:null
   const detailed=!!(full&&detailModel&&!display.heat&&!display.wire)
   // A fitted garment keeps its topology through drags, recording and replay.
   // Auto may change resolution freely, but never refits a garment mid-stride.
   const dressed=p.cloth||p.pasties||p.bottom!=='none'
   if(!detailed&&!torsoAsset&&!display.lockMesh&&!pull&&!pads.length){
     const change=!dressed||previousMode!==display.quality
     const light=compactSurface(display.quality,region,distance,quality,compact)
     if(change&&light!==compact)replaceSurfaces(light)
     previousMode=display.quality
   }
   const shown=torsoAsset?p.figure+'-torso':detailed?(fittedFull?p.figure+'-full':'athlete'):'lab'
   if(canvas.dataset.model!==shown)canvas.dataset.model=shown
   if(full&&!detailed&&!avatar)avatar=character(root)
   if(avatar)avatar.body.visible=full&&!detailed
   if(detailed&&!detailModel.group.visible)clothing.reset()
   if(hd)hd.group.visible=detailed&&!fittedFull
   if(aofieFull)aofieFull.group.visible=detailed&&fittedFull
   mesh.visible=region!=='butt'&&!detailed
   hips.visible=!!lower&&!detailed
   const shape=full?proportions(p):null
   let arms=full&&!detailed?avatar.update(p,pose,phase,time,q,shape,secondary):null
   const scale=full?p.stature/185:1
   stage.scale.set(scale*(full?p.breadth/100:1),scale,scale)
   stage.rotation.x=p.beltStride&&lower?-Math.atan(p.incline/100):0
   stage.updateMatrixWorld(true)
   const extension=full&&['squat','bend','jump'].includes(p.mode)?Math.max(1,scale*p.reach/100):0
   const profile=!lower&&['sample','v121','bounce','bend'].includes(p.mode)?p.mode:null
   const growth=lower||torsoAsset?.native?0:clamp((Math.cbrt(p.breastSize/100)-1)/.9574,0,1)
   const sceneOutfit=p.cloth&&p.garment==='aofie'
   const item=mesh.visible&&(!sceneOutfit||torsoAsset?.native)?outfit(p):null
   const inspection=p.mode==='gravityPose'&&!lower
   const supine=p.mode==='supine'&&!lower
   const zCenter=supine?(item?.skirt?6.8:-5):inspection?(item?.skirt?-6.8:7)*Math.sin(p.poseAngle*Math.PI/180):0
   // Frame the complete stroke without following the moving torso.
   const supineWidth=(item?.skirt?213:165)+.39*p.amplitude
   const width=(supine?supineWidth:inspection?(item?.skirt?201:156):profile==='bounce'?231:profile?186+.21*p.amplitude:torsoAsset?168:137)+growth*(profile?32:50)
   if(portrait||extension!==reach||torsoWidth!==width||profile!==profileMode||sectionZ!==zCenter){
     sectionZ=zCenter
     profileMode=profile
     torsoWidth=width
     reach=extension
     cameraUpdate()
   }
   const range=p.mode==='takeoff'?p.amplitude/100:p.mode==='jump' ? Math.min(1,1/(.8*p.freq*p.speed))**2*p.amplitude/100 : 0
   const rig=lower?skeleton(p,phase,pose,pelvis.matrix,hipDrive,q):null
   if(detailed)arms=detailModel.update(p,pose,phase,time,q,shape,secondary,rig,pelvis.matrix,bodies,glutes,display.quality==='fine')
   const verticalStroke=supine?supineWidth*Math.abs(Math.sin(pitch)*Math.cos(yaw))/168:0
   const target=Math.max(verticalStroke,(full?3.1*Math.max(1,scale):lower?(mesh.visible?2.55:1.9):item?.skirt?1.29:1)+.54*range+(profile ? .32 : .14)*growth)
   const offset=full?-39*scale:lower?(mesh.visible?-50:-73):supine?2.6:item?.skirt?-6.5:profile?-10*growth:torsoAsset?6-growth*1.6:0
   if(Math.abs(framing-target)>.001||Math.abs(center-offset)>.01){
     center+=.18*(offset-center)
     framing+=.18*(target-framing)

     cameraUpdate()
   }
   if(rig){
     ground.matrix.multiplyMatrices(pelvis.matrixWorld,rig.local)
     skeletonView.update(rig,display.wire,mesh.visible||detailed,arms)
   }else ground.matrix.identity()
   ground.matrixWorldNeedsUpdate=true
   const ascending=rig&&p.mode==='stairs'&&p.amplitude>0
   effects(p,rig,phase)
   room(p,rig,camera)
   base.visible=!ascending&&!(rig&&p.beltStride)&&(!full||p.locationSet==='none')
   for(const [i,plate] of steps.entries()){
     plate.visible=!!ascending
     if(!ascending)continue
     // Each tread follows the same belt as its supporting foot. Fade
     // unused treads before recycling them at the top of the flight.
     const amp=Math.min(1.35,p.amplitude/100)
     const t=(phase/(4*Math.PI)+1-.36)%.5+(i-2)*.5
     const step=stairStep(t,amp)
     plate.position.set(0,rig.floor+step.y-.75,step.z+10)
     plate.scale.z=amp
     plate.material.opacity=.84*clamp(Math.min((t+1)*2,(1-t)*3),0,1)*Math.min(1,amp*2)
   }
   base.position.y=rig?rig.floor+32:-22*range+2.5*center-4*growth
   base.scale.set(rig?1.55:1,1,rig?1.55:1)
   const u=material.uniforms
   u.baseTint.value.fromArray(({jade:[.38,.82,.73],graphite:[.34,.38,.48],clay:[.85,.51,.43]})[p.finish]||[.71,.765,.83])
   u.heat.value=+display.heat;u.cloth.value=item?.id||0;
   if(item)setTint(u.tint.value,p.tint)
   if(p.censor)u.anatomy.value.set(0,0,0)
   else{
     u.covered.value.set(+covered(p,-1),+covered(p,1))
     u.anatomy.value.set(p.nippleDiameter/20,p.nippleHeight/10,p.areolaDiameter/20)
     setTint(u.nippleTint.value,p.nippleTint)
     setTint(u.areolaTint.value,p.areolaTint)
   }
   u.stiffness.value=.9+p.elastic*.024
   wire.visible=display.wire&&mesh.visible&&!bodies[0].sets
   if(!detailed){
     hips.material=full&&!display.heat?avatar.skin:material
     mesh.material=torsoAsset?.material||hips.material
   }
   material.transparent=wire.visible
   for(let i=0;i<2;i++){
     const {tip,x,force}=bodies[i],arrow=arrows[i]
     arrow.visible=display.vectors&&(mesh.visible||detailed)
     if(arrow.visible){
       arrow.position.fromArray(x,tip);arrow.position.z+=1.7
       const v=new V(...force)
       arrow.setLength(clamp(v.length()*1.6,2,14),1.5,.9)
       arrow.setDirection(v.normalize())
     }
     if(display.wire){
       const attr=wire.geometry.attributes.position
       attr.array.set(x,i*x.length);attr.needsUpdate=true
     }
   }
   if(full&&!detailed)model.geo.attributes.position.array.set(model.geo.attributes.original.array)
   if(mesh.visible)model.update(display.heat,pads,full?(pos,rest)=>{
     avatar.breathe(pos,rest)
     contour(pos,rest,shape,secondary,false)
   }:null)
   let materialID='matte'
   if(torsoAsset){
     if(p.milkLock!==undefined&&bodies[0].meshControls){
       const mesh=bodies[0].meshControls
       const radius=mesh.softVerticesUseAutoColliderRadius?torsoAsset.source.radius:100*mesh.softVerticesColliderRadius
       if(canvas.dataset.collider!==String(radius))canvas.dataset.collider=String(radius)
     }
     const attrs=model.geo.attributes
     const raw=torsoAsset.native&&display.wire&&display.nodes.original
     if(raw){
       torsoAsset.positions.set(torsoAsset.source.original)
       for(const id of torsoAsset.source.ids)torsoAsset.positions[3*id+1]+=AOFIE_Y
     }else torsoAsset.positions.set(attrs.position.array)
     if(posture&&!Object.hasOwn(torsoModes,p.mode)){
       applyPosture(torsoAsset.positions,posture.fromMode,posture.fromPhase,{blend:1-posture.blend})
     }else applyPosture(torsoAsset.positions,p.mode,phase,posture)
     torsoAsset.sync(raw)
     canvas.dataset.sourceView=raw?'original':'live'
     const surfacePrefs=(torsoAsset.native||isStock(p.figure)||p.milkLock!==undefined)&&p.cloth?{...p,cloth:false}:p
     mesh.material=torsoAsset.updateSurface(surfacePrefs,display,attrs.strain.array)
     if(surfacePrefs.cloth)materialID='training'
   }
   nodeView.update(bodies,garmentSurface,!!torsoAsset&&!torsoAsset.native&&display.wire,display.nodes)
   nativeNodes.update(bodies,garmentSurface,!!torsoAsset?.native&&display.wire,display.nodes)
   let fabricSource=garmentSurface||model.geo
   if(torsoAsset?.native&&item){
     clothSamples??=nativeClothSurface(torsoAsset.source,garmentSurface)
     clothSamples.follow()
     fabricSource=clothSamples
   }
   const patches=isKorisaki(p.pasties)?hasPasties&&torsoAsset?.native:!torsoAsset||p.cloth
   if(!detailed)upper.update(fabricSource,item,mesh.visible&&patches?p:{...p,pasties:''},swing,time,drive,pull?.removal?.lower?null:pull,replay?.top,inertia)
   canvas.dataset.garment=item||detailed&&fittedFull&&sceneOutfit?p.garment:''
   cage.visible=!!lower&&display.wire
   if(cage.visible){
     const attr=cage.geometry.attributes.position
     glutes.forEach((b,i)=>attr.array.set(b.x,i*b.x.length))
     attr.needsUpdate=true
   }
   seatMesh.visible=!!lower&&!!seat
   if(seat)seatMesh.position.set(0,seat-1.5,hipDrive.seatZ)
   for(let i=0;i<2;i++){
     const arrow=arrows[i+2]
     arrow.visible=!!lower&&display.vectors
     if(arrow.visible){
       const b=glutes[i],v=new V(...b.force)
       arrow.position.copy(b.marker());arrow.position.z-=1.6
       arrow.setLength(clamp(v.length()*1.6,2,14),1.5,.9)
       arrow.setDirection(v.normalize())
     }
   }
   if(lower&&!detailed){
     lower.geo.attributes.position.array.set(lower.geo.attributes.original.array)
     const inverse=mesh.visible?inversePelvis.copy(pelvis.matrix).invert().elements:null
     lower.update(display.heat,pads,(pos,rest)=>{
       contour(pos,rest,shape,secondary,true,legs)
       bendLegs(pos,rest,legs,seat,inverse,hipDrive.spread,hipDrive.bank,hipDrive.narrow,hipDrive.seatZ,rig)
     })
     bottom.update(lower.geo,p,time,hipInertia?.drive||drive,pull,replay?.bottom,hipInertia,display.heat)
   }
   const nedoSteps=String(upper.nedo.steps+bottom.nedo.steps)
   if(canvas.dataset.nedoSteps!==nedoSteps)canvas.dataset.nedoSteps=nedoSteps
   handles.update(arms,rig,q)
   if(renderer.shadowMap.enabled)root.traverseVisible(m=>{
     if(m.isMesh&&m.material.depthTest){
       m.castShadow=true
       m.receiveShadow=!!(m.material.isMeshStandardMaterial||m.material.lights)
     }
   })
   const sample=timer.begin(performance.now())
   const originalGeometry=mesh.geometry,originalMaterial=mesh.material
   const nativeSurface=torsoAsset?.native&&mesh.visible
   const mapped=nativeSurface&&globalThis.jiggleMaps&&p.finish==='samSkin'
   const matteSSS=nativeSurface&&p.finish==='hs'&&!display.heat
   if(!mapped&&samAppearance){samAppearance.dispose();samAppearance=null}
   if(!matteSSS&&scatterSkin){scatterSkin.dispose();scatterSkin=null}
   let layers
   try{
     if(mapped&&!display.heat){
       samAppearance??=createSamAppearance(renderer,canvas)
       layers=samAppearance.prepare(mesh,camera,p,torsoAsset,display.mapQuality??display.quality)
       if(layers)materialID='sam'
     }else if(matteSSS){
       scatterSkin??=createHSSkin(renderer)
       layers=scatterSkin.prepare(mesh,camera,p)
       torsoAsset.caps.material.color.setHex(hsColor).multiplyScalar(.69)
       materialID='hs'
     }
     if(torsoAsset&&canvas.dataset.material!==materialID)canvas.dataset.material=materialID
     if(layers){
       if(canvas.dataset.sssLevels!==String(layers))canvas.dataset.sssLevels=String(layers)
     }else if(canvas.dataset.sssLevels)delete canvas.dataset.sssLevels
     render(scene,camera,p,aim)
   }finally{
     // Picking, dynamics and overlays keep the original indexed mesh.
     mesh.geometry=originalGeometry;mesh.material=originalMaterial
     if(sample)timer.end()
   }
 }
 // Plot a rolling second of torso-relative surface displacement in 3D.
 const trails=arrows.map((_,i)=>{
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(new Float32Array(3*241),3))
   const trail=new T.Line(geo,new T.LineBasicMaterial({color:i%2?0x55e5c7:0xb394ff,transparent:true,depthTest:false}))
   trail.renderOrder=2;trail.frustumCulled=false;(i<2?root:pelvis).add(trail)
   return trail
 })
 function paths(enabled,series,last,now){
   trails.forEach((trail,i)=>{
     const b=i<2?bodies[i]:glutes[i-2]
     trail.visible=enabled&&!!b&&(i>=2||mesh.visible||aofieFull?.group.visible===true)
     if(trail.visible){
       const local=trail.parent.worldToLocal(camera.position.clone())
       trail.visible=i<2?local.z>-14:local.z<14
     }
     if(!trail.visible)return
     const pos=trail.geometry.attributes.position,origin=b.baseline
     let n=0
     for(let j=last;j>=0&&n<pos.count;j--){
       const sample=series[j].sample??series[j]
       if(sample.t<now-1)break
       const v=sample[i<2?'data':'hip']?.[0]?.[i%2]
       if(v)pos.setXYZ(n++,origin.x+v[0]*.1,origin.y+v[1]*.1,origin.z+v[2]*.1)
     }
     trail.geometry.setDrawRange(0,n)
     pos.needsUpdate=true
   })
 }
 const ray=new T.Raycaster()
 function pick(e){
   const bounds=canvas.getBoundingClientRect()
   ray.setFromCamera({x:(e.clientX-bounds.left)/bounds.width*2-1,y:1-(e.clientY-bounds.top)/bounds.height*2},camera)
   return ray
 }
 function hit(e,fabric=false,details){
   const r=pick(e)
   const result=r.intersectObjects([mesh,hips].filter(m=>m.visible),false)[0]
   if(fabric){
     const cloth=[upper.pick(r,details),bottom.pick(r)].filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]
     if(cloth&&(!result||cloth.distance<=result.distance+.05)){
       cloth.side=garmentSide(cloth)
       return cloth
     }
     return
   }
   if(!result)return
   // Press, grab and grip pick the skin under a garment. A panel that spans
   // both sides can have a very different material coordinate at this pixel.
   const lower=result.object===hips
   const native=!lower&&torsoAsset?.native?torsoAsset.source:null
   const point=(lower?pelvis:root).worldToLocal(result.point),normal=result.normal.normalize()
   const side=materialSide(result,native?.neutral)
   const {a,b,c}=result.face
   const attached=native&&!!(native.attach[a]||native.attach[b]||native.attach[c])
   return {point,normal,lower,side,attached}
 }
 function planePoint(e,origin,lower=false){
   const frame=lower?pelvis:root
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V()),frame.localToWorld(origin.clone()))
   return frame.worldToLocal(pick(e).ray.intersectPlane(plane,new V()))
 }
 const handles=poseHandles(root,ground,pick,camera)
 function getCamera(choice){return {choice,yaw,pitch,distance,portrait}}
 function matchCamera(view){
   if(yaw===view.yaw&&pitch===view.pitch&&distance===view.distance&&portrait===view.portrait)return
   yaw=view.yaw;pitch=view.pitch;distance=view.distance;portrait=view.portrait
   cameraUpdate()
 }
 return {timer,installHD,torsoSource,getCamera,matchCamera,handles,root,pelvis,mesh,clothing,paths,quality(q){quality=q;resize()},setLower,rebuild,draw,viewpoint,hit,planePoint,cameraRotation:camera.quaternion,
   rotate(dx,dy){yaw-=dx*.009;pitch=clamp(pitch+dy*.009,-1.54,1.54);cameraUpdate()},
   zoom(d){distance=clamp(distance*Math.exp(.001*d),.43,1.75);cameraUpdate()}}
}
