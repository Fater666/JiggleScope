import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {milkStudy,milkProfile} from '../src/settings.js'
import {milk,limitedCredit,samArray} from '../src/milk.js'
import {exportPhysics,importPhysics,personDefaults} from '../src/vamParameters.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {nativeTorso,nativeShape} from '../src/nativeTorso.js'
import {displaySections} from '../src/nativeSections.js'
import {sampleTorso} from '../src/torsoClips.js'
import {VamTissue} from '../src/vamTissue.js'
import {vamNodes} from '../src/vamNodesData.js'
import {stepBreasts,probeContacts} from '../src/breastContact.js'
import {createChecker} from '../tools/triangle-check.mjs'
import {pressureTrace} from '../tools/measure-sam-pressure.mjs'
import {measureStroke} from '../tools/measure-stroke.mjs'

const near=(a,b,eps=1.e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const base=milkProfile(milkStudy)
const sam=nativeTorso('sam')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

test('2.1 author preset preserves all 34 fields at full precision and refuses partial corruption',()=>{
  assert.equal(milk.vapSHA256,'a8613451c00cf4c31ac1a3b504f80a4c57d501d019df4ac06d2e834b349fda2d')
  const original=structuredClone(milk.vap)
  assert.equal(original.storables.reduce((n,o)=>n+Object.keys(o).length-1,0),34)
  const p=importPhysics(original,personDefaults('aofie',true))
  assert.deepEqual(p,personDefaults('sam'))
  assert.deepEqual(exportPhysics(p,.05),original)
  assert.deepEqual(exportPhysics(base),original)
  assert.equal(base.hz,60)
  assert.equal(base.TittyMagic.enabled,false)
  assert.equal(base.BreastPhysicsMesh.softVerticesBackForceMaxForce,50)
  assert.equal(base.geometry.useAuxBreastColliders,false)
  original.storables[1].groupDDamperMultiplier='NaN'
  assert.throws(()=>importPhysics(original,p))
  assert.deepEqual(exportPhysics(p),milk.vap)
})

test('Sam uses native ordered positions, distinct diameter channels, exact reset and both slider endpoints',()=>{
  assert.equal(milk.scale,.92)
  assert.equal(milk.weights['Breast diameter'],-.09877905)
  assert.equal(milk.weights['Breasts Diameter'],.5)
  for(const [key,n] of [['samShape',9],['samFat',5]]){
    const {mapping,value}=milk.sliders[key]
    assert.equal(mapping.length,n)
    for(const [name,a,b,v] of mapping){
      near(a+value*(b-a),v,6.01e-8)
      assert.equal(v,milk.weights[name])
    }
  }
  for(const [settings,digest] of [
    [{},'e9d22a151cfd6b5dc89c04af80421088640e0566d6d784af91254f5ba04552cc'],
    [{samShape:0},'9093276f6191e37fd3a1dd96e1e166fe5b06e015e78975d2a5e14648f8a150c5'],
    [{samShape:1},'137b304e7244a6cd5774b1ec0ba66b24708924184b2645922d0778926fddc951'],
    [{samFat:0},'4214768301c19a4fb7e8764016d3447accb8e6f858aa1d562667ee14a896b240'],
    [{samFat:1},'63688ea294d81a50e78ce3b47be38dd7f2caef9051f6dbd741697ff39b61fc7e']
  ]){
    const x=nativeShape('sam',100,{...settings,samImprint:true})
    assert.equal(x.length,21556*3)
    assert.equal(hash(x),digest)
    const a=nativeTorso('sam',100,settings),checker=createChecker(a.indices,a.neutral)
    checker.select(new Uint8Array(21556).fill(1))
    assert.equal(checker.test(a.rest).length,0)
    assert.equal(a.ids.length,4398)
    assert.equal(a.indices.length,8610*3)
    assert.equal(a.sets.length,222)
    assert.ok(displaySections(a).covers.length)
    assert.equal(a.bones.length,3)
  }
  assert.deepEqual(nativeShape('sam',100,base),samArray('unloaded'))
  assert.deepEqual(nativeShape('sam',100,{...base,samImprint:true}),samArray('sam'))
  assert.throws(()=>nativeShape('sam',100,{samFat:1.01}))
})

test('Each saved impact reconstructs from the corresponding local pectoral travel',()=>{
  for(const side of [-1,1]){
    const d=milk.drivers[side>0?'lPectoral':'rPectoral']
    const weight=milk.weights['Breast Impact Front1 '+(side>0?'Left':'Right')]
    const b=new VamTissue(base,side,sam)
    for(const [localZ,expected] of [[0,0],[3,0],[-4,1],[100*milk.scale*(d.savedZ-d.startZ),weight]]){
      b.joint.state[2]=localZ
      b.driveSurface(base,0)
      near(b.impact,expected,1e-6)
    }
  }
  const saved=milkProfile({...base,samImprint:true}),a=nativeTorso('sam',100,saved)
  const b=new VamTissue(saved,1,a)
  b.joint.state[2]=-2
  b.driveSurface(saved,0)
  assert.equal(b.impact,0)
  assert.ok(readConfiguration(new URL(configurationLink(saved,'file:///standalone.html')).hash).samImprint)
  assert.ok(a.rest[3*b.sets[b.tip/3].target+2]<sam.rest[3*b.sets[b.tip/3].target+2]-1)
})

test('Indentation pushes outward and keeps the measured patch volume through pressure and release',()=>{
  const {rows,start}=pressureTrace('press')
  const pressed=rows[11]
  assert.ok(pressed.width>start.width+.6)
  assert.ok(pressed.crownWidth>start.crownWidth+.4)
  assert.ok(pressed.peakHeight<start.peakHeight-.6)
  assert.ok(rows.at(-1).peakHeight>pressed.peakHeight+.3)
  assert.ok(rows.every(v=>Math.abs(v.ratio-1)<.035&&!v.turned))
})

test('Automatic forward press expands the patch, releases and supports setup links',()=>{
  const {rows}=pressureTrace('frontPress',{},2)
  for(const begin of [0,192]){
    const cycle=rows.slice(begin,begin+192)
    assert.ok(Math.max(...cycle.map(r=>r.width))>cycle[0].width+.5)
    assert.ok(cycle.every(r=>Math.abs(r.ratio-1)<.06&&!r.turned))
  }
  const url=new URL(configurationLink({...base,mode:'frontPress'},'file:///sam.html'))
  assert.equal(readConfiguration(url.hash).mode,'frontPress')
})

test('The closed patch accounts for the rigid drive in each orientation',()=>{
  for(const mode of ['milk','takeoff','supine','sample']){
    const {rows}=pressureTrace(mode,{},3)
    assert.ok(rows.every(v=>Math.abs(v.ratio-1)<.06&&!v.turned),mode)
  }
})

test('Control arrays use the authored masses, regional multipliers, depth and slot inheritance',()=>{
  for(const side of [-1,1]){
    const body=new VamTissue(base,side,sam)
    assert.equal(body.count,111)
    body.step(1/60,base,[0,-981,0])
    near(body.joint.massKg,1.7)
    for(const [i,s] of body.sets.entries()){
      const k=i*3,slot=vamNodes.slots[s.slot]
      near(body.spring[k],80*[.5,.8,.35,.4500001][s.group]*s.localSpring)
      near(body.damper[k],.47*[.5,1,2,.1][s.group])
      near(body.mass[k],.115*(slot.multiplyMassByLimitMultiplier?s.limit:1))
      near(body.limit[k],1.530327*s.limit*sam.freedom[s.target])
      near(body.colliderRadius[k],s.size*(slot.useParentColliderSettings?1.6:slot.colliderRadius))
      near(body.colliderOffset[k],s.size*(slot.useParentColliderSettings?2.3999999:slot.colliderNormalOffset))
    }
  }
})

test('Sharing restores the locked comparison, optional automatic mode and exact Sam dials',()=>{
  for(const figure of ['sam','aofie','victoria']){
    const p=milkProfile({...base,figure,samShape:.8314159,samFat:.71234})
    const link=new URL(configurationLink(p,'file:///offline.html'))
    const restored=milkProfile(readConfiguration(link.hash))
    assert.equal(restored.figure,figure)
    assert.deepEqual(exportPhysics(restored),milk.vap)
    for(const key of ['samShape','samFat','samImprint','milkLock','mode','hz','censor'])assert.equal(restored[key],p[key])
    assert.equal(restored.TittyMagic.enabled,false)
  }
  for(const bad of ['samImprint=1','samShape=1.1','samFat=abc','milkLock=1','samShape=','figure=sam&region=full'])
    assert.equal(readConfiguration('#jl=1&'+bad),null)
})

test('Two-phase inertial test retains endpoint spacing, timing, negative phase and two-step cap',()=>{
  const x=t=>sampleTorso('milk',t,new Float64Array(6))
  const {duration,first}=milk.motion
  near(duration,(2.998811+1.501567)/7.640023)
  near(first,2.998811/7.640023)
  near(x(0)[1]-x(first)[1],.52905)
  near(Math.hypot(x(0)[2]-x(first)[2],.52905),Math.hypot(6.0674,6.0673,.52905))
  near(x(-.04)[2],x(duration-.04)[2])
  const dt=1/60
  for(let i=0;i<200;i++){
    const ratio=i*.25
    const n=limitedCredit(dt*ratio,dt)/dt
    assert.ok(n<3&&n>=0)
    near(n,Math.min(2,Math.floor(ratio))+ratio%1)
  }
})

test('At 60 Hz applied pressure, reaction, release and the long-running paired solver stay bounded',()=>{
  function run(offset,force,aux=false){
    const p={...base,BreastPhysicsMesh:{...base.BreastPhysicsMesh,
      softVerticesColliderAdditionalNormalOffset:offset,softVerticesBackForceMaxForce:force},
      geometry:{useAuxBreastColliders:aux}}
    const bodies=[-1,1].map(s=>new VamTissue(p,s,sam)),b=bodies[1],tip=b.tip
    const advance=(contacts=[])=>stepBreasts(bodies,1/60,p,[0,-981,0],contacts)
    for(let i=0;i<60;i++)advance()
    const ball=[0,1,2].map(j=>b.x[tip+j]+b.normal[tip+j]*(p.radius-2.6))
    let feedback=0
    for(let i=0;i<9;i++){
      advance([{ball}])
      feedback=Math.max(feedback,Math.hypot(...b.joint.feedback))
    }
    const impact=b.x[tip+2]
    for(let t=0;t<300;t++){
      advance(t<180?probeContacts(bodies,'onePush',t/60):[])
      for(const body of bodies){
        assert.ok(body.x.every(Number.isFinite))
        assert.ok(Math.hypot(...body.slide)<25)
      }
    }
    return {impact,feedback}
  }
  const ref=run(.007999999,50)
  assert.ok(ref.feedback>0)
  assert.notEqual(ref.impact,run(0,50).impact)
  assert.notEqual(ref.impact,run(.007999999,0).impact)
  assert.notEqual(ref.impact,run(.007999999,50,true).impact)
  for(const mode of ['milk','supine','takeoff','sample','jump']){
    const motion=measureStroke({...base,mode},5)
    assert.ok(Object.values(motion).every(Number.isFinite))
    assert.ok(motion.upper-motion.lower>.05&&motion.upper-motion.lower<35)
  }
})
