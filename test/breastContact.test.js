import assert from 'node:assert/strict'
import test from 'node:test'
import {contactStudy} from '../src/settings.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {stepBreasts,probeContacts} from '../src/breastContact.js'
import {displayFilter} from '../src/nativeView.js'
import {createSculpture} from '../src/sculpt.js'
import {chestInspection} from '../tools/native-inspection.mjs'
import {createChecker} from '../tools/triangle-check.mjs'

const g=[0,-981,0]
function run(figure,hz,mode,reverse=false,breastSize=750){
  const p={...contactStudy,figure,hz,breastSize},dt=1/hz
  const asset=nativeTorso(figure,breastSize)
  const bodies=[-1,1].map(s=>new VamTissue(p,s,asset))
  const model=createSculpture(bodies,prepareVamSurface(asset,bodies,p))
  const check=createChecker(asset.indices,asset.rest),filter=displayFilter(asset)
  check.select(Uint8Array.from(asset.attach,m=>+(m>0)))
  const chest=chestInspection(asset,model.geo.attributes.original.array)
  const ordered=reverse?[...bodies].reverse():bodies
  for(let n=0;n<.8*hz;n++)stepBreasts(ordered,dt,p,g)
  const passive=bodies[+reverse],start=passive.x.slice()
  let count=0,spheres=0,across=0,transfer=0,tip=0,first=-1,firstAcross=-1
  try{
    for(let n=1;n<=2.5*hz;n++){
      const contacts=probeContacts(bodies,mode,n*dt+(reverse?3.5:0))
      if(mode==='onePush')assert.ok(contacts.every(c=>c.side!==passive.form.side))
      const hit=stepBreasts(ordered,dt,p,g,contacts)
      if(hit.depth){
        if(first<0)first=n
        count++
        if(hit.sphere)spheres++
      }
      if(firstAcross<0&&hit.across>0)firstAcross=n
      across=Math.max(across,hit.across)
      if(mode==='onePush'){
        for(let i=0;i<start.length;i+=3){
          transfer=Math.max(transfer,Math.hypot(...[0,1,2].map(k=>passive.x[i+k]-start[i+k])))
        }
        tip=Math.max(tip,(passive.x[passive.tip]-start[passive.tip])*passive.form.side)
        if(!count)assert.ok(transfer<1e-7,'remote force before contact')
      }
      if(n%6&&first!==n&&firstAcross!==n)continue
      model.update(n%12===0)
      const x=model.geo.attributes.position.array.slice()
      chest.observe(x)
      for(const b of bodies)for(const [k,s] of b.sets.entries()){
        for(let j=0;j<3;j++)assert.ok(Math.abs(x[s.target*3+j]-b.x[k*3+j])<1e-5)
      }
      assert.deepEqual(check.test(x),[],figure+' control '+n)
      filter(x)
      chest.observe(x,true)
      assert.deepEqual(check.test(x),[],figure+' display '+n)
    }
    assert.ok(chest.metrics.sternumDriftCm<1e-5)
    return {count,spheres,across,transfer,tip,firstAcross,first,...chest.metrics}
  }finally{model.geo.dispose()}
}

test('one-sided drag crosses the centre freely before transmitting a contact impulse',()=>{
  const v=run('victoria',120,'onePush')
  assert.ok(v.firstAcross>0&&v.first>v.firstAcross&&v.spheres>0)
  assert.ok(v.across>1&&v.displayAcross>0&&v.tip>.4)
  const a=run('aofie',120,'onePush',true)
  assert.ok(a.first>0&&a.spheres>0&&a.displayAcross>0&&a.tip>1)
})

test('contact needs actual overlap of opposing patches and works at both rate limits',()=>{
  const apart=run('victoria',90,'onePush',false,100)
  assert.equal(apart.count,0)
  assert.ok(apart.transfer<1e-7)
  const squeezed=run('aofie',240,'twoPush')
  assert.ok(squeezed.count>20&&squeezed.spheres>0)
  assert.ok(squeezed.across<.3)
})
