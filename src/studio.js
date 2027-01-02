import {pixelRatio,compactSurface,gpuTimer} from './renderBudget.js'
import {isCharacter,isStock} from './figureLibrary.js'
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
import {lights} from './stage.js'
import {lightUniforms,sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'
import {torsoModes} from './settings.js'
import {gait} from './performance.js'
import {prepareSurface,createSculpture} from './sculpt.js'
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
 const base=platform(),upper=layers(root,material.uniforms)
 const clothing={
   reset(){upper.reset()},
   repair(){upper.repairStocking()},
   undoTear(){return upper.undoTear()},
   get hasUndoTear(){return upper.hasUndoTear},
   get tearCount(){return upper.tearCount},
   snapshot(live){return upper.snapshot(live)},
   get status(){return upper.nedo.status}
 }
 let compact=false,previousMode,torsoSurface
 function replaceSurfaces(next){
   compact=next
   clothing.reset()
   mesh.geometry.dispose()
   model=createSculpture(bodies,torsoSurface,compact)
   mesh.geometry=model.geo
 }
 const ground=new T.Group()
 ground.add(base)
 const setLights=lights(scene,renderer)
 const stage=new T.Group()
 stage.add(root)
 scene.add(stage,ground)
 let scatterSkin,samAppearance
 let aofie,torsoAsset,applyPosture,garmentSurface,clothSamples

 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 root.add(mesh)
 const arrows=[0xb394ff,0x55e5c7].map(color=>{
   const arrow=new T.ArrowHelper(new V(0,1,0),new V(),7,color)
   root.add(arrow);return arrow
 })
 const wire=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x64ffe1,transparent:true,opacity:.59,depthTest:false}))
 wire.renderOrder=1
 root.add(wire)
 let yaw,pitch,distance,model,bodies,framing=1,center=0,torsoWidth=137,profileMode,sectionZ=0
 const aim=new V()
 function viewpoint(name){
   ;[yaw,pitch]=({default:[.32,.115],front:[0,0],side:[Math.PI/2,0],raised:[1.29,.68],opposite:[-Math.PI/2,0],back:[Math.PI,0],top:[0,1.54]})[name]
   distance=1
   cameraUpdate()
 }
 function cameraUpdate(){
   const mobileFocus=camera.aspect<1.12&&matchMedia('(max-width:900px)').matches
   const sheetOpen=mobileFocus&&!!document.body.dataset.panel
   const room=mobileFocus?(sheetOpen?.9:.84):clamp(1-114/Math.max(canvas.clientHeight,1),.52,.8)
   if(mobileFocus)aim.set(0,(sheetOpen?3.2:1.6)+center,sectionZ)
   else aim.set(0,-2.6+center,sectionZ)
   // Reserve the left tool strip and chart without tracking the oscillation.
   if(profileMode==='bend')aim.z-=8
   else if(profileMode&&!mobileFocus){
     const shift=profileMode==='bounce'?9*clamp((1.65-camera.aspect)/.45,0,1):5*clamp((1.25-camera.aspect)/.55,0,1)
     aim.x-=shift*Math.cos(yaw)
     aim.z+=shift*Math.sin(yaw)
   }
   const r=(mobileFocus?Math.max((sheetOpen?124:134)*framing,104/camera.aspect):
     Math.max(178*framing*.8/room,torsoWidth/camera.aspect))*distance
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
 function rebuild(next,surface,light=compact,p){
   const fitted=isCharacter(p?.figure)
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
   torsoSurface=surface||prepareSurface(next,true)
   model=createSculpture(next,torsoSurface,compact)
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
 function draw(p,display,pads,swing,time,drive,pull,replay,inertia,phase,posture){
   p=gait(p)
   const lighting=setLights(p,material.uniforms,camera)?'aofie':'studio'
   if(canvas.dataset.lighting!==lighting)canvas.dataset.lighting=lighting
   // A fitted garment keeps its topology through drags, recording and replay.
   // Auto may change resolution freely, but never refits a garment mid-stride.
   const dressed=p.cloth||p.pasties
   if(!torsoAsset&&!display.lockMesh&&!pull&&!pads.length){
     const change=!dressed||previousMode!==display.quality
     const light=compactSurface(display.quality,distance,quality,compact)
     if(change&&light!==compact)replaceSurfaces(light)
     previousMode=display.quality
   }
   const shown=torsoAsset?p.figure+'-torso':'lab'
   if(canvas.dataset.model!==shown)canvas.dataset.model=shown
   stage.updateMatrixWorld(true)
   const profile=['sample','v121','bounce','bend'].includes(p.mode)?p.mode:null
   const growth=torsoAsset?.native?0:clamp((Math.cbrt(p.breastSize/100)-1)/.9574,0,1)
   const sceneOutfit=p.cloth&&p.garment==='aofie'
   const item=!sceneOutfit||torsoAsset?.native?outfit(p):null
   const inspection=p.mode==='gravityPose'
   const supine=p.mode==='supine'
   const zCenter=supine?(item?.skirt?6.8:-5):inspection?(item?.skirt?-6.8:7)*Math.sin(p.poseAngle*Math.PI/180):0
   // Frame the complete stroke without following the moving torso.
   const supineWidth=(item?.skirt?213:165)+.39*p.amplitude
   const width=(supine?supineWidth:inspection?(item?.skirt?201:156):profile==='bounce'?231:profile?186+.21*p.amplitude:torsoAsset?168:137)+growth*(profile?32:50)
   if(torsoWidth!==width||profile!==profileMode||sectionZ!==zCenter){
     sectionZ=zCenter
     profileMode=profile
     torsoWidth=width
     cameraUpdate()
   }
   const range=p.mode==='takeoff'?p.amplitude/100:p.mode==='jump' ? Math.min(1,1/(.8*p.freq*p.speed))**2*p.amplitude/100 : 0
   const verticalStroke=supine?supineWidth*Math.abs(Math.sin(pitch)*Math.cos(yaw))/168:0
   const target=Math.max(verticalStroke,(item?.skirt?1.29:1)+.54*range+(profile ? .32 : .14)*growth)
   const offset=supine?2.6:item?.skirt?-6.5:profile?-10*growth:torsoAsset?6-growth*1.6:0
   if(Math.abs(framing-target)>.001||Math.abs(center-offset)>.01){
     center+=.18*(offset-center)
     framing+=.18*(target-framing)
     cameraUpdate()
   }
   base.position.y=-22*range+2.5*center-4*growth
   const u=material.uniforms
   u.baseTint.value.fromArray(({jade:[.38,.82,.73],graphite:[.34,.38,.48],clay:[.85,.51,.43]})[p.finish]||[.71,.765,.83])
   u.heat.value=+display.heat;u.cloth.value=item?.id||0
   if(item)setTint(u.tint.value,p.tint)
   if(p.censor)u.anatomy.value.set(0,0,0)
   else{
     u.covered.value.set(+covered(p,-1),+covered(p,1))
     u.anatomy.value.set(p.nippleDiameter/20,p.nippleHeight/10,p.areolaDiameter/20)
     setTint(u.nippleTint.value,p.nippleTint)
     setTint(u.areolaTint.value,p.areolaTint)
   }
   u.stiffness.value=.9+p.elastic*.024
   wire.visible=display.wire&&!bodies[0].sets
   mesh.material=torsoAsset?.material||material
   material.transparent=wire.visible
   for(let i=0;i<2;i++){
     const {tip,x,force}=bodies[i],arrow=arrows[i]
     arrow.visible=display.vectors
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
   model.update(display.heat,pads)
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
   upper.update(fabricSource,item,patches?p:{...p,pasties:''},swing,time,drive,pull,replay,inertia)
   canvas.dataset.garment=item?p.garment:''
   const nedoSteps=String(upper.nedo.steps)
   if(canvas.dataset.nedoSteps!==nedoSteps)canvas.dataset.nedoSteps=nedoSteps
   if(renderer.shadowMap.enabled)root.traverseVisible(m=>{
     if(m.isMesh&&m.material.depthTest){
       m.castShadow=!m.material.transparent
       m.receiveShadow=!!(m.material.isMeshStandardMaterial||m.material.lights)
     }
   })
   const sample=timer.begin(performance.now())
   const originalGeometry=mesh.geometry,originalMaterial=mesh.material
   const nativeSurface=torsoAsset?.native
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
     renderer.render(scene,camera)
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
   trail.renderOrder=2;trail.frustumCulled=false;root.add(trail)
   return trail
 })
 function paths(enabled,series,last,now){
   trails.forEach((trail,i)=>{
     const b=bodies[i]
     trail.visible=enabled&&!!b
     if(trail.visible){
       const local=trail.parent.worldToLocal(camera.position.clone())
       trail.visible=local.z>-14
     }
     if(!trail.visible)return
     const pos=trail.geometry.attributes.position,origin=b.baseline
     let n=0
     for(let j=last;j>=0&&n<pos.count;j--){
       const sample=series[j].sample??series[j]
       if(sample.t<now-1)break
       const v=sample.data?.[0]?.[i]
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
   const result=r.intersectObjects([mesh],false)[0]
   if(fabric){
     const cloth=upper.pick(r,details)
     if(cloth&&(!result||cloth.distance<=result.distance+.05)){
       cloth.side=garmentSide(cloth)
       return cloth
     }
     return
   }
   if(!result)return
   // Press, grab and grip pick the skin under a garment. A panel that spans
   // both sides can have a very different material coordinate at this pixel.
   const native=torsoAsset?.native?torsoAsset.source:null
   const point=root.worldToLocal(result.point),normal=result.normal.normalize()
   const side=materialSide(result,native?.neutral)
   const {a,b,c}=result.face
   const attached=native&&!!(native.attach[a]||native.attach[b]||native.attach[c])
   return {point,normal,side,attached}
 }
 function planePoint(e,origin){
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V()),root.localToWorld(origin.clone()))
   return root.worldToLocal(pick(e).ray.intersectPlane(plane,new V()))
 }
 function getCamera(choice){return {choice,yaw,pitch,distance}}
 function matchCamera(view){
   if(yaw===view.yaw&&pitch===view.pitch&&distance===view.distance)return
   yaw=view.yaw;pitch=view.pitch;distance=view.distance
   cameraUpdate()
 }
 return {timer,torsoSource,getCamera,matchCamera,root,mesh,clothing,paths,quality(q){quality=q;resize()},rebuild,draw,viewpoint,hit,planePoint,cameraRotation:camera.quaternion,
   rotate(dx,dy){yaw-=dx*.009;pitch=clamp(pitch+dy*.009,-1.54,1.54);cameraUpdate()},
   zoom(d){distance=clamp(distance*Math.exp(.001*d),.43,1.75);cameraUpdate()}}
}
