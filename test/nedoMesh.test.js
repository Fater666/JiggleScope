import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {validateClothMesh,buildClothTopology} from 'nedo-web-sim'
import {nedoMesh} from '../src/nedoMesh.js'
import {Drape} from '../src/drape.js'
import {initial,milkStudy,milkProfile} from '../src/settings.js'
import {outfits} from '../src/wardrobe.js'
import {neckline,cutSurface} from '../src/patterns.js'
import {makeSkirt} from '../src/skirt.js'
import {hipBodies,hipSurface} from '../src/hips.js'
import {lowerPattern} from '../src/lowerCloth.js'
import {nativeTorso} from '../src/nativeTorso.js'
import {nativeClothSurface} from '../src/nativeCloth.js'
import {VamTissue} from '../src/vamTissue.js'
import {prepareVamSurface} from '../src/vamBinding.js'
import {createSculpture} from '../src/sculpt.js'

function inspect(drape,name){
  const {positions,triangles,nodes}=nedoMesh(drape)
  const report=validateClothMesh(positions,triangles)
  assert.deepEqual(report.issues,[],name)
  assert.ok(nodes.length>=.95*drape.rest.length/3,name)
  assert.equal(new Set(nodes).size,nodes.length)
  for(let i=0;i<nodes.length;i++){
    assert.equal(nodes[i]%3,0)
    for(let j=0;j<3;j++)assert.equal(positions[3*i+j],Math.fround(drape.rest[nodes[i]+j]*.01))
  }
  const mesh=buildClothTopology(positions,triangles,true)
  assert.ok(mesh.vertexArea.every(v=>v>0)&&mesh.dmInv.every(Number.isFinite),name)
}

test('Sam garment cuts and both skirts produce valid NeDO meshes in metres',()=>{
  const p=milkProfile(milkStudy),ref=nativeTorso('sam')
  const pair=[-1,1].map(side=>new VamTissue(p,side,ref))
  const skin=createSculpture(pair,prepareVamSurface(ref,pair,p)).geo
  const source=nativeClothSurface(ref,skin)
  const apex=pair.map(b=>new Vector3().fromArray(b.rest,b.tip))
  for(const [name,item] of Object.entries(outfits)){
    const cut=neckline(item.id,-5.2,apex,source.userData.nativeOpening)
    inspect(new Drape(cutSurface(source,cut),item),name)
    if(!item.skirt)continue
    const skirt=makeSkirt(new Group())
    skirt(item,new Vector3(),[0,0])
    const geo=skirt.mesh.geometry
    geo.setAttribute('original',geo.attributes.position.clone())
    inspect(new Drape({geo,base:geo.attributes.position.array},item,true),name+' skirt')
  }
})

test('lower-body patterns remain well-conditioned after coarsening',()=>{
  const p={...initial,region:'both',grid:4},pair=hipBodies(p)
  const source=createSculpture(pair,hipSurface(p,pair)).geo
  for(const name of ['sport','leggings']){
    const layer=cutSurface(source,lowerPattern(name))
    inspect(new Drape(layer,outfits.sport,false,2.25),name)
  }
})

test('rejects welded, duplicate, non-manifold and thin faces without changing source indices',()=>{
  const rest=Float32Array.of(0,0,0, 1,0,0, 0,1,0, 0,-1,0, 0,0,1, .01,.4,0)
  const owner=Uint32Array.of(0,1,2,3,4,5,0)
  const array=Uint16Array.of(0,1,6, 0,1,2, 2,1,6, 1,6,3, 0,1,4, 2,5,0)
  const source={rest,owner,layer:{geo:{index:{array}}}}
  const before=structuredClone(source)
  const {triangles,nodes}=nedoMesh(source)
  assert.deepEqual(triangles,Uint32Array.of(0,1,2,1,0,3))
  assert.deepEqual(nodes,Uint32Array.of(0,3,6,9))
  assert.deepEqual(source,before)
})
