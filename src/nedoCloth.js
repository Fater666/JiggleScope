import {createWorld} from 'nedo-web-sim'
import {nedoMesh} from './nedoMesh.js'

function fabric(d,p){
  const tight=d.rigid?1:p.taut*.01
  const triKe=7+34*tight
  return {triKe,triKa:2*triKe,edgeKe:.0001+.0018*tight*(1-.8*p.folds*.01*d.slack),
    density:d.rigid?.32:d.id===6?.12:.2,dampingRate:d.skirt?4:9,strainDamping:.002}
}

// Metres on the GPU, centimetres in Drape. The moving contact surface
// supplies attachment targets, never the rest metric of the garment.
function panel(world,d,p){
  const {positions,triangles,nodes}=nedoMesh(d)
  const initial=positions.slice(),pins=[],free=[]
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i]
    for(let j=0;j<3;j++)initial[3*i+j]=(d.base[a+j]+d.offset[a+j])*.01
    if(d.anchor[a]>=.95)pins.push(i)
    else free.push(i)
  }
  const body=world.addCloth({positions,triangles,initialPositions:initial,pinnedVertices:pins,
    material:fabric(d,p),preserveRestCurvature:true,selfContact:false})
  const springs=free.map(i=>{
    const a=nodes[i],k=d.skirt?.08:d.rigid?.8:.35
    return world.addSpring({body,vertexIndex:i,target:[initial[3*i],initial[3*i+1],initial[3*i+2]],
      stiffness:k+3*d.anchor[a]})
  })
  const pinTargets=new Float32Array(3*pins.length),targets=new Float32Array(3*free.length)
  const stream=body.createReadbackStream(),output=new Float32Array(positions.length)
  const reference=new Float32Array(d.base.length),offset=reference.slice()
  let taut=p.taut,folds=p.folds
  return {stream,
    submit(p){
      if(taut!==p.taut||folds!==p.folds){
        body.setMaterial(fabric(d,p))
        taut=p.taut;folds=p.folds
      }
      reference.set(d.base)
      for(let i=0;i<pins.length;i++){
        const a=nodes[pins[i]]
        for(let j=0;j<3;j++)pinTargets[3*i+j]=.01*reference[a+j]
      }
      if(pins.length)body.setPinTargets(pins,pinTargets)
      // Feed back the last contact-corrected position. Sliding changes the
      // attachment in material space, and a pointer grab travels with it.
      for(let i=0;i<free.length;i++){
        const a=nodes[free[i]]
        for(let j=0;j<3;j++){
          const b=a+j
          targets[3*i+j]=.01*(reference[b]+.55*d.offset[b]+.45*d.slide[b])
        }
      }
      world.setSpringTargets(springs,targets)
    },
    receive(){
      if(!stream.consumeLatest(output))throw Error('NeDO readback failed')
      for(let i=0;i<nodes.length;i++){
        const a=nodes[i]
        for(let j=0;j<3;j++){
          const delta=100*output[3*i+j]-reference[a+j]
          if(!Number.isFinite(delta)||Math.abs(delta)>50)throw Error('Invalid NeDO displacement')
          offset[a+j]=delta
        }
      }
      d.neural=offset
    },
    dispose(){d.neural=null;stream.dispose()}
  }
}

// One world per outfit. A dress shares one step and one readback boundary
// across its panels. Skin and inter-panel collisions stay in Drape.
export class NedoCloth {
  constructor(create=createWorld){
    this.create=create
    this.reset()
  }
  reset(status='idle'){
    this.pending=null
    for(const part of this.parts??[])part.dispose()
    this.parts=null
    this.world?.dispose()
    this.world=null
    this.steps=this.submitted=this.elapsed=0
    this.status=status
  }
  fail(error){
    console.warn('NeDO · falling back to classic cloth',error)
    this.reset('fallback')
  }
  async start(){
    this.status='loading'
    const token=this.pending={}
    try{
      // Let the library own the GPU device so disposal also releases the
      // device-loss handlers and pipeline cache for a discarded outfit.
      const world=await this.create({precision:'auto',preloadPipelines:['cloth'],
        fixedDt:1/180,maxSubsteps:6,solverIterations:5,kinematicInterpolation:true,contact:{selfContact:false}})
      if(this.pending!==token){world.dispose();return}
      this.world=world
      if(world.device?.adapterInfo?.isFallbackAdapter){this.reset('fallback');return}
      world.device?.addEventListener('uncapturederror',event=>{
        if(this.world===world)this.fail(event.error)
      })
      for(const event of ['deviceLost','nanDetected'])world.on(event,()=>{
        if(this.world===world)this.fail(event)
      })
    }catch(error){
      if(this.pending===token)this.fail(error)
    }
  }
  update(d,skirt,p,elapsed,drive,removal,replay){
    const active=p.clothSolver==='nedo'&&!replay
    if(!active||d.fit||d.open||d.hand||removal){
      const status=active?'interaction':'idle'
      if(this.status!==status)this.reset(status)
      return
    }
    if(this.status==='interaction')this.reset()
    if(this.status==='idle'){
      if(this.create===createWorld&&!globalThis.navigator?.gpu)this.status='fallback'
      else if(elapsed)this.start()
    }
    const {world}=this
    if(!world||!elapsed)return
    try{
      if(!this.parts){
        this.parts=[panel(world,d,p)]
        if(skirt)this.parts.push(panel(world,skirt,p))
      }
      this.elapsed+=elapsed
      // Bound queue depth to one frame. A delayed result must be relative
      // to its own body sample, not to the next frame's moving surface.
      if(this.parts.some(part=>part.stream.inFlight)){
        if(this.elapsed>1)throw Error('NeDO readback timed out')
        return
      }
      if(this.submitted){
        for(const part of this.parts)part.receive()
        this.steps=this.submitted
        this.status='ready'
      }
      world.setGravity([.01*drive[0],.01*drive[1],.01*drive[2]])
      for(const part of this.parts)part.submit(p)
      const count=world.advance(this.elapsed)
      this.elapsed=0
      this.submitted=count?world.stepCount:0
      if(count)for(const part of this.parts){
        if(!part.stream.scheduleReadback())throw Error('NeDO readback unavailable')
      }
    }catch(error){this.fail(error)}
  }
}
