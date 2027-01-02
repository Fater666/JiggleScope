import {kernels} from './kernels.js'
import {renderBudget,pixelScale,compactSurface} from './renderBudget.js'
import {graphics} from './graphics.js'
import {newHipDrive,positionRig,lowerOutfit,hipBodies,hipParameters,contactHips,advanceLegs} from './hips.js'
import {BodyDynamics} from './dynamics.js'
import {bodyOptions,lookDefaults,artOptions,sceneDefaults,sceneLightDefaults} from './appearance.js'
import {editor} from './editor.js'
import {comparison,peer} from './comparison.js'
import {video} from './video.js'
import {gait,spinePose,motionFields} from './performance.js'
import {footTarget} from './skeleton.js'
import {VamTissue} from './vamTissue.js'
import {stepBreasts,probeContacts,frontPress} from './breastContact.js'
import {isCharacter,isStock,isTorsoOnly,torsoFigures} from './figureLibrary.js'
import {initial,hipShape,isTorsoMode,galleryStart,jumpStudy,gravityStudy,rangeStudy,contactStudy,supineStudy,usesVam} from './settings.js'
import {TorsoPlayer,torsoClips} from './torsoClips.js'
import {ui,icon,notice,plot,$,updateClothSolverStatus} from './ui.js'
import {studio} from './studio.js'
import {controls} from './control.js'
import {Tissue} from './physics.js'
import {TorsoFrame,advancePose} from './motion.js'
import {PhoneMotion} from './gyro.js'
import {readConfiguration,samMapDefaults} from './share.js'
import {physxStart} from './hsPanel.js'
import {hsDefaults} from './hsSkin.js'
import {releasePerson,storeSurface,replaySurface} from './personRig.js'
import {reportSolver} from './solverPanel.js'
import {milkEdition,limitedCredit} from './milk.js'
import {nativeProfile,magicProfile,magicStudy,milkStudy,milkProfile} from './settings.js'
import {personDefaults} from './vamParameters.js'
import {installWorkbench} from './workbench.js'
import {createPersonComponents} from './personComponents.js'

const shared=peer?window.frameElement.initialB:readConfiguration(location.hash)
const workbench=milkEdition&&!peer&&!new URLSearchParams(location.search).has('classic')
const people=workbench&&globalThis.jiggleMaps?createPersonComponents():null
const jumpDemo=!peer&&!shared&&document.documentElement.hasAttribute('data-jump-demo')
const gravityDemo=!peer&&!shared&&document.documentElement.hasAttribute('data-gravity-demo')
const experiment=!peer&&!shared&&document.documentElement.hasAttribute('data-experiment')
const phone=new PhoneMotion()
const contactDemo=!peer&&!shared&&document.documentElement.hasAttribute('data-contact-demo')
const nativeDemo=document.documentElement.hasAttribute('data-vam-physics')
const magicDemo=document.documentElement.hasAttribute('data-tittymagic')
const supineDemo=!peer&&!shared&&(magicDemo||nativeDemo||document.documentElement.hasAttribute('data-supine-demo'))
const startProfile=globalThis.jigglePhysX?physxStart():milkEdition?milkStudy:magicDemo?magicStudy:supineDemo?supineStudy:contactDemo?contactStudy:experiment?rangeStudy:gravityDemo?gravityStudy:jumpDemo?jumpStudy:galleryStart
const originalDemo=['jump-demo','gravity-demo','contact-demo','experiment','supine-demo'].some(k=>document.documentElement.hasAttribute('data-'+k))
const nativeUI=peer?!!shared?.BreastControl:!originalDemo||!!shared?.BreastControl
const magicUI=peer?!!shared?.TittyMagic:!!shared?.TittyMagic||(nativeUI&&!nativeDemo)
function prepare(values){
 if(!milkEdition)return magicUI?magicProfile(values):nativeUI?nativeProfile(values):values
 const profile={...hsDefaults,...(globalThis.jiggleMaps?samMapDefaults:{}),...values}
 // Stored local presets may be shared with the launches without a texture pack.
 if(!globalThis.jiggleMaps&&profile.finish==='samSkin')profile.finish=globalThis.jigglePhysX?'hs':'ice'
 return milkProfile({...profile,engine:globalThis.jigglePhysX?(values.engine??'physx'):'lab'})
}
const p=prepare({...initial,...(shared??startProfile)}),state={lower:[],bodies:[],replay:false},display={nodes:{anchors:false,influences:false,xray:false,links:true,mesh:false,original:false},quality:'auto',wire:false,heat:false,vectors:false,paths:false}
const scene=studio($('view'),$('axes')),root=scene.root
const controller=controls(scene,$('view'),p,state,notice)
let playing=true,recording=false,time=0,phase=0,credit=0,changed=0
let frames=[],samples=[],savedLive,resumeFabric,index=0,recordTime=0
const pose=new Float64Array(6),poseV=pose.slice()
const torsoFrame=new TorsoFrame(),hipFrame=new TorsoFrame()
const hipMatrix=root.matrix.clone()
let hipInertia
const legs=[0,0],hipDrive=newHipDrive()
let seat=0,lowerDirty=0,region
let drive=[0,-981,0],clothInertia
const dynamics=new BodyDynamics()
const visualKeys=Object.keys({...bodyOptions,...lookDefaults,...artOptions,...sceneDefaults,...sceneLightDefaults,...(globalThis.jiggleMaps?samMapDefaults:{})})
const swing=[0,0],swingRate=[0,0]
const transition={}
let postureBlend=null
const player=new TorsoPlayer()
let linked
const substeps=[]
function motion(dt){
 if(linked){
   const step=linked.steps.find(s=>s.time>=time+dt-1e-7)
   currentInput=(step||linked).applied??[]
   applyMotion(step||linked)
   return
 }
 poses.advance(dt)
 if(isTorsoMode(p.mode)){
   if(transition.mode!==p.mode){
     postureBlend={fromMode:transition.mode,fromPhase:phase,blend:0}
     player.start(p,controller.pose,pose,true)
     transition.mode=p.mode
     poseV.fill(0)
   }
   phase=player.advance(p,controller.pose,dt,pose)
   if(postureBlend){
     const u=player.mix
     if(u===1)postureBlend=null
     else postureBlend.blend=u**3*(10+u*(-15+6*u))
   }
   setPose(pose,controller.turn.advance(dt))
   return
 }
 if(isTorsoMode(transition.mode))postureBlend={fromMode:transition.mode,fromPhase:phase,blend:0}
 const motionPrefs=gait(p)
 phase+=Math.PI*2*dt*motionPrefs.freq*motionPrefs.speed
 const target=p.mode==='gyro'?phone.drivePose(controller.pose,dt,p,performance.now()):controller.pose
 if(transition.mode!==motionPrefs.mode){
   transition.legs=legs.slice()
   if(state.lower.length){
     const previous={...p,mode:transition.mode||'rest'}
     hipDrive.footStart=[-1,1].map(side=>footTarget(previous,phase,side,pose,hipDrive))
   }
 }
 if(motionPrefs.beltStride&&state.lower.length){
   // Counter the belt slope, with a slight uphill trunk lean.
   const forward=target.slice()
   forward[3]+=1.25*Math.atan(p.incline/100)
   advancePose(phase,motionPrefs,forward,dt,pose,poseV,transition)
 }else advancePose(phase,motionPrefs,target,dt,pose,poseV,transition)
 if(state.lower.length){
   advanceLegs(legs,motionPrefs,phase,dt,hipDrive,transition)
   seat=0
   if(p.mode==='sit'){
     // The contact plane and visible seat share pelvis-local coordinates.
     hipDrive.pitch=-pose[3]
     hipDrive.seatZ=-28-pose[2]
     seat=-82.6-pose[1]
   }
 }
 if(postureBlend){
   const u=transition.progress??1
   if(u>=1)postureBlend=null
   else postureBlend.blend=u*u*(3-2*u)
 }
 setPose(spinePose(pose,poses.current(),p),controller.turn.advance(dt))
}
function setPose(a,turn=controller.turn.current,prefs=p){
 positionRig(root,scene.pelvis,a,turn,prefs,hipDrive)
}
let probe=null,lastContact=-Infinity,currentInput=[]
function selectProbe(mode){
 probe=mode?{mode,start:time}:null
 for(const id of ['onePush','twoPush'])$(id).setAttribute('aria-pressed',String(id===mode))
}
// Freeze just the Person's secondary motion in torso space. Animation,
// rendering, cloth and other subjects continue on the same scene clock.
const frozen=()=>p.personPhysics===false&&usesVam(p)
function tick(dt,contacts){
 motion(dt)
 if(linked?.samePerson)contacts=currentInput
 else currentInput=contacts
 // The static tilt control changes the orientation of gravity without
 // treating a fast slider drag as a throw or a sudden torso acceleration.
 if(p.mode==='gravityPose')torsoFrame.reset()
 const inertia=torsoFrame.sample(root.matrix,dt,p)
 if(!linked&&p.mode==='gyro')phone.applyAcceleration(inertia,p.shakeGain,scene.cameraRotation,torsoFrame.inverse)
 if(state.lower.length){
   hipInertia=hipFrame.sample(hipMatrix.multiplyMatrices(root.matrix,scene.pelvis.matrix),dt,p)
   if(!linked&&p.mode==='gyro')phone.applyAcceleration(hipInertia,p.shakeGain,scene.cameraRotation,hipFrame.inverse)
 }
 drive=inertia.drive
 clothInertia=inertia
 // A damped pendulum at the hem, relative to the moving waist.
 for(let j=0;j<2;j++){
   const q=j*2
   const drive=inertia.drive[q]+32*inertia.accel[q+3]
   swingRate[j]=(swingRate[j]+dt*(.31*drive-53*swing[j]))/(1+dt*8)
   swing[j]=Math.max(-6,Math.min(6,swing[j]+dt*swingRate[j]))
 }
 const data=[[],[],[]],hip=[[],[],[]]
 const removal=controller.pull?.removal
 function record(body,b,data,oldV){
   const velocity=body.marker(body.vel)
   if(!oldV)velocity.set(0,0,0)
   data[0][b]=body.marker().sub(body.baseline).multiplyScalar(10).toArray()
   data[1][b]=velocity.toArray()
   data[2][b]=oldV?velocity.sub(oldV).multiplyScalar(.01/dt).toArray():[0,0,0]
 }
 if(frozen()){
   state.contact=null
   state.bodies.forEach((body,b)=>record(body,b,data,null))
 }else if(region!=='butt'){
   const before=state.bodies.map(body=>body.marker(body.vel))
   const test=linked?linked.probe:probe
   const currentMotion=linked?.motion??p
   const impulses=test?probeContacts(state.bodies,test.mode,time+dt-test.start):
     milkEdition&&currentMotion.mode==='frontPress'?frontPress(state.bodies,phase,p.radius,
       torsoClips.frontPress.depth*currentMotion.amplitude/100):[]
   state.contact=stepBreasts(state.bodies,dt,p,inertia.drive,impulses.length?contacts.concat(impulses):contacts,inertia,removal?.lower?1:removal?.support)
   if(milkEdition&&contacts.some(c=>c.ball))$('view').dataset.press=state.bodies.some(b=>b.pressing)?'active':'outside'
   else if(milkEdition&&$('view').dataset.press)delete $('view').dataset.press
   if(state.contact?.depth)lastContact=time+dt
   state.bodies.forEach((body,b)=>record(body,b,data,before[b]))
 }
 if(state.lower.length){
   state.lower.forEach((body,b)=>{
     const oldV=body.marker(body.vel),params=hipParameters(p,legs[b],seat,hipDrive,b)
     if(removal&&(removal.lower||['dress','suit'].includes(lowerOutfit(params))))params.hipSupport*=removal.support
     body.step(dt,params,hipInertia.drive,contacts,hipInertia)
     record(body,b,hip,oldV)
   })
   contactHips(state.lower)
   dynamics.step(dt,p,inertia,hipInertia,legs,state.lower)
 }
 time+=dt
 const limit=state.bodies.some(b=>b.joint?.atLimit)
 const guard=state.bodies.some(b=>b.joint?.protected)
 samples.push({t:time,data,hip,limit,guard})
 if(samples.length>1100)samples.splice(0,100)
}
function snapshot(){
 return {...Object.fromEntries(visualKeys.map(k=>[k,p[k]])),region:p.region,secondaryPose:dynamics.x.slice(),
   time,phase,posture:postureBlend&&{...postureBlend},q:poses.current(false),sway:p.sway,beltSpeed:p.beltSpeed,incline:p.incline,stature:p.stature,breadth:p.breadth,reach:p.reach,breath:p.breath,heelHeight:p.heelHeight,hipDrive:{...hipDrive,load:hipDrive.load.slice()},legs:legs.slice(),seat,bottom:p.bottom,bottomTint:p.bottomTint,bottomFolds:p.bottomFolds,bottomTight:p.bottomTight,
   tilt:p.tilt,hipTurn:p.hipTurn,hipRoll:p.hipRoll,finish:p.finish,hsIntensity:p.hsIntensity,hsRadius:p.hsRadius,swing:swing.slice(),pose:pose.slice(),turn:controller.turn.current.clone(),contact:controller.snapshot(),
   physicalSurface:storeSurface(state.bodies[0]),
   bodies:[...state.bodies,...state.lower].map(b=>({x:Float32Array.from(b.x),force:b.force,slide:b.motion?b.slide.slice():undefined,flatten:b.flatten})),sample:samples.at(-1),
   fit:p.fit,peeled:p.peeled,action:controller.pull?.action?{...controller.pull.action}:null,
   cloth:p.cloth,clothSolver:p.clothSolver,garment:p.garment,tint:p.tint,pasties:p.pasties,patchSize:p.patchSize,patchTint:p.patchTint,
   censor:p.censor,nippleDiameter:p.nippleDiameter,nippleHeight:p.nippleHeight,areolaDiameter:p.areolaDiameter,nippleTint:p.nippleTint,areolaTint:p.areolaTint,
   taut:p.taut,folds:p.folds,elastic:p.elastic,mode:p.mode,freq:p.freq,speed:p.speed,amplitude:p.amplitude,poseAngle:p.poseAngle}
}
function showFrame(f){
 replaySurface(state.bodies[0],f.physicalSurface)
 time=f.time;Object.assign(hipDrive,f.hipDrive,{load:f.hipDrive.load.slice()});legs.splice(0,2,...f.legs);seat=f.seat;setPose(spinePose(f.pose,f.q,f),f.turn,f)
 ;[...state.bodies,...state.lower].forEach((b,i)=>{
   b.x.set(f.bodies[i].x);b.force=f.bodies[i].force
   if(f.bodies[i].slide)b.slide.set(f.bodies[i].slide)
   if(b.joint)b.flatten=f.bodies[i].flatten
 })
}
function pause(value){
 playing=!value
 state.paused=value
 icon($('play'),playing?'pause':'play');$('play').title=playing?'Pause (Space)':'Play (Space)'
}
function stopRecord(){
 recording=false;$('record').classList.remove('active');$('record').title='Start recording replay'
 $('replay').disabled=!frames.length
}
function lockSettings(value){
 $('region').disabled=value
 $('figure').disabled=value
 if($('gyroQuick'))$('gyroQuick').disabled=value
 for(const section of $('settings').children)if(section.id!=='output')section.inert=value
}
function exitReplay(){
 if(!state.replay)return
 state.replay=false;showFrame(savedLive)
 if(state.bodies[0]?.px)state.bodies[0].px.replay=null
 scene.clothing.reset()
 resumeFabric=savedLive.fabric
 savedLive=null
 $('replay').classList.remove('selected');$('record').disabled=false
 lockSettings(false)
}
function reset(keepMotion=false){
 releasePerson(state.bodies)
 exitReplay();stopRecord()
 lastContact=-Infinity
 if(!keepMotion||!state.bodies[0]?.joint)selectProbe(null)
 resumeFabric=null
 scene.clothing.reset()
 controller.clear()
 if(!keepMotion){
   Object.assign(hipDrive,newHipDrive());legs.fill(0);seat=0
   controller.pose.fill(0)
   controller.turn.reset()
   pose.fill(0);poseV.fill(0);setPose(pose)
   time=phase=0
   transition.mode=null;postureBlend=null
 }
 credit=0;samples=[]
 dynamics.reset();swing.fill(0);swingRate.fill(0)
 torsoFrame.reset();hipFrame.reset();hipInertia=null
 for(const b of [...state.bodies,...state.lower]){b.resetSlide();b.x.set(b.rest);b.vel.fill(0);b.force=[0,0,0]}
 const dt=1/p.hz
 let load=[-100*p.ax,-100*(p.gravity+p.ay),-100*p.az]
 if(p.mode==='gravityPose'&&!keepMotion){
   pose[3]=p.poseAngle*Math.PI/180
   transition.mode=p.mode;transition.progress=1
   setPose(pose)
 }
 if(isTorsoMode(p.mode)&&!keepMotion){
   player.start(p,controller.pose,pose,false)
   transition.mode=p.mode
   // Prime both derivatives across the loop seam. Settle in the starting
   // orientation using gravity alone, without an upright-to-prone impulse.
   for(let i=-2;i<=0;i++){
     player.read(p.mode,i*dt*player.speed,pose)
     setPose(pose)
     torsoFrame.sample(root.matrix,dt,p)
   }
 }
 let settleFrame
 const oriented=isTorsoMode(p.mode)||p.mode==='gravityPose'
 if(oriented||state.bodies[0]?.joint){
   const frame=new TorsoFrame().sample(root.matrix,dt,p)
   load=frame.drive
   if(state.bodies[0]?.joint)settleFrame={...frame,settling:true}
   if(oriented){drive=load;clothInertia=undefined}
 }
 for(let i=0;i<Math.ceil(.8*p.hz);i++)state.contact=stepBreasts(state.bodies,dt,p,load,[],settleFrame)
 for(const b of state.bodies)b.baseline=b.marker()
 settleLower()
}
function settleLower(){
 const params=hipParameters(p)
 for(const b of state.lower){
   for(let i=0;i<Math.ceil(.55*p.hz);i++)b.step(1/p.hz,params,[-100*p.ax,-100*(p.gravity+p.ay),-100*p.az])
   b.baseline=b.marker()
 }
}
function buildLower(){
 lowerDirty=0
 const switched=region!==p.region
 region=p.region
 state.lower=region==='breasts'?[]:hipBodies(p)
 scene.setLower(state.lower,p)
 if(switched){restoreHD();autoCamera=true}
 if(autoCamera)frameMode(p.mode)

}
let worker,pending,revision=0,workerFailed=false
function rebuild(keepMotion=false){
 releasePerson(state.bodies)
 revision++
 frames=[];exitReplay()
 if(nativeUI&&usesVam(p))Object.assign(p,prepare(p))
 state.bodies=[-1,1].map(s=>usesVam(p)?new VamTissue(p,s,scene.torsoSource(p)):new Tissue(p,s))
 scene.rebuild(state.bodies,undefined,p.region==='full',compactSurface(display.quality,p.region,1,1),p)
 buildLower()
 reset(keepMotion);changed=0
}
function requestSurface(lower=false){
 if(pending)return
 if(workerFailed){rebuild(true);return}
 try{
   if(!worker){
     const url=URL.createObjectURL(new Blob([RESIZE_SOURCE],{type:'text/javascript'}))
     worker=new Worker(url)
     URL.revokeObjectURL(url)
     worker.onmessage=({data})=>{
       const job=pending
       pending=null
       if(!job||job.revision!==revision)return
       if(data.failed){worker.onerror();return}
       const next=job.params.lower?hipBodies(job.params):[-1,1].map(side=>new Tissue(job.params,side))
       next.forEach((b,i)=>{
         const previous=(job.params.lower?state.lower:state.bodies)[i]
         b.x.set(data.settled[i])
         if(playing&&previous.count===b.count){
           b.vel.set(previous.vel)
           b.slide.set(previous.slide);b.slideSpeed.set(previous.slideSpeed)
           if(b.layers){
             b.layers.x.set(previous.layers.x);b.layers.v.set(previous.layers.v)
           }
           b.offset.set(previous.offset);b.offsetSpeed.set(previous.offsetSpeed)
           for(let j=0;j<b.x.length;j++)b.x[j]=b.rest[j]+previous.x[j]-previous.rest[j]
         }
       })
       controller.clear()
       frames=[];stopRecord();samples=[]
       if(job.params.lower){state.lower=next;scene.setLower(next,p,data)}
       else{state.bodies=next;scene.rebuild(next,data,undefined,undefined,job.params)}
       next.forEach((b,i)=>{b.baseline=b.marker(data.settled[i])})
     }
     worker.onerror=()=>{workerFailed=true;pending=null;rebuild(true)}
   }
   const staticLoad=!lower&&isTorsoMode(p.mode)?new TorsoFrame().sample(root.matrix,1/p.hz,p).drive:null
   pending={params:{...p,lower,staticLoad},revision}
   worker.postMessage(pending.params)
   if(lower)lowerDirty=0
   else changed=0
 }catch{
   pending=null;workerFailed=true;rebuild(true)
 }
}
function change(key,val){
 if(key==='personPhysics'&&!val){
   selectProbe(null)
   delete $('view').dataset.press
 }
 if(['figure','region','mode','binding','jointMode'].includes(key)&&p[key]!==val)selectProbe(null)
 if(isTorsoOnly(p.figure)&&((key==='region'&&val!=='breasts')||(key==='binding'&&val!=='vam'))){
   notice(torsoFigures[p.figure]+' supports VaM upper body only; switch figures for other views')
   return false
 }
 if(key==='engine'||key==='binding'||key==='jointMode'){
   if(recording||state.replay){notice('Finish recording or replay first');return false}
   if(val!==p[key]){
     if(key==='engine')selectProbe(null)
     if(key==='binding')people?.switchTo(p,{binding:val})
     p[key]=val
     // Both modes use the same local motion clock. Discard history tied to
     // the old topology, but preserve the current motion and playback rate.
     rebuild(true)
   }
 }
 if(key==='figure'){
   if(recording||state.replay){notice('Finish recording or replay before switching figures');return false}
   if(val!==p.figure){
     if(isTorsoOnly(val)&&p.region!=='breasts'){notice('Switch to Chest view first');return false}
     const binding=isTorsoOnly(val)||isStock(val)&&!isCharacter(p.figure)?'vam':p.binding
     const previousMode=p.mode
     const restored=people?.switchTo(p,{figure:val,binding})
     p.binding=binding
     if(isCharacter(val)&&p.region==='full')controller.choose('orbit')
     if(isStock(val)){
       p.censor=true
       if(p.region==='full'){p.cloth=false;p.bottom='none'}
     }
     controller.clear()
     frames=[];stopRecord()
     p.figure=val
     if(!restored&&nativeUI&&!p.milkLock)Object.assign(p,personDefaults(val))
     // A different clip needs its own starting pose and inertia history.
     rebuild(previousMode===p.mode)
   }
 }
 if((key==='region'||(key==='figure'&&!isCharacter(val)))&&!recording&&!peer&&$('compareView')?.dataset.match)$('closeB').click()
 if(key==='mode'||(key==='region'&&!recording))poses.close(key==='region')
 if(key==='mode'&&(isTorsoMode(val)||isTorsoMode(p.mode)||val==='gravityPose'||p.mode==='gravityPose')){
   controller.clear()
   if(autoCamera&&$('camera').value!=='custom')frameMode(val)
 }
 if(['garment','bottom','pasties','patchSize','refit'].includes(key))controller.clear()
 if(key==='garment'&&p.region==='breasts'&&isCharacter(p.figure)&&!!val!==p.cloth){
   if(recording||state.replay){notice('Finish recording or replay first');return false}
   // Garments are a separate layer on the native solver. Keep its current
   // state, phase, pose and contacts when the garment is switched.
   if(!usesVam(p))changed=performance.now()
 }
 if(key==='garment'||key==='refit')p.fit=0
 if(key==='pasties'||key==='refit')p.peeled=0
 if(key==='region'||(state.lower.length&&(key==='grid'||Object.hasOwn(hipShape,key)))){
   if(recording){notice('Finish recording before changing the mesh');return false}
   if(key==='region'&&val!==p.region)people?.switchTo(p,{region:val})
   lowerDirty=performance.now()
   $('replay').disabled=true
 }
 if(['breastSize','samShape','samFat','samImprint','sag','fullness','size','asym','height','depth','spacing','roundness','grid'].includes(key)){
   if(recording){notice('Finish recording before changing the mesh');return false}
   if(usesVam(p)){
     // The surface never changes topology. Update the target rest shape
     // without replacing the Aofie mesh with the worker's regular cage.
     frames=[];stopRecord()
     if(!playing||['breastSize','samShape','samFat','samImprint'].includes(key))changed=performance.now()
   }else changed=performance.now()
   $('replay').disabled=true
 }
 return true
}
const panels=ui(p,change,values=>{
 poses.close(false);exitReplay()
 // Links, presets and undo carry an explicit profile. Save the outgoing
 // person without replacing any of the incoming snapshot's values.
 people?.remember(p)
 Object.assign(p,{fit:0,peeled:0},prepare(values))
 rebuild()
},phone,{play:()=>pause(false),locked:()=>recording||state.replay})
if(people)panels.onSync(()=>people.sync(p))
for(const id of ['onePush','twoPush'])$(id).onclick=()=>{
 if(linked||state.replay)return
 selectProbe(probe?.mode===id?null:id)
 if(probe&&!playing)pause(false)
}
const restoreHD=graphics(p,display,scene,controller,panels,notice,peer)
let prior
const poses=editor(scene,peer,{
 pause,
 enter(){
   if(recording||linked){notice('Finish recording or disable motion sync first');return false}
   prior={mode:p.mode,freq:p.freq,playing}
   p.mode='rest'
   reset();pause(true);panels.sync()
   return true
 },
 leave(restore){
   if(restore){p.mode=prior.mode;p.freq=prior.freq;panels.sync()}
   pause(!prior.playing);setPose(pose)
   torsoFrame.reset();hipFrame.reset()
 }
})
function motionSnapshot(current,q){
 return {
   probe:state.replay?null:probe,
   fraction:playing&&!recording&&!state.replay?Math.min(1,credit*p.hz):1,
   applied:currentInput,
   time,phase:current.phase??phase,posture:state.replay?current.posture:postureBlend&&{...postureBlend},q:q&&{...q,editing:false},turn:(current.turn??controller.turn.current).clone(),
   pose:(current.pose??pose).slice(),lower:!!state.lower.length,legs:legs.slice(),seat,
   hipDrive:{...hipDrive,load:hipDrive.load.slice()},
   motion:Object.fromEntries(motionFields.map(k=>[k,current[k]]))
 }
}
function applyMotion(s){
 phase=s.phase;pose.set(s.pose)
 if(s.lower){
   Object.assign(hipDrive,s.hipDrive,{load:s.hipDrive.load.slice()})
   legs.splice(0,2,...s.legs);seat=s.seat
 }else if(state.lower.length){
   advanceLegs(legs,gait({...p,...s.motion}),phase,1/p.hz,hipDrive)
   seat=0
 }
 setPose(spinePose(pose,s.q,p),s.turn)
}
const compare=comparison(panels,()=>({...p,censor:true}),s=>{
 if(s&&isTorsoMode(s.motion.mode)&&p.region!=='breasts'){
   s=null
   const host=window.frameElement.ownerDocument
   host.getElementById('linkMotion').checked=false
   notice('Select Chest in window B before syncing torso clips')
 }
 if(!!linked!==!!s){
   if(s){exitReplay();stopRecord();controller.clear()}
   else{transition.mode=null;poseV.fill(0)}
   torsoFrame.reset();hipFrame.reset();credit=0
   document.body.classList.toggle('linked',!!s)
   $('settingsB').textContent=s?'B · Synced':'B · Settings'
 }
 if(s?.syncCamera&&s.camera){
   scene.matchCamera(s.camera)
   $('camera').value=s.camera.choice
 }
 document.body.classList.toggle('syncCamera',!!s?.syncCamera)
 linked=s
},frame,()=>{
 if(recording||state.replay)return false
 reset()
 substeps.length=0
 return true
})
$('settings').prepend($('figureTools'),$('feel'),$('sizeControl'),$('nodePanel'))
if(milkEdition){
 $('settings').prepend($('figureTools'),$('milkScene'),$('mode').closest('details'),$('sizeControl'),$('nodePanel'))
}
const capture=peer?null:video(compare)
let autoCamera=true
function frameMode(mode){
 const profile={milk:'default',sample:'side',gravityPose:'side',supine:'raised',v121:'side',bounce:'opposite',v101:'front',bend:'side'}
 const name=p.region==='breasts'&&profile[mode]||'default'
 $('camera').value=name
 scene.viewpoint(name)
 if(milkEdition&&(mode==='milk'||mode==='frontPress')&&p.region==='breasts'){
   scene.rotate(-59,1)
   if(window.innerWidth>=1040)scene.zoom(-155)
   else if(window.innerHeight>window.innerWidth)scene.zoom(-170)
 }
}
rebuild()
if(!peer&&shared!==undefined)notice(shared?'Loaded shared settings':'Invalid settings link; loaded defaults')
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
 if(b.dataset.tool!=='orbit')selectProbe(null)
 controller.choose(b.dataset.tool)
})
$('camera').onchange=()=>{
 autoCamera=false
 if($('camera').value==='custom')return
 if(!state.replay&&(!isTorsoMode(p.mode)||Math.abs(controller.turn.current.w)<1-1e-12)){
   controller.turn.reset()
   setPose(pose)
   torsoFrame.reset();hipFrame.reset();hipInertia=null
 }
 scene.viewpoint($('camera').value)
}
$('focus').onclick=()=>{
 $('camera').value='default';$('camera').onchange()
 autoCamera=true;frameMode(linked?.motion.mode??(state.replay?frames[index].mode:p.mode))
}
$('toggleNodes').onclick=()=>$('wire').click()
for(const key of Object.keys(display.nodes)){
 const button=$('node-'+key)
 button.onclick=()=>{
   display.nodes[key]=!display.nodes[key]
   button.setAttribute('aria-pressed',String(display.nodes[key]))
 }
}
const overlays=['wire','heat','vectors','paths']
for(const key of ['surface',...overlays])$(key).onclick=()=>{
 if(key==='surface')overlays.forEach(k=>display[k]=false)
 else display[key]=!display[key]
 for(const k of overlays)$(k).classList.toggle('selected',display[k])
 $('surface').classList.toggle('selected',!overlays.some(k=>display[k]))
 $('scale').hidden=!display.heat
 $('toggleNodes').setAttribute('aria-pressed',String(display.wire))
 $('toggleNodes').textContent=display.wire?'Hide Nodes':'Show Nodes'
 $('nodeDetails').hidden=!display.wire||!usesVam(p)
}
$('play').onclick=()=>{
 if(state.replay&&!playing&&index===frames.length-1){index=0;showFrame(frames[0])}
 pause(playing)
}
$('reset').onclick=()=>reset()
$('step').onclick=()=>{
 pause(true)
 if(state.replay)showFrame(frames[index=Math.min(index+1,frames.length-1)])
 else advance(1/p.hz)
}
$('record').onclick=()=>{
 if(recording){stopRecord();notice('Recording finished — ready to replay');return}
 if(changed||pending||lowerDirty)rebuild(true)
 frames=[{...snapshot(),fabric:scene.clothing.snapshot()}];recordTime=time;recording=true;pause(false)
 $('record').classList.add('active');$('record').title='Stop recording';$('replay').disabled=true
 notice('Recording (up to 30 s)')
}
$('replay').onclick=()=>{
 if(state.replay){exitReplay();pause(false);return}
 if(!frames.length)return
 controller.clear();savedLive={...snapshot(),fabric:scene.clothing.snapshot(true)};state.replay=true;index=0;credit=0
 lockSettings(true);$('record').disabled=true;$('replay').classList.add('selected')
 showFrame(frames[0]);pause(false);notice('Playing replay — click again to exit')
}
window.onkeydown=e=>{
 if(e.key==='Escape'&&!$('modal').open){controller.clear();return}
 if(linked||$('modal').open||['INPUT','SELECT'].includes(e.target.tagName)||e.target.closest('[data-reset-for]'))return
 if(e.code==='Space'){e.preventDefault();$('play').click()}
 if(e.code==='Period')$('step').click()
 if(e.code==='KeyR')reset()
 if(e.code==='KeyF')$('focus').click()
 if(/^[1-8]$/.test(e.key))document.querySelectorAll('[data-tool]')[+e.key-1].click()
}
function advance(dt){
 tick(dt,controller.contacts(dt))
 if(compare.syncing())substeps.push(motionSnapshot(p,poses.current()))
 if(recording&&time-frames.at(-1).time>=1/60-.00001){
   frames.push(snapshot())
   if(time-recordTime>=30){stopRecord();notice('Reached 30 s recording limit')}
 }
}
const budget=renderBudget(matchMedia('(pointer:coarse)').matches)
// Compare the two surface markers in the torso frame. Average the left
// and right peak-to-peak spans over the most recent full clip period.
function jointReadout(current){
 if(globalThis.jigglePhysX)reportSolver(state.bodies,$('view'),state.replay)
 const joint=state.bodies[1]?.joint
 if(joint){
   const output=$('contactState'),active=time-lastContact<.10
   const status=state.replay?'Replay':frozen()?'Physics frozen':display.wire&&display.nodes.original?'Original morph':
     state.bodies[0].meshControls?.allowSelfCollision===false?'Self collision off':
     state.bodies[0].px?'PhysX · Cross collision on':
     (active?'Contact':'Separated')+' · Cross '+((state.contact?.across??0)*10).toFixed(1)+' mm'
   if(output.textContent!==status)output.textContent=status
   output.classList.toggle('active',active&&!state.replay)
   $('onePush').disabled=$('twoPush').disabled=!!linked||frozen()
 }
 if(joint&&!$('jointDetails').hidden){
   const kg=joint.getMass(current)
   const text='Primary joint mass  '+kg.toFixed(3)+' kg'
   if($('jointMass').textContent!==text)$('jointMass').textContent=text
   const diagnostic=$('jointLimits')
   diagnostic.hidden=!!state.replay
   if(!state.replay&&$('experimentPanel').open){
     let hits=0,guards=0,n=0
     for(let i=samples.length-1;i>=0&&samples[i].t>time-1+1e-7;i--){
       n++;hits+=+samples[i].limit;guards+=+samples[i].guard
     }
     const percent=k=>Math.round(100*k/Math.max(1,n))+'%'
     const message='Last 1 s · Limit '+percent(hits)+' · Guard '+percent(guards)
     if(diagnostic.textContent!==message)diagnostic.textContent=message
   }
 }
 const badge=$('figureBadge')
 if(milkEdition){
   const show=(current.mode==='frontPress'||$('view').dataset.press==='active'||document.body.classList.contains('solverPair')||(linked?.samePerson&&!linked.supportPair))&&
     usesVam(current)&&!state.replay&&!(display.wire&&display.nodes.original)
   const physical=state.bodies[0]?.px
   if(physical?.rig){
     const a=state.bodies[1]
     const rig=physical.rig
     $('view').dataset.d6=String(rig.space.joints.length-24)
     $('view').dataset.impact=a.impact.toFixed(4)
     $('view').dataset.axial=a.joint.state[2].toFixed(4)
     $('view').dataset.backForce=a.px.force.length().toFixed(4)
     if(show){
       const [l,r]=state.bodies.map(b=>b.px.read(rig.surface))
       const stats='W '+((l.width+r.width)/2).toFixed(2)+' cm · Vol '+((l.ratio+r.ratio)*50).toFixed(1)+'%'
       if(badge.dataset.section!==stats)badge.dataset.section=stats
       if(badge.dataset.travel)delete badge.dataset.travel
       return
     }
   }else if($('view').dataset.d6){for(const k of ['d6','impact','axial','backForce'])delete $('view').dataset[k]}
   if(show&&state.bodies.every(b=>b.protect?.readVolume)){
     const [a,b]=state.bodies.map(b=>b.protect.readVolume())
     const stats='W '+((a.width+b.width)/2).toFixed(2)+' cm · Vol '+((a.ratio+b.ratio)*50).toFixed(1)+'%'
     if(badge.dataset.section!==stats)badge.dataset.section=stats
     if(badge.dataset.travel)delete badge.dataset.travel
     return
   }
   if(badge.dataset.section)delete badge.dataset.section
 }
 if((current.mode==='gravityPose'||current.mode==='supine'&&document.body.classList.contains('gravityPair'))&&badge.dataset.scheme&&usesVam(current)&&!state.replay){
   const distance=state.bodies.reduce((sum,b)=>sum+b.x[b.tip+2]-b.referenceDepth,0)/2
   badge.dataset.distance=distance.toFixed(3)
   const text='Wall offset '+(distance>=.005?'+':'')+(Math.abs(distance)<.005?0:distance).toFixed(2)+' cm'
   if(badge.dataset.travel!==text)badge.dataset.travel=text
   return
 }
 if(badge.dataset.distance)delete badge.dataset.distance
 const clip=torsoClips[current.mode]
 const comparing=milkEdition&&usesVam(current)&&(peer||$('stage').classList.contains('comparing'))
 if((!badge.dataset.scheme&&!comparing)||!clip||state.replay){
   if(badge.dataset.travel)delete badge.dataset.travel
   return
 }
 const axis=current.mode==='sample'||current.mode==='milk'?2:1,period=clip.duration/current.speed
 const left=[Infinity,-Infinity],right=[Infinity,-Infinity]
 let count=0
 for(let i=samples.length-1;i>=0&&samples[i].t>time-period+1e-7;i--){
   const pair=samples[i].data[0]
   if(!pair[0]||!pair[1])break
   const l=pair[0][axis],r=pair[1][axis]
   left[0]=Math.min(left[0],l);left[1]=Math.max(left[1],l)
   right[0]=Math.min(right[0],r);right[1]=Math.max(right[1],r)
   count++
 }
 const span=(left[1]-left[0]+right[1]-right[0])*.05
 const label=(axis===2?'Z':'Y')+' travel '+(count+1>=period*p.hz?span.toFixed(1)+' cm':'measuring')
 if(badge.dataset.travel!==label)badge.dataset.travel=label
}
let quality=1,automatic=1,lastView=''
let last=performance.now(),stats=last,count=0,chartAt=-1,work=0
function frame(now){
 const start=performance.now()
 const view=[p.region,display.hd,display.quality,p.locationSet,p.lightRig,p.shadows,p.mirror,!!p.aperture,!!p.occlusion].join('/')
 if(lastView!==view){
   lastView=view;budget.reset();automatic=1;count=0;stats=now;work=0
 }
 const nextQuality=pixelScale(display.quality,automatic)
 if(quality!==nextQuality){quality=nextQuality;scene.quality(quality)}
 const elapsed=Math.max(0,Math.min(state.lower.length?.042:.075,(now-last)/1000));last=now
 if(region!==p.region||(lowerDirty&&now>=lowerDirty)){
   if(region!==p.region)rebuild()
   else requestSurface(true)
 }
 if(changed&&now>=changed){
   if(isCharacter(p.figure)&&p.region==='breasts'){
     const old=state.bodies
     const sameBinding=usesVam(p)&&old[0].native
     rebuild(true)
     // Keep momentum when the thumb crosses several sizes in one movement.
     // The solver still starts in equilibrium after clothing or rig changes.
     if(playing&&sameBinding&&!state.bodies[0].px)for(let i=0;i<state.bodies.length;i++){
       const b=state.bodies[i],lastBody=old[i]
       b.slide.set(lastBody.slide)
       b.slideSpeed.set(lastBody.slideSpeed)
       if(b.joint&&lastBody.joint){
         b.joint.state.set(lastBody.joint.state)
         b.joint.velocity.set(lastBody.joint.velocity)
         b.flatten=lastBody.flatten
       }
       b.delta.set(lastBody.delta);b.speed.set(lastBody.speed)
       b.vel.set(lastBody.vel)
       b.driveSurface(p,p.cloth?p.support/100:0)
       for(let j=0;j<b.x.length;j++)b.x[j]=b.aim[j]+b.delta[j]
       if(b.protect?.project)b.protect()
     }
   }
   else requestSurface()
 }
 if(!playing&&!linked&&!recording&&!state.replay&&transition.mode!==p.mode&&
    (isTorsoMode(p.mode)||isTorsoMode(transition.mode)||p.mode==='gravityPose'||transition.mode==='gravityPose'))reset()
 if(!state.replay&&!playing)controller.contacts()
 if(linked){
   const dt=1/p.hz
   if(linked.samePerson&&time>linked.time+1e-6)reset()
   if(time>linked.time+1e-6||linked.time-time>(milkEdition?2*dt+1e-7:.12)){
     time=linked.time;torsoFrame.reset();hipFrame.reset();samples=[]
   }
   while(time+dt<=linked.time+1e-7)tick(dt,controller.contacts(dt))
   applyMotion(linked)
 }else if(playing){
   credit+=elapsed*Number($('rate').value)
   if(state.replay){
     while(index+1<frames.length&&frames[index+1].time-time<=credit){
       credit-=frames[index+1].time-time;showFrame(frames[++index])
     }
     if(index===frames.length-1)pause(true)
   }else{
     const dt=1/p.hz
     if(milkEdition)credit=limitedCredit(credit,dt)
     const stepCap=milkEdition?2:Infinity
     for(let n=0;n<stepCap&&credit>=dt;n++){advance(dt);credit-=dt}
   }
 }
 if(state.replay)controller.replay(frames[index].contact)
 const current=linked?{...p,...linked.motion,posture:linked.posture}:state.replay?{...p,...frames[index],censor:p.censor||frames[index].censor}:p
 if(state.bodies[0]?.px)state.bodies[0].px.interpolation=frozen()?1:linked?linked.fraction:
   playing&&!recording&&!state.replay?Math.min(1,credit*p.hz):1
 const q=linked?linked.q:state.replay?current.q:poses.current()
 const a=spinePose(current.pose??pose,q,current)
 if(!state.replay&&!linked){
   poses.refresh()
   if(q||current.region==='full')setPose(a)
 }
 scene.paths(display.paths,state.replay?frames:samples,state.replay?index:samples.length-1,time)
 display.lockMesh=recording||frames.length>0||state.replay
 if(globalThis.jiggleMaps)display.mapQuality=linked?.syncCamera?linked.mapQuality:undefined
 scene.draw(current,display,controller.pads,state.replay?current.swing:swing,time,drive,controller.pull,state.replay?current.fabric:resumeFabric,clothInertia,current.legs||legs,current.seat??seat,hipInertia,hipDrive,current.phase??phase,a,q,current.secondaryPose||dynamics.x,state.replay||linked?current.posture:postureBlend)
 updateClothSolverStatus(scene.clothing.status)
 work+=performance.now()-start
 compare.render(()=>({...motionSnapshot(current,q),steps:substeps,mapQuality:display.quality,camera:scene.getCamera($('camera').value)}))
 substeps.length=0
 capture?.()
 resumeFabric=null
 if(frames.length&&!state.replay&&frames.at(-1).fabric===undefined){
   const fabric=scene.clothing.snapshot()
   for(let i=frames.length-1;i>=0&&frames[i].fabric===undefined;i--)frames[i].fabric=fabric
 }
 const pad=n=>String(Math.floor(n)).padStart(2,'0')
 $('timer').textContent=pad(time/60)+':'+pad(time%60)+'.'+pad(time*100%100)
 jointReadout(current)
 if(now-chartAt>40&&!$('chart').hidden&&!$('chart').classList.contains('mini')){
   plot(state.replay?frames.slice(0,index+1).map(f=>f.sample).filter(Boolean):samples,time)
   chartAt=now
 }
 if(++count&&now-stats>800){
   const fps=count*1000/(now-stats)
   $('fps').textContent=Math.round(fps)+' FPS'
   automatic=budget.sample(fps)
   const canvas=$('view')
   $('renderStats').textContent=Math.round(fps)+' FPS · '+canvas.width+' × '+canvas.height+' · target '+budget.target+(kernels?' · WASM':' · JS')
   const gpu=scene.timer.ms
   $('timeStats').textContent='CPU '+(work/count).toFixed(1)+' ms · GPU '+(gpu===null?'N/A':gpu.toFixed(1)+' ms')
   count=0;stats=now;work=0
 }
 if(!peer)requestAnimationFrame(frame)
}
if(milkEdition&&p.mode==='milk')document.querySelector('[data-axis="2"]').click()
if((supineDemo||milkEdition)&&!peer&&!$('chart').classList.contains('mini'))$('hideChart').click()
if(supineDemo&&document.documentElement.hasAttribute('data-pressure-demo')){
  scene.viewpoint('front')
  scene.rotate(-47,53)
  if(window.innerWidth>=1200)scene.zoom(-210)
  $('camera').value='custom'
  if(window.innerWidth>=1200)$('compareGravity').click()
}
if(contactDemo){
  if(!$('chart').classList.contains('mini'))$('hideChart').click()
  scene.viewpoint('front')
  if(window.innerWidth>=1060)scene.zoom(-245)
  $('camera').value='front'
  selectProbe('onePush')
}
if(experiment){
  $('jointToggle').click()
  $('experimentPanel').open=true
  scene.rotate(-68,-8)
  $('camera').value='custom'
}
if(gravityDemo&&window.innerWidth>=1060){
  if(!$('chart').classList.contains('mini'))$('hideChart').click()
  $('compareGravity').click()
}
if(jumpDemo&&window.innerWidth>=1060){
  if(!$('chart').classList.contains('mini'))$('hideChart').click()
  scene.rotate(-79,-8)
  $('camera').value='custom'
  $('compareJoints').click()
}
if(workbench){
  installWorkbench(p,panels,{notice,icon,locked:()=>recording||state.replay,play:()=>pause(false)})
}
if(!peer)requestAnimationFrame(frame)
