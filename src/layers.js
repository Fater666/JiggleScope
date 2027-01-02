import * as T from 'three'
import {hasClasp,seam,target,clasp,sideBit,covered,peel} from './fasteners.js'
import {finish} from './fabric.js'
import {neckline,patchShape,cutSurface,tailor} from './patterns.js'
import {Drape} from './drape.js'
import {NedoCloth} from './nedoCloth.js'
import {makeSkirt} from './skirt.js'
import {SkinContact} from './contact.js'
import {fitNativePanel} from './nativeCloth.js'
import {looseCropTop,outfitMaterials} from './aofieOutfit.js'
import {korisakiPasties} from './korisakiPasties.js'
import {isKorisaki} from './pastieStyles.js'
import {RemovalSurface} from './removal.js'
import {StockingDamage,createStockingMaterial} from './stocking.js'

const vertexShader=`
attribute vec3 original;
attribute float edge,tension;
varying vec3 N,V,P;
varying float border,load;
void main(){
  N=normalMatrix*normal;
  vec4 pos=modelViewMatrix*vec4(position,1.);
  V=-pos.xyz;P=original;border=edge;load=tension;
  gl_Position=projectionMatrix*pos;
}`
const fragmentShader=`
varying vec3 N,V,P;
varying float border,load;
uniform float heat,ambient;
uniform vec3 lightDir,lightColor;
${finish}
void main(){
  vec3 normal=normalize(N)*(gl_FrontFacing?1.:-1.);
  vec3 color=garmentColor(P,normal,normalize(V),lightDir,border);
  color*=mix(vec3(ambient),lightColor,.35+.4*max(0.,dot(normal,lightDir)));
  color*=.79+.21*smoothstep(.04,.26,border);
  if(!gl_FrontFacing)color*=.58;
  if(heat>.5){
    vec3 cool=mix(vec3(.13,.34,.68),vec3(.13,.88,.73),smoothstep(0.,.12,load));
    color=mix(color,mix(cool,vec3(1.,.22,.11),smoothstep(.12,.45,load)),.78);
  }
  gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
  #include <colorspace_fragment>
}`
const patchShader=`
varying vec3 N,V,P;
varying float border,load;
uniform vec3 color;
void main(){
  vec3 n=normalize(N),v=normalize(V),key=normalize(vec3(-.52,.78,.48));
  float light=.54+.47*max(dot(n,key),0.);
  float shine=pow(max(0.,dot(n,normalize(key+v))),29.);
  float trim=1.-smoothstep(.045,.105,abs(border-.12));
  vec3 dye=mix(color,mix(color,vec3(.99,.83,.56),.85),.82*trim);
  gl_FragColor=sRGBTransferEOTF(vec4(dye*light+.32*shine,1.));
  #include <colorspace_fragment>
}`

export function setTint(v,color){
  const rgb=parseInt(color.slice(1),16)
  v.set(rgb>>16,(rgb>>8)&255,rgb&255).multiplyScalar(1/255)
}

// Render the fabric from both sides. Skirt and bodice have independent
// lattices anchored at the waist, where the waistband overlaps the seam.
// Keep the garment pattern in rest coordinates, then let the standard
// lighting model shade the dye, including shadows and cloth sheen.
function physicalCloth(uniforms){
  const cloth=new T.MeshPhysicalMaterial({side:T.DoubleSide,sheen:.32,sheenColor:0x6893a0,sheenRoughness:.68})
  cloth.onBeforeCompile=shader=>{
    for(const k of ['cloth','hem','tint','apex'])shader.uniforms[k]=uniforms[k]
    const coords='varying vec3 restPoint; varying float border;\n'
    shader.vertexShader=coords+'attribute vec3 original; attribute float edge;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        restPoint=original; border=edge;`)
    shader.fragmentShader=coords+'#define LAB_ALBEDO\n'+finish+
      shader.fragmentShader.replace('#include <color_fragment>',`
        vec3 axis=vec3(0.,0.,1.);
        vec3 dye=garmentColor(restPoint,axis,axis,axis,border);
        diffuseColor.rgb=sRGBTransferEOTF(vec4(dye,1.)).rgb*(.76+.24*smoothstep(.04,.28,border));
      `)
  }
  return cloth
}

export function layers(root,uniforms){
  const skirt=makeSkirt(root,uniforms.heat)
  const patchColor=new T.Vector3()
  const outer=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({side:T.DoubleSide,uniforms,vertexShader,fragmentShader}))
  const patterned=outer.material,physical=physicalCloth(uniforms)
  const stockingDamage=new StockingDamage(),stockingMat=createStockingMaterial(uniforms,stockingDamage)
  const patches=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({vertexShader,fragmentShader:patchShader,uniforms:{color:{value:patchColor}}}))
  const patchMaterial=patches.material
  patchMaterial.side=T.DoubleSide
  const along=new T.Vector3(),up=new T.Vector3(),out=new T.Vector3(),basis=new T.Matrix4()
  const buckles=[-1,1].map(side=>{
    const group=new T.Group()
    const metal=new T.MeshStandardMaterial({color:0xffda95,roughness:.32,metalness:.36})
    for(const [x,y,w,h] of [[0,.62,1,.18],[0,-.62,1,.18],[side*.43,0,.18,1.25],[-side*.42,0,.22,1.25],[side*.67,0,.55,.3]]){
      const bar=new T.Mesh(new T.BoxGeometry(w,h,.22),metal)
      bar.position.set(x,y,0)
      group.add(bar)
    }
    outer.add(group)
    return group
  })
  root.add(outer,patches)
  const clearance=new RemovalSurface()
  const nedo=new NedoCloth()
  let active,patchKey,sticker,top,bottom,removal,previous=0,crop
  function reset(){
    nedo.reset()
    stockingDamage.clear()
    active=patchKey=top=bottom=sticker=removal=null
    outer.visible=patches.visible=skirt.mesh.visible=false
    for(const b of buckles)b.visible=false
    outer.geometry.dispose();patches.geometry.dispose()
  }
  reset()
  function decals(source,p,action){
    patches.visible=!!p.pasties
    if(!patches.visible)return
    const key=p.pasties+p.patchSize+':'+(p.peeled||0)
    if(key!==patchKey){
      patchKey=key
      patches.geometry.dispose()
      if(isKorisaki(p.pasties)){
        // A garment may use a refined contact surface. Pasties always
        // follow the same original Genesis indices, even under that layer.
        sticker=korisakiPasties(source.userData.skin??source,p,uniforms.apex.value)
      }else{
        const field=patchShape(p.pasties,p.patchSize,uniforms.apex.value)
        sticker=cutSurface(source,(x,y,z)=>covered(p,x)?field(x,y,z):-2)
      }
      patches.geometry=sticker.geo
      patches.material=sticker.material??patchMaterial
    }
    if(sticker.material)return sticker.follow(p,action)
    setTint(patchColor,p.patchTint)
    sticker.follow()
    const {geo,base,normal}=sticker
    const pos=geo.attributes.position.array,e=geo.attributes.edge.array
    for(let i=0;i<pos.length;i+=3){
      const gap=.065+.09*Math.min(1,e[i/3]*2)
      for(let q=0;q<3;q++)pos[i+q]=base[i+q]+gap*normal[i+q]
    }
    if(action?.kind==='peel')peel(geo,action,uniforms.apex.value,p.patchSize)
    geo.attributes.position.needsUpdate=true
    geo.computeVertexNormals()
    geo.boundingSphere=null
  }
  function update(source,item,p,swing,time,drive,pull,replay,inertia){
    const action=p.action||pull?.action
    decals(source,p,action)
    for(const b of buckles)b.visible=false
    outer.visible=!!item
    outer.material=p.lightRig==='aofie'&&!uniforms.heat.value?physical:patterned
    outer.renderOrder=0
    if(item?.sheer){
      stockingMat.sync(p,time)
      stockingMat.side=(top?.sheerActive||removal?.amount)?T.DoubleSide:T.FrontSide
      outer.material=stockingMat
      outer.renderOrder=1
    }else if(item?.id===11&&!uniforms.heat.value){
      crop??=outfitMaterials('top')[0]
      crop.color.set(p.tint)
      outer.material=crop
    }
    if(item&&outer.material===physical){
      physical.roughness=item.id===8||item.id===9?.23:item.id===6?.42:.76
      physical.sheenColor.set(p.tint)
    }
    if(item!==active){
      nedo.reset()
      stockingDamage.clear()
      active=item
      outer.geometry.dispose()
      top=bottom=null
      if(item){
        const {aofieEdge:edge,nativeOpening:opening}=source.userData
        const cut=neckline(item.id,uniforms.hem.value,uniforms.apex.value,opening)
        // Fit the sports top to the original Aofie neckline, including its
        // armholes. A horizontal cut would also dress the separate arm caps.
        const pattern=edge&&item.id===1?(x,y,z,i)=>edge[i]+.04:cut
        const layer=item.id===11?looseCropTop(source):cutSurface(source,pattern,edge?(item.id===1?0:.25):0)
        if(!item.sheer){
          if(opening)fitNativePanel(layer,item,source)
          else if(!edge||item.id!==1)tailor(layer,item,uniforms.apex.value,uniforms.hem.value)
        }
        outer.geometry=layer.geo
        top=new Drape(layer,item,false)
        if(item.sheer)top.damage=stockingDamage
        if(hasClasp(item.id))top.join=seam(layer.geo,uniforms.hem.value)
        top.contact=new SkinContact(source,uniforms.apex.value)
        if(item.skirt){
          // Build a reproducible reference lattice even mid-swing or on replay.
          skirt(item,uniforms.tint.value,[0,0])
          const geo=skirt.mesh.geometry
          geo.setAttribute('original',geo.attributes.position.clone())
          bottom=new Drape({geo,base:geo.attributes.position.array.slice(),normal:geo.attributes.normal.array.slice()},item,true)
          bottom.contact=top.contact
        }
      }
    }
    skirt(item,uniforms.tint.value,swing)
    const elapsed=Math.min(.075,Math.max(0,time-previous))
    previous=time
    if(!top)return
    removal=replay?.removal||pull?.removal
    const detached=removal&&Math.abs(removal.amount)>=.1
    top.contact.update(p,detached)
    if(removal?.amount)clearance.update(top.contact.points)
    top.layer.follow(p)
    if(bottom){
      bottom.layer.base.set(skirt.mesh.geometry.attributes.position.array)
      bottom.layer.normal.set(skirt.mesh.geometry.attributes.normal.array)
    }
    top.configure(p,action,!!replay)
    if(replay||!detached){
      top.sample()
      bottom?.sample()
    }
    if(item.sheer){
      if(nedo.status!=='idle')nedo.reset('idle')
    }else nedo.update(top,bottom,p,elapsed,drive,removal,replay)
    const steps=Math.ceil(elapsed*(top.fit||top.open?120:90)-1e-6)
    // Advance both dress panels together so they exchange contact impulses
    // before velocities are committed. Preserve the fit during removal.
    if(replay){
      top.restore(replay.upper,p)
      bottom?.restore(replay.lower,p)
    }else if(!detached){
      for(let step=0;step<steps;step++)top.step(elapsed/steps,p,drive,pull,inertia,bottom)
      if(item?.sheer&&p.stockingTear!==false&&pull?.drape===top&&!pull.sliding&&!pull.removal&&!pull.action&&!pull.torn){
        const pullDist=Math.hypot(pull.delta[0],pull.delta[1],pull.delta[2])
        const elastic=(p.stockingElastic??60)*.01
        const denier=p.stockingDenier??20
        // filament-lab tear threshold scaled to cm: elasticity & denier govern break stretch.
        const limit=2.9+4.4*elastic+denier*.022
        if(pullDist>=limit){
          const c=pull.center
          stockingDamage.addTear([top.rest[c],top.rest[c+1],top.rest[c+2]],[pull.delta[0],pull.delta[1]],denier,p.stockingStyle||'black')
          pull.torn=true
          stockingMat.sync(p,time)
        }
      }
    }
    top.render(p,removal,clearance,item.skirt,bottom)
    top.layer.updateTangents?.()
    if(top.join){
      const attr=outer.geometry.attributes.position
      buckles.forEach((b,k)=>{
        b.visible=true
        b.position.fromBufferAttribute(attr,top.join.anchors[k])
        const side=k?1:-1
        along.fromBufferAttribute(attr,top.join.guides[k]).sub(b.position).multiplyScalar(side).normalize()
        out.fromBufferAttribute(outer.geometry.attributes.normal,top.join.anchors[k])
        up.crossVectors(out,along).normalize()
        if(up.lengthSq()>.5){
          out.crossVectors(along,up)
          b.quaternion.setFromRotationMatrix(basis.makeBasis(along,up,out))
        }
        b.position.addScaledVector(along,side*.47).addScaledVector(out,.31)
      })
    }
  }
  function pick(ray,details){
    const objects=top?(bottom?[outer,skirt.mesh]:[outer]):[]
    if(details&&patches.visible)objects.push(patches)
    const result=ray.intersectObjects(objects,false).find(hit=>{
      if(hit.object===patches)return !sticker.contains||sticker.contains(hit.uv)
      if(hit.object===outer&&active?.sheer&&stockingDamage.count>0&&hit.face){
        const r=outer.geometry.attributes.original
        const {a,b,c}=hit.face
        const x=(r.getX(a)+r.getX(b)+r.getX(c))/3
        const y=(r.getY(a)+r.getY(b)+r.getY(c))/3
        const z=(r.getZ(a)+r.getZ(b)+r.getZ(c))/3
        if(stockingDamage.missingAt(x,y,z)>.72)return false
      }
      return true
    })
    if(!result)return
    const patch=result.object===patches
    const drape=patch?sticker:result.object===outer?top:bottom
    const point=root.worldToLocal(result.point),n=result.normal.normalize()
    const attr=result.object.geometry.attributes.position
    const tmp=new T.Vector3()
    let distance=Infinity,index
    for(const i of [result.face.a,result.face.b,result.face.c]){
      const d=tmp.fromBufferAttribute(attr,i).distanceToSquared(point)
      if(d<distance){distance=d;index=i}
    }
    let action
    if(details&&(patch||drape===top)){
      const r=result.object.geometry.attributes.original
      const x=r.getX(index),y=r.getY(index),z=r.getZ(index)
      const kind=patch?'peel':target(active.id,details.fit,x,y,z,uniforms.hem.value)
      if(kind){
        const bit=kind==='clasp'?clasp:sideBit(x)
        action={kind,bit,progress:0}
        if(patch){
          const center=uniforms.apex.value[bit-1]
          const edge=new T.Vector2(x-center.x,y-center.y)
          if(edge.length()<.45)edge.set(0,1)
          edge.normalize()
          action.ux=edge.x;action.uy=edge.y
        }
      }
    }
    return {point,normal:n,drape,index,distance:result.distance,action,patch}
  }
  return {update,reset,pick,nedo,
    repairStocking(){stockingDamage.clear()},
    undoTear(){return stockingDamage.undo()},
    get hasUndoTear(){return stockingDamage.hasUndo},
    get tearCount(){return stockingDamage.count},
    snapshot:(live=false)=>top?{upper:live?top.live():top.pack(),lower:live?bottom?.live():bottom?.pack(),
      removal:!live&&removal?{amount:removal.amount,grab:removal.grab}:null}:null}
}
