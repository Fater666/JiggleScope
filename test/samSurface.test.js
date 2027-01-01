import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {nativeArray} from '../src/nativeTorsoData.js'
import {samUv} from '../src/samUvData.js'

import test from 'node:test'
import {samSurface} from '../src/samSurface.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {displaySections} from '../src/nativeSections.js'
import {stockFigures,torsoFigures} from '../src/figureLibrary.js'
import {samLighting,samShader} from '../src/samShader.js'
import manifest from '../reference/maps.manifest.json' with {type:'json'}

test('Source charts match the original corner order, including the shoulder seam',()=>{
const u=samUv(),faces=nativeArray('faces'),ids=nativeArray('ids')
assert.ok(u instanceof Float32Array)
assert.equal(u.length,faces.length*3)
assert.equal(u.length,77490)
assert.equal(createHash('sha256').update(u).digest('hex'),'e71170127b650f96093bc555b778cad508b0ce61caca42749b5af5582c2b718a')
const corners=new Map(),sides=new Map(),count=[0,0,0]
for(let j=0;j<faces.length;j++){
  const id=faces[j],s=u[3*j],t=u[3*j+1],zone=u[3*j+2]
  assert.ok(s>=0&&s<=1&&t>=0&&t<=1)
  assert.ok(zone===0||zone===1)
  assert.equal(zone,u[Math.floor(j/3)*9+2])
  if(j%3===0)count[zone]++
  if(!corners.has(id)){
    corners.set(id,new Set())
    sides.set(id,new Set())
  }
  corners.get(id).add([s,t,zone].join(','))
  sides.get(id).add(zone)
}
assert.deepEqual(count,[6078,2532,0])
assert.equal(corners.size,ids.length)
assert.equal([...corners.values()].filter(s=>s.size>1).length,176)
assert.equal([...sides.values()].filter(s=>s.size>1).length,84)
})

test('Trimmed atlas matches the live source on every figure and keeps the active patch covered',()=>{
  const uv=samUv()
  for(const figure of [...Object.keys(torsoFigures),'aofie',...Object.keys(stockFigures)]){
    const source=nativeTorso(figure),sections=displaySections(source)
    const positions=new Float32Array(3*sections.count)
    positions.set(source.rest);sections.extend(positions)
    const view={source,sections,positions,normals:positions.slice(),geometry:{}}
    const surface=samSurface(view),geometry=surface.follow(),{atlas,tailoring,position}=geometry.attributes
    const {ids}=surface
    const targets=new Set(source.sets.flatMap(s=>[s.anchor,s.target,...s.influence]))
    assert.equal(targets.size,486)
    const n=source.neutral.length/3
    for(let j=0;j<sections.tri.length;j++){
      const idx=geometry.index.array[j],id=ids[idx],start=sections.sourceFaces[Math.floor(j/3)]
      const indices=source.indices
      assert.equal(id,sections.tri[j])
      const cut=sections.cuts[id-n]
      const vertex=base=>indices[start]===base?start:indices[start+1]===base?start+1:start+2
      const a=vertex(cut?cut.a/3:id),b=cut?vertex(cut.b/3):a,t=cut?.t||0
      for(let k=0;k<3;k++){
        assert.equal(position.array[idx*3+k],positions[3*id+k])
        const value=uv[a*3+k]+t*(uv[b*3+k]-uv[a*3+k])
        assert.ok(Math.abs(atlas.array[idx*3+k]-value)<1e-6)
        if(targets.has(indices[start])||targets.has(indices[start+1])||targets.has(indices[start+2]))
          assert.ok(tailoring.array[idx*3+k]>.16,figure+' / '+id+' / '+k)
      }
    }
    positions.fill(37);surface.follow()
    assert.ok(position.array.every(x=>x===37))
    surface.dispose()
  }
})

test('Gloss follows the four scene transitions and restores the serialized values',()=>{
  const linked={Gloss:[5.428,8],spec:[-.051,-.021],offset:[.5600001,1],fresnel:[.9499999,.75]}
  const profile={linked,params:{Gloss:6.841108,spec:-.0345174,offset:.8017448,fresnel:.840116},glossControl:.5494199}
  assert.deepEqual(samLighting(profile),profile.params)
  for(const [k,pair] of Object.entries(linked))for(const t of [0,1,.45])
    assert.ok(Math.abs(samLighting(profile,t)[k]-pair[0]*(1-t)-pair[1]*t)<1e-10)
})

test('Geoshell corners interpolate across the cut independently of the base chart',()=>{
  const source=nativeTorso('sam'),sections=displaySections(source)
  const positions=new Float32Array(sections.count*3)
  const view={source,sections,positions,normals:positions,geometry:{}}
  const chart=Float32Array.from({length:source.indices.length*2},(_,i)=>i/65536)
  const surface=samSurface(view,chart)
  const {index,attributes:{uv}}=surface.follow()
  let cuts=0
  for(let i=0;i<sections.tri.length;i++){
    const start=sections.sourceFaces[Math.floor(i/3)],id=sections.tri[i]
    const split=sections.cuts[id-source.neutral.length/3]
    if(split)cuts++
    const corner=v=>source.indices.indexOf(v,start)
    const a=corner(split?split.a/3:id),b=split?corner(split.b/3):a
    const t=split?.t??0
    for(let k=0;k<2;k++){
      const value=chart[2*a+k]+t*(chart[2*b+k]-chart[2*a+k])
      assert.ok(Math.abs(uv.array[index.array[i]*2+k]-value)<1e-6)
    }
  }
  assert.ok(cuts>0)
  surface.dispose()
})

test('Oily uses the preset alpha and separate specular controls after the map arrives',()=>{
  const oil={},textures={mask:{},torsoCompare:{},limbsCompare:{}}
  const {apply,uniforms:u}=samShader({textures,profile:manifest.metadata,oil})
  apply({samOil:75})
  assert.equal(u.oilAlpha.value,0)
  oil.texture={}
  oil.params={Gloss:8,'Alpha Adjust':-.969,'Specular Intensity':10,'Specular Fresnel':1,
    'Specular Bumpiness':.3,'Diffuse Bumpiness':2}
  for(const [amount,expected] of [[25,.00775],[75,.02325],[100,.031],[0,0]]){
    apply({samOil:amount,samMask:amount>0})
    assert.ok(Math.abs(u.oilAlpha.value-expected)<1e-8)
    assert.equal(u.oilNormal.value,oil.texture)
    assert.equal(u.oilExponent.value,256)
    assert.equal(u.oilPower.value,10)
    assert.equal(u.oilSpecBump.value,.3)
    assert.equal(u.torsoMask.value,amount?textures.torsoCompare:textures.mask)
    assert.equal(u.limbsMask.value,amount?textures.limbsCompare:textures.mask)
    assert.equal(u.glossPower.value,manifest.metadata.params.Gloss)
  }
})

test('Vein strength covers the full slider range independently of gloss and the torso decal',()=>{
  const {apply,uniforms}=samShader({textures:{},profile:manifest.metadata})
  apply({})
  assert.equal(uniforms.veinStrength.value,.3)
  for(const [samVeins,expected] of [[0,0],[25,.25],[75,.75],[100,1],[37,.37]]){
    apply({samVeins,samDecal:false})
    assert.equal(uniforms.veinStrength.value,expected)
    assert.equal(uniforms.freckles.value,false)
    assert.equal(uniforms.glossPower.value,manifest.metadata.params.Gloss)
  }
})
