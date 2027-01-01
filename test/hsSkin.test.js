import test from 'node:test'
import assert from 'node:assert/strict'
import {hsDefaults,scatteringPlan} from '../src/hsSkin.js'
import {milkProfile,milkStudy} from '../src/settings.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {exportPhysics} from '../src/vamParameters.js'

test('HS skin selection round-trips independently of the body and plugin preset',()=>{
 const p=milkProfile({...milkStudy,engine:'physx',finish:'hs',hsRadius:3.7,hsIntensity:.42})
 const restored=readConfiguration(new URL(configurationLink(p,'file:///Skin.html')).hash)
 assert.equal(restored.finish,'hs')
 assert.equal(restored.hsRadius,3.7)
 assert.equal(restored.hsIntensity,.42)
 assert.deepEqual(exportPhysics(restored),exportPhysics(milkStudy))
 assert.equal(restored.censor,true)
 for(const bad of ['hsRadius=6.1','hsRadius=-1','hsRadius=4.01','hsIntensity=1.1','hsIntensity=','hsIntensity=NaN']){
   assert.equal(readConfiguration('#jl=1&'+bad),null)
 }
 assert.equal(milkStudy.finish,'ice')
})

test('The mask starts at quarter resolution and its radius uses the source logarithmic scale',()=>{
 assert.deepEqual(hsDefaults,{hsIntensity:.25,hsRadius:2.5})
 const plan=scatteringPlan(1920,1080,2.5)
 assert.deepEqual(plan.levels,[[480,270],[240,135],[120,67],[60,33]])
 assert.ok(Math.abs(plan.scale-(.5+Math.log2(540)+2.5-8-3))<1e-9)
 for(const w of [1,400,1441,3840])for(const h of [1,390,760,2160])for(const radius of [0,2.5,6]){
   const v=scatteringPlan(w,h,radius)
   assert.ok(v.levels.length>=2&&v.levels.length<=17)
   assert.ok(v.levels.every(pair=>pair.every(n=>n>=1&&Number.isInteger(n))))
   assert.ok(Number.isFinite(v.scale)&&v.scale>0)
 }
})
