import * as T from 'three'
import {createVamSmoother} from './vamWriteback.js'
import {nativeArray} from './nativeTorsoData.js'
import {displaySections} from './nativeSections.js'
import {studyMaterial,finishes,normalsAt} from './aofieAsset.js'

// DAZ merged skin uses polygon co-membership, including opposite corners of
// quads. Pin the open boundaries of this upper-body view. Nothing feeds back
// to the solver or the source control vertices.
export function displayFilter({ids,rings,figure,rest,freedom,shoulder,attach,smoothPasses=2}){
  const corners=nativeArray('poly_flat'),sizes=nativeArray('poly_sizes')
  const rows=[],rim=new Set(rings.flat())
  let i=0
  for(const n of sizes){
    for(let j=i;j<i+n;j++){
      const a=corners[j],row=rows[a]??=new Set()
      for(let k=i;k<i+n;k++)if(j!==k)row.add(corners[k])
    }
    i+=n
  }
  const active=ids.filter(id=>!rim.has(id))
  const start=[0],neighbors=[]
  for(const id of active){
    for(const j of rows[id])neighbors.push(3*j)
    start.push(neighbors.length)
  }
  const diff=new Float32Array(3*21556)
  function laplace(src,dst,correct){
    for(let j=0;j<active.length;j++){
      const i=active[j]*3,a=start[j],b=start[j+1],inv=1/(b-a)
      let x=0,y=0,z=0
      for(let k=a;k<b;k++){
        const u=neighbors[k]
        x+=src[u];y+=src[u+1];z+=src[u+2]
      }
      if(correct){
        dst[i]+=.5*(src[i]-inv*x)
        dst[i+1]+=.5*(src[i+1]-inv*y)
        dst[i+2]+=.5*(src[i+2]-inv*z)
      }else{
        dst[i]=inv*x-src[i]
        dst[i+1]=inv*y-src[i+1]
        dst[i+2]=inv*z-src[i+2]
      }
    }
  }
  function filter(x){
    for(let k=0;k<smoothPasses;k++){
      laplace(x,diff,false)
      laplace(diff,x,true)
    }
    return x
  }
  // A vertex held by the contact solver must not inherit a neighbour's
  // dynamic stroke through the shading filter in a closed fold. Keep the
  // original rest smoothing there, translated with the point itself.
  if(!freedom)return filter
  const fixed=ids.filter(id=>!freedom[id]&&!shoulder[id]&&attach[id]>0)
  const smoothRest=fixed.length?filter(rest.slice()):null,saved=new Float32Array(3*fixed.length)
  // Preserve the actual point of contact. HC smoothing can otherwise move
  // a narrow fold through its neighbour, or open the apparent gap again.
  // Taper the display displacement on the *material* patch, not at X=0.
  // On an imported scene with closed folds constrain the smoothing weight
  // by the computed clearance, including under the outer ring.
  const limited=figure==='sam'||figure==='redux'
  const fold=ids.filter(id=>attach[id]>.01&&((freedom[id]>0&&Math.abs(rest[id*3])<6)||
    (limited&&freedom[id]<.25)))
  const raw=new Float32Array(fold.length*3)
  return x=>{
    for(let j=0;j<fold.length;j++)for(let k=0;k<3;k++)raw[3*j+k]=x[3*fold[j]+k]
    for(let j=0;j<fixed.length;j++)for(let k=0;k<3;k++){
      const i=3*fixed[j]+k
      saved[j*3+k]=x[i]+(smoothRest[i]-rest[i])
    }
    filter(x)
    for(let j=0;j<fixed.length;j++)for(let k=0;k<3;k++)x[fixed[j]*3+k]=saved[j*3+k]
    for(let j=0;j<fold.length;j++){
      const i=3*fold[j],t=Math.min(1,Math.max(0,(Math.abs(rest[i])-2.5)/3.5))
      const cap=limited?Math.min(1,freedom[fold[j]]*4):1
      const w=Math.min(cap,.05+.95*t*t*(3-2*t))
      for(let k=0;k<3;k++)x[i+k]=raw[3*j+k]+w*(x[i+k]-raw[3*j+k])
    }
    return x
  }
}

export function nativeView(source,physical=false){
  const sections=displaySections(source)
  const positions=new Float32Array(sections.count*3),normals=new Float32Array(positions.length)
  const indices=Uint16Array.from(sections.tri)
  const geometry=new T.BufferGeometry()
  const dynamic=(data,n=3)=>new T.BufferAttribute(data,n).setUsage(T.DynamicDrawUsage)
  const pos=dynamic(positions),norm=dynamic(normals),strain=dynamic(new Float32Array(positions.length/3),1)
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.setAttribute('position',pos)
  geometry.setAttribute('normal',norm)
  geometry.setAttribute('studyNormal',norm)
  geometry.setAttribute('strain',strain)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),94)
  const filter=physical?createVamSmoother(source,nativeArray('poly_flat'),nativeArray('poly_sizes'),source.smoothPasses):displayFilter(source)
  const material=studyMaterial({heatMode:{value:0},stressScale:{value:1}})
  const u=material.uniforms
  // Inspection edges come directly from the base polygons. No diagonal drawn
  // through a quad and no synthetic connection across the sternum.
  const wireGeo=new T.BufferGeometry()
  wireGeo.setAttribute('position',pos)
  wireGeo.setIndex(sections.wire)
  const wire=new T.LineSegments(wireGeo,new T.LineBasicMaterial({
    color:0x0a3547,transparent:true,opacity:.54,depthTest:true,depthWrite:false,toneMapped:false
  }))
  wire.renderOrder=8
  wire.frustumCulled=false
  wire.raycast=()=>{}
  // Separate flat covers for the four open extremities. The original mesh,
  // collision indices, pick surface and selectable edge network stay intact.
  const capsGeo=new T.BufferGeometry()
  capsGeo.setAttribute('position',pos)
  capsGeo.setIndex(sections.covers)
  const caps=new T.Mesh(capsGeo,new T.MeshBasicMaterial({color:0xaab8c8,side:T.DoubleSide,toneMapped:false}))
  caps.frustumCulled=false
  caps.raycast=()=>{}
  function sync(raw){
    if(!raw)filter(positions)
    sections.extend(positions)
    normalsAt(positions,indices,normals)
    pos.needsUpdate=norm.needsUpdate=true
  }
  function updateSurface(p,display,stress){
    const raw=display.wire&&display.nodes.original
    wire.visible=display.wire&&display.nodes.mesh
    u.heatMode.value=+(display.heat&&!raw)
    u.stressScale.value=.9+.024*p.elastic
    if(u.heatMode.value){strain.array.set(stress);strain.needsUpdate=true}
    const rgb=Object.hasOwn(finishes,p.finish)?finishes[p.finish]:finishes.ice
    u.finish.value.setRGB(...rgb,T.SRGBColorSpace)
    caps.material.color.copy(u.finish.value)
    const azimuth=p.azimuth*Math.PI/180
    u.key.value.set(Math.sin(azimuth),.88,Math.cos(azimuth)).normalize()
    u.mainPower.value=p.keyLight/100;u.fillPower.value=p.fillLight/100
    return material
  }
  function dispose(){
    for(const obj of [wire,caps]){
      obj.removeFromParent();obj.geometry.dispose();obj.material.dispose()
    }
    geometry.dispose();material.dispose()
  }
  return {native:true,source,sections,geometry,material,positions,normals,sync,updateSurface,dispose,wire,caps}
}
