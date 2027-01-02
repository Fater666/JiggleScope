import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from '../src/settings.js'
import {gait} from '../src/performance.js'
import {configurationLink,readConfiguration} from '../src/share.js'

test('treadmill travel follows the speed control at walking and running cadences',()=>{
  for(let speed=1;speed<=16;speed+=.5){
    const p=gait({...initial,mode:'treadmill',beltSpeed:speed})
    assert.equal(p.mode,speed>=7.5?'run':'walk')
    assert.ok(p.beltStride<=216)
    assert.ok(Math.abs(p.freq*p.beltStride*.018-speed)<1e-8)
  }
  assert.equal(gait(initial),initial)
})

test('treadmill and lighting settings round-trip through configuration links',()=>{
  const p={...initial,mode:'treadmill',warmth:-15,beltSpeed:8}
  assert.deepEqual(readConfiguration(new URL(configurationLink(p,'https://example.test')).hash),{...p,fit:0,peeled:0})
})
