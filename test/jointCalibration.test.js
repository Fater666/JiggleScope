import test from 'node:test'
import assert from 'node:assert/strict'
import {jointCalibration} from '../src/jointCalibration.js'
import {nativeTorso,nativeSets} from '../src/nativeTorso.js'
import {figureKeys} from '../src/figureLibrary.js'

const near=(v,e,tol=2e-6)=>assert.ok(Math.abs(v-e)<tol,v+' expected '+e)

// Independent double-precision spans from the source T-pose plus its morph
// deltas. The stored WebGL coordinates have been rounded to float32.
const sizes=[55,100,150,300,500,750]
const expected={
  victoria:[.541386,.665155,.727505,.936828,1.271623,1.788606],
  danika:[.353009,.446211,.492980,.652105,.919871,1.343395],
  lorraine:[.906054,1.073331,1.149223,1.401427,1.830299,2.480227],
  gia:[.468495,.579355,.634286,.823966,1.133977,1.616682],
  olympia:[.733679,.866849,.933347,1.165852,1.549896,2.135064],
  stephanie:[.574923,.701700,.755690,.960887,1.297259,1.815914],
  adrianna:[.492311,.609324,.668267,.866795,1.185857,1.681019],
  norma:[.539437,.656597,.715930,.920793,1.250810,1.760978],
  aofie:[1.956857,2.217259,2.347412,2.784793,3.448932,4.414948]
}

test('all native presets use their actual single-side volumes through the full dial range',()=>{
  assert.deepEqual(Object.keys(expected).sort(),[...figureKeys].sort())
  for(const figure of figureKeys){
    let previous=0
    for(const [k,size] of sizes.entries()){
      const result=jointCalibration(nativeTorso(figure,size))
      near(result.volumeLitres,expected[figure][k],1e-5)
      assert.ok(result.massKg>previous&&result.massKg<=3)
      near(.15+2.85*result.normalizedMass,result.massKg)
      previous=result.massKg
    }
  }
  near(jointCalibration(nativeTorso('victoria',100)).massKg,.314998)
  near(jointCalibration(nativeTorso('victoria',750)).massKg,1.128447)
  assert.equal(jointCalibration(nativeTorso('danika',55)).massKg,.15)
  assert.equal(jointCalibration(nativeTorso('aofie',750)).massKg,3)
})

test('only 37 native landmarks per side contribute, independent of the contact surface',()=>{
  const asset=nativeTorso('victoria',750)
  const original=asset.original.slice(),rest=asset.rest.slice()
  const initial=jointCalibration(asset)
  const used=new Set()
  const watched=new Proxy(original,{
    get(target,key){
      used.add(Math.floor(Number(key)/3))
      return target[key]
    },
    set(){throw Error('Read-only reference')}
  })
  assert.deepEqual(jointCalibration({original:watched}),initial)
  for(const side of [-1,1]){
    const linked=new Set(nativeSets.filter(s=>s.side===side).flatMap(s=>[s.target,s.anchor,...s.influence]))
    assert.equal([...used].filter(i=>linked.has(i)).length,37)
  }
  assert.equal(used.size,74)
  assert.deepEqual(asset.original,original)
  assert.deepEqual(asset.rest,rest)
})

test('physical units, independent left and right spans, and mean before mass conversion',()=>{
  const asset=nativeTorso('victoria',100)
  const ref=jointCalibration(asset)
  const original=Float64Array.from(asset.original)
  for(let i=0;i<original.length;i+=3){
    if(original[i]>0)original[i]*=2
    original[i]-=55
    original[i+1]+=100
    original[i+2]-=20
  }
  const result=jointCalibration({original})
  near(result.leftLitres,2*ref.leftLitres)
  near(result.rightLitres,ref.rightLitres)
  near(result.volumeLitres,1.5*ref.volumeLitres)
  near(result.massKg,ref.massKg*1.5**1.29)
  assert.throws(()=>jointCalibration({original:new Float32Array(12)}),/landmark/)
})
