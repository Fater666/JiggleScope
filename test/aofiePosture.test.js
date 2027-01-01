import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAofiePosture} from '../src/aofiePosture.js'
import {postures} from '../src/aofiePostureData.js'
import {torsoClips} from '../src/torsoClips.js'

const asset={
  rest:new Float32Array([-21.5,8,2,20,9,-1,2,-18.4,7,6,3,4]),
  shoulder:[1,.5,0,0],attach:[0,.05,0,1]
}
const cycle=2*Math.PI,offset=7.1
function frame(){
  const xyz=asset.rest.slice()
  for(let i=1;i<xyz.length;i+=3)xyz[i]+=offset
  xyz[5]+=.6 // The right shoulder must retain this local tissue displacement.
  return xyz
}
function near(a,b,tol=5e-6){
  assert.equal(a.length,b.length)
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<tol,i+' got '+a[i]+' expected '+b[i])
}

// ElasticTorso ClipPlayer + bindPosture on this fixture at 38.15% of each cycle.
// These are source-local coordinates, before applying JiggleLab's rig offset.
const samples={
  sample:[-20.459274,5.186382,-.203355,19.555716,7.399424,-1.985404,2,-18.4,7],
  takeoff:[-15.812769,22.344007,.70683,20.609344,15.344745,.528919,2,-18.219078,7.14144],
  groove:[-22.498142,11.027372,2.715354,21.321215,12.841164,.172628,3.260114,-17.711439,7.106239],
  v101:[-21.620678,7.703326,1.670184,20.041422,8.899757,-.529268,2,-18.4,7],
  v121:[-16.108559,22.470282,.501126,18.760963,14.605811,1.843985,2,-18.4,7],
  bounce:[-16.446491,22.038147,1.096496,19.017551,14.381735,1.763289,2,-18.4,7]
}
test('ten shoulder and waist channels retain all six original posture tracks',()=>{
  const apply=createAofiePosture(asset,offset)
  for(const [mode,expected] of Object.entries(samples)){
    assert.equal(Buffer.from(postures[mode],'base64').byteLength,40*torsoClips[mode].count)
    const xyz=frame()
    apply(xyz,mode,.3815*cycle)
    near(xyz.slice(0,9),expected.map((v,i)=>i%3===1?v+offset:v))
    near(xyz.slice(9),frame().slice(9))
  }
})
test('seam, seeking, replay and optional cross-fades do not accumulate transforms',()=>{
  const apply=createAofiePosture(asset,offset)
  function at(mode,phase,blend){
    const xyz=frame()
    apply(xyz,mode,phase,blend)
    return xyz
  }
  for(const mode of Object.keys(samples)){
    near(at(mode,0),at(mode,cycle))
    near(at(mode,-.8),at(mode,cycle-.8))
    near(at(mode,-1e-7),at(mode,1e-7),1e-4)
    const clip=at(mode,1.2),previous=at('groove',.5)
    const transition={fromMode:'groove',fromPhase:.5,blend:0}
    near(at(mode,1.2,transition),previous)
    near(at(mode,1.2,{...transition,blend:1}),clip)
    assert.deepEqual(at(mode,1.2),clip)
  }
  for(const mode of ['run','idle','jump','manual','constructor'])assert.deepEqual(at(mode,1.7),frame())
})
