import {BufferGeometry,BufferAttribute} from 'three'
import {figureInfo,figureRest} from './figureData.js'
import {isStock} from './figureLibrary.js'
import {studyRest} from './studySurfaceData.js'

// Keep a separate, immutable reference for each surface. Do not use the
// previous frame's deformed normals to initialize a freshly resized solver.
const references=new WeakMap()
export function torsoReference(asset,clothed,figure='aofie'){
  let pair=references.get(asset)
  if(!pair)references.set(asset,pair={})
  const stock=isStock(figure)
  const id=stock?figure:clothed?'fitted':'matte'
  if(!pair[id]){
    const rest=stock?figureRest(figure,asset.rest):clothed?asset.rest:studyRest(asset.rest)
    const geo=new BufferGeometry()
    geo.setAttribute('position',new BufferAttribute(rest,3))
    geo.setIndex(new BufferAttribute(asset.indices,1))
    geo.computeVertexNormals()
    pair[id]={rest,figure,physics:stock?figureInfo[figure].physics:null,normals:geo.attributes.normal.array,indices:asset.indices,attach:asset.attach,
      shoulder:asset.shoulder,probes:asset.probes,tips:asset.tips}
    geo.dispose()
  }
  return pair[id]
}
