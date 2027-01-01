// node tools/native-check.mjs [figures] [sizes] [motions] [ticks per sample]
// Comma-separated lists or "all". Tests the solver and the displayed surface
// independently. Default 120 Hz. MILK='{}' uses 60 Hz and locks the source preset.
// Optional CYCLES=10. PROBE=onePush or twoPush also drives the comparison tool.
import {nativeTorso,nativeShape,nativeSets} from '../src/nativeTorso.js'
import {nativeArray} from '../src/nativeTorsoData.js'
import {displayFilter} from '../src/nativeView.js'
import {galleryStart,nativeProfile,magicProfile,milkStudy,milkProfile} from '../src/settings.js'
import {VamTissue} from '../src/vamTissue.js'
import {stepBreasts,probeContacts,frontPress} from '../src/breastContact.js'
import {chestInspection} from './native-inspection.mjs'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'
import {AOFIE_Y} from '../src/aofieBinding.js'
import {createAofiePosture} from '../src/aofiePosture.js'
import {TorsoFrame} from '../src/motion.js'
import {positionRig} from '../src/hips.js'
import {sampleTorso,torsoClips} from '../src/torsoClips.js'
import {figureKeys} from '../src/figureLibrary.js'
import {Object3D,Quaternion,Vector3} from 'three'
import {createChecker} from './triangle-check.mjs'
const list=(i,all)=>!process.argv[i]||process.argv[i]==='all'?all:process.argv[i].split(',')
const sizes=list(3,[55,100,150,300,500,750]).map(Number)
const modes=list(4,Object.keys(torsoClips)),interval=Number(process.argv[5]||12)
const faces=nativeArray('faces')
const checker=createChecker(faces,nativeTorso('victoria').neutral)
checker.select(new Uint8Array(21556).fill(1))
const cycles=Number(process.env.CYCLES||1)
const study=process.env.MILK?milkProfile({...milkStudy,...JSON.parse(process.env.MILK)}):null
const dt=1/(study?.hz??120),root=new Object3D(),turn=new Quaternion(),pose=new Float64Array(6)
const triNormal=(x,i,j,k)=>{
  const a=x[j]-x[i],b=x[j+1]-x[i+1],c=x[j+2]-x[i+2]
  const d=x[k]-x[i],e=x[k+1]-x[i+1],f=x[k+2]-x[i+2]
  return [b*f-c*e,c*d-a*f,a*e-b*d]
}
function measureTurns(rest,ref){
  const triangles=[]
  for(let q=0;q<faces.length;q+=3){
    const a=faces[q],b=faces[q+1],c=faces[q+2]
    if(!(ref.attach[a]||ref.attach[b]||ref.attach[c]))continue
    if(ref.shoulder[a]||ref.shoulder[b]||ref.shoulder[c])continue
    triangles.push([3*a,3*b,3*c,...triNormal(rest,3*a,3*b,3*c)])
  }
  return x=>{
    let count=0
    for(const [i,j,k,a,b,c] of triangles){
      const [u,v,w]=triNormal(x,i,j,k)
      if(u*a+v*b+w*c<=0)count++
    }
    return count
  }
}
const metrics={frames:0,crossings:0,controlAcross:0,displayAcross:0,furthestAcrossCm:0,sternumDriftCm:0,turned:0,driftCm:0,nonFinite:0}
const count=(v,field)=>{
  if(!v.every(Number.isFinite))metrics.nonFinite++
  const hits=checker.test(v)
  if(hits.length&&process.env.DETAIL)console.log(field,checker.faces(hits[0]))
  return hits.length
}
const outer=nativeSets.filter(s=>s.side===1&&s.group===1)
for(const figure of list(2,figureKeys))for(const breastSize of sizes){
  const ref=nativeTorso(figure,breastSize,study),filter=displayFilter(ref)
  const raw=nativeShape(figure,breastSize,study)
  const span=j=>{
    const v=outer.map(s=>raw[3*s.target+j])
    return (Math.max(...v)-Math.min(...v)).toFixed(3)
  }
  const posture=createAofiePosture(ref,AOFIE_Y)
  const p=study?{...study,figure,breastSize}:process.env.TITTYMAGIC?magicProfile({...galleryStart,figure,breastSize,TittyMagic:JSON.parse(process.env.TITTYMAGIC)}):nativeProfile({...galleryStart,figure,breastSize})
  const bodies=[-1,1].map(s=>new VamTissue(p,s,ref))
  const surface=prepareVamSurface(ref,bodies,p),model=createSculpture(bodies,surface)
  const rest=model.geo.attributes.original.array,x=model.geo.attributes.position.array
  const turns=measureTurns(rest,ref),chest=chestInspection(ref,rest)
  let samples=0,intersections=0,shown=0,turned=0,drift=0
  const ranges={}
  for(const mode of modes){
    p.mode=mode
    const period=torsoClips[mode].duration/dt,n=Math.round(cycles*period),frame=new TorsoFrame()
    const orient=i=>{
      sampleTorso(mode,i*dt,pose)
      positionRig(root,null,pose,turn,p)
      return frame.sample(root.matrix,dt,p)
    }
    for(let j=-2;j<=0;j++)orient(j)
    const initial=new TorsoFrame().sample(root.matrix,dt,p),g=initial.drive
    initial.settling=true
    for(const b of bodies)b.resetSlide()
    for(let i=0;i<Math.ceil(.8/dt);i++)stepBreasts(bodies,dt,p,g,[],initial)
    const probe=bodies[1],tip=probe.tip
    let low=Infinity,high=-Infinity
    function inspect(t,press=false){
      samples++
      model.update(samples%2===0)
      const posed=x.slice()
      posture(posed,mode,2*Math.PI*t/(study?period:n))
      for(const b of bodies)for(const [k,s] of b.sets.entries()){
        for(let j=0;j<3;j++)drift=Math.max(drift,Math.abs(b.x[k*3+j]-posed[s.target*3+j]))
      }
      const label=figure+' '+breastSize+' '+mode+' '+t+(press?' press':'')
      chest.observe(posed)
      intersections=Math.max(intersections,count(posed,label))
      turned=Math.max(turned,turns(x))
      filter(posed)
      chest.observe(posed,true)
      shown=Math.max(shown,count(posed,label+' display'))
      return posed
    }
    let final
    for(let i=0;i<=n;i++){
      if(i){
        const rotation=orient(i)
        const contacts=process.env.PROBE?probeContacts(bodies,process.env.PROBE,i*dt):
          mode==='frontPress'?frontPress(bodies,2*Math.PI*((i/period)%1),p.radius,torsoClips[mode].depth):[]
        stepBreasts(bodies,dt,p,rotation.drive,contacts,rotation)
      }
      low=Math.min(low,probe.x[tip+1]);high=Math.max(high,probe.x[tip+1])
      if(i%interval===0||i===n)final=inspect(i)
    }
    ranges[mode]=+(high-low).toFixed(3)
    if(!['sample','takeoff','milk'].includes(mode))continue
    const index=probe.sets[tip/3].target*3,origin=new Vector3().fromArray(final,index)
    const normal=new Vector3().fromArray(probe.normal,tip)
    const ball=origin.addScaledVector(normal,p.radius-1.5-p.push-.025*p.pressure).toArray()
    for(let i=1;i<=85;i++){
      stepBreasts(bodies,dt,p,g,i<=25?[{ball}]:[])
      if(i%5===0)inspect(n,true)
    }
  }
  model.geo.dispose()
  metrics.frames+=samples
  metrics.crossings+=intersections+shown
  for(const [key,value] of Object.entries(chest.metrics))metrics[key]=Math.max(metrics[key],value)
  metrics.turned+=turned
  metrics.driftCm=Math.max(metrics.driftCm,drift)
  console.log(figure,breastSize,'outer XY cm',span(0),span(1),'frames',samples,'max intersect control/display',intersections,shown,'chest',JSON.stringify(chest.metrics),'turned',turned,'drift cm',drift.toExponential(2),'Y range cm',JSON.stringify(ranges))
}
console.log(JSON.stringify(metrics))
if(metrics.nonFinite||metrics.sternumDriftCm>1e-5||metrics.crossings||metrics.driftCm>1e-5||metrics.turned)process.exitCode=1
