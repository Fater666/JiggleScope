// Lox, Aofie V2 (CC BY-NC-SA). Local fitted, clothed upper body from ElasticTorso.
// The solver works in centimetres, +Y up, +Z forward. Rest already includes gravity.
import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {aofieInfo,aofiePacked,aofieMaps} from './aofieData.js'
import {lightUniforms,sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'
export {aofieInfo}

function unpack(){
  const {vertices:n,drawCount:m,triangles:t}=aofieInfo
  const count=7*n+4*m+3*t
  const bin=atob(aofiePacked),compressed=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)compressed[i]=bin.charCodeAt(i)
  const bytes=inflateSync(compressed)
  if(bytes.length!==2*count)throw new Error('Unexpected Aofie geometry length')
  let offset=0
  function field(dst,stride){
    for(let k=0;k<stride;k++){
      let v=0
      for(let i=k;i<dst.length;i+=stride){
        v=(v+bytes[offset]+(bytes[count+offset]<<8))&65535
        dst[i]=v
        offset++
      }
    }
    return dst
  }
  const raw=field(new Int16Array(6*n),6),arms=field(new Uint8Array(n),1)
  const chart=field(new Uint16Array(4*m),4),faces=field(new Uint16Array(3*t),24)
  const rest=new Float32Array(3*n),attach=new Float32Array(n),shoulder=new Float32Array(n)
  const clothEdge=new Float32Array(n),ao=new Float32Array(n)
  for(let i=0;i<n;i++){
    const j=6*i
    rest[3*i]=raw[j]/500
    rest[3*i+1]=raw[j+1]/500
    rest[3*i+2]=raw[j+2]/500
    attach[i]=raw[j+3]/30000
    clothEdge[i]=raw[j+4]/1000
    ao[i]=raw[j+5]/30000
    shoulder[i]=arms[i]/255
  }
  const from=new Uint16Array(m),uv=new Float32Array(2*m),region=new Uint8Array(m)
  for(let i=0;i<m;i++){
    from[i]=chart[4*i]
    uv[2*i]=chart[4*i+1]/65535
    uv[2*i+1]=chart[4*i+2]/65535
    region[i]=chart[4*i+3]
  }
  const indices=new Uint16Array(faces.length)
  for(let i=0;i<indices.length;i++)indices[i]=from[faces[i]]
  return {rest,attach,clothEdge,shoulder,ao,from,uv,region,faces,indices}
}

// Use area-weighted welded normals. Independent UV charts share their position
// and normal even across moving seams. No per-face allocations in this pass.
export function normalsAt(x,indices,n){
  n.fill(0)
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
    const ux=x[b]-x[a],uy=x[b+1]-x[a+1],uz=x[b+2]-x[a+2]
    const vx=x[c]-x[a],vy=x[c+1]-x[a+1],vz=x[c+2]-x[a+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    n[a]+=nx;n[b]+=nx;n[c]+=nx
    n[a+1]+=ny;n[b+1]+=ny;n[c+1]+=ny
    n[a+2]+=nz;n[b+2]+=nz;n[c+2]+=nz
  }
  for(let i=0;i<n.length;i+=3){
    const s=1/(Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2])||1)
    n[i]*=s;n[i+1]*=s;n[i+2]*=s
  }
}

const heatRamp=`
  vec3 heatRamp(float v){
    vec3 c=mix(vec3(.16,.29,.6),vec3(.14,.9,.84),smoothstep(0.,.35,v));
    c=mix(c,vec3(1.,.81,.28),smoothstep(.35,.72,v));
    c=mix(c,vec3(.98,.16,.24),smoothstep(.72,1.,v));
    return sRGBTransferEOTF(vec4(c,1.)).rgb;
  }
`

export const finishes={ice:[.71,.765,.83],jade:[.38,.82,.73],clay:[.85,.51,.43],graphite:[.34,.38,.48]}

// An independent, opaque teaching material. It accepts only a palette colour,
// soft directional lighting and the same scalar strain as the fitted view.
export function studyMaterial({heatMode,stressScale}){
  return new T.ShaderMaterial({
    name:'Aofie V2 · matte study',side:T.DoubleSide,transparent:false,toneMapped:false,lights:true,
    uniforms:{
      ...lightUniforms(),
      heatMode,stressScale,finish:{value:new T.Color()},key:{value:new T.Vector3()},
      mainPower:{value:1},fillPower:{value:1}
    },
    vertexShader:`
      ${spotVertexPars}
      attribute vec3 studyNormal;
      attribute float strain;
      varying vec3 N,V;
      varying float stress;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        V=-p.xyz;
        N=normalMatrix*studyNormal;
        ${spotVertex}
        stress=strain;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec3 N,V;
      varying float stress;
      uniform vec3 finish,key;
      uniform float mainPower,fillPower,heatMode,stressScale;
      ${sceneLightShader}
      ${heatRamp}
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 light=mat3(viewMatrix)*key;
        float keyShade=smoothstep(-.36,1.,dot(n,light));
        float fillShade=smoothstep(-.94,1.,dot(n,normalize(vec3(-.64,.48,.58))));
        float rim=pow(1.-clamp(dot(n,normalize(V)),0.,1.),3.);
        float shade=.10+fillPower*(.12+.21*fillShade+.30*rim)+.73*mainPower*keyShade;
        vec3 color=finish*shade;
        #if NUM_SPOT_LIGHTS > 0
          if(heatMode<.5)color=sceneSurface(V,n,n,finish,vec3(.05),16.,vec3(.32));
        #endif
        if(heatMode>.5){
          vec3 ramp=heatRamp(stress*stressScale)*(.50+.50*keyShade);
          color=mix(.42*color,ramp,smoothstep(.001,.063,stress));
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `
  })
}

// The fitted mesh carries small ridges at the neckline, shoulder edges and
// waistband. Soften lighting on these seams and the moving region in a
// separate buffer to suppress high-frequency normal noise. The simulation,
// draw positions and normal stream for the clothed view remain unchanged.
function studyNormals(data,geometry,normals){
  const {clothEdge,rest,indices,from,attach}=data
  const ids=[],weights=[],row=new Int32Array(clothEdge.length).fill(-1)
  for(let i=0;i<row.length;i++){
    const dist=Math.min(Math.abs(clothEdge[i]),Math.abs(rest[3*i+1]+9.575))
    if(dist>=1.8&&attach[i]<.005)continue
    row[i]=ids.length
    ids.push(3*i)
    weights.push(Math.max(.82*(1-T.MathUtils.smoothstep(dist,.46,1.8)),.93*T.MathUtils.smoothstep(attach[i],.005,.18)))
  }
  const starts=new Uint32Array(ids.length+1)
  for(const k of indices)if(row[k]>=0)starts[row[k]+1]++
  for(let i=1;i<starts.length;i++)starts[i]+=starts[i-1]
  const next=starts.slice(),neighbors=new Uint32Array(starts[ids.length])
  for(let i=0;i<indices.length;i++){
    const slot=row[indices[i]]
    if(slot>=0)neighbors[next[slot]++]=3*indices[i%3===2?i-2:i+1]
  }
  const a=normals.slice(),b=a.slice()
  const attribute=new T.BufferAttribute(new Float32Array(from.length*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('studyNormal',attribute)
  let lastVersion=-1
  return ()=>{
    const version=geometry.attributes.normal.version
    if(lastVersion===version)return
    lastVersion=version
    a.set(normals)
    b.set(normals)
    for(let pass=0;pass<10;pass++){
      const src=pass%2?b:a,dst=pass%2?a:b
      for(let k=0;k<ids.length;k++){
        const i=ids[k],first=starts[k],end=starts[k+1]
        let x=0,y=0,z=0
        for(let t=first;t<end;t++){
          const j=neighbors[t]
          x+=src[j];y+=src[j+1];z+=src[j+2]
        }
        const amount=weights[k],s=amount/Math.max(1,end-first)
        dst[i]=src[i]*(1-amount)+s*x
        dst[i+1]=src[i+1]*(1-amount)+s*y
        dst[i+2]=src[i+2]*(1-amount)+s*z
      }
    }
    const n=attribute.array
    for(let k=0;k<from.length;k++){
      const i=k*3,j=from[k]*3
      n[i]=a[j];n[i+1]=a[j+1];n[i+2]=a[j+2]
    }
    attribute.needsUpdate=true
  }
}

const varyings=`
  varying vec3 vRest;
  varying vec2 vChart;
  varying vec4 vLayer;
`
const fragment=`
  uniform vec3 jerseyTint;
  uniform float mapped, heatMode, stressScale;
  uniform sampler2D torsoDiffuse,torsoSpecular,limbsDiffuse,limbsSpecular;
  float lineMask(float d,float w){
    float aa=clamp(.55*fwidth(d),.005,.12);
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  float yarn(float v){
    return sin(v)*(1.-smoothstep(1.1,3.,fwidth(v)));
  }
  ${heatRamp}
`
// The fitted base layer is always present in this textured material. Its boundary
// follows the original, undeformed garment coordinates, even under a loose top.
const shade=`
  float edge=vLayer.x;
  float x=abs(vRest.x),y=vRest.y,z=vRest.z;
  float aa=clamp(fwidth(edge)*.55,.006,.12);
  float jersey=smoothstep(-aa,aa,edge);
  vec3 exposed=vec3(.61,.38,.29);
  float skinRough=.59;
  if(vLayer.z>1.5){
    exposed=vec3(.065,.062,.093);
  } else if(mapped>.5 && jersey<1.){
    bool arm=vLayer.z>.5;
    exposed=arm?texture2D(limbsDiffuse,vChart).rgb:texture2D(torsoDiffuse,vChart).rgb;
    float spec=arm?texture2D(limbsSpecular,vChart).r:texture2D(torsoSpecular,vChart).r;
    skinRough=clamp(.66-.33*max(0.,spec-.4),.4,.7);
  }
  float seam=mix(.78*(x-10.),x-.53*z-4.88-3.05*smoothstep(-8.,6.,y),smoothstep(0.,4.,z));
  float panel=smoothstep(-.06,.06,seam);
  float band=1.-smoothstep(-9.48,-9.33,y);
  float hem=1.-smoothstep(.39,.54,edge);
  float weave=yarn(30.*(vRest.x+.42*z))*yarn(31.*y);
  vec3 fabric=jerseyTint*(1.05-.28*panel-.24*hem+.026*weave);
  fabric*=1.-.20*lineMask(seam,.057);
  fabric+=vec3(.085)*(lineMask(edge-.57,.028)+lineMask(edge-.68,.018));
  vec3 trim=jerseyTint*(.21+.017*yarn(vRest.x*44.+z*18.));
  trim+=.057*(lineMask(y+9.65,.035)+lineMask(y+11.9,.035));
  fabric=mix(fabric,trim,band);
  diffuseColor.rgb=mix(exposed,fabric,jersey)*vLayer.y;
  if(heatMode>.5){
    diffuseColor.rgb=mix(.42*diffuseColor.rgb,heatRamp(vLayer.w*stressScale),smoothstep(.001,.063,vLayer.w));
  }
  diffuseColor.a=1.;
`
function fittedMaterial(){
  const u={
    torsoDiffuse:{value:null},limbsDiffuse:{value:null},torsoSpecular:{value:null},limbsSpecular:{value:null},
    mapped:{value:0},jerseyTint:{value:new T.Color('#9670ed')},heatMode:{value:0},stressScale:{value:1}
  }
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,transparent:false,roughness:.78,metalness:0})
  material.name='Aofie V2 · fitted jersey'
  material.customProgramCacheKey=()=>'aofieFittedV1'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u)
    shader.vertexShader=varyings+'attribute vec3 original; attribute float clothEdge, ao, region, strain;\n'+
      shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vRest=original;
        vChart=uv;
        vLayer=vec4(clothEdge,ao,region,strain);
      `)
    shader.fragmentShader=varyings+fragment+shader.fragmentShader
      .replace('#include <map_fragment>',shade)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(skinRough,roughness,jersey);')
  }
  return {material,u}
}

async function textures(u,disposed){
  if(!aofieInfo.originalMaps||typeof Image==='undefined')return false
  const loaded=[]
  try{
    for(const [key,source] of Object.entries(aofieMaps)){
      const image=new Image()
      image.src='data:image/jpeg;base64,'+source
      await image.decode()
      if(disposed())return false
      const tex=new T.Texture(image)
      tex.colorSpace=key.endsWith('Diffuse')?T.SRGBColorSpace:T.NoColorSpace
      tex.anisotropy=4
      tex.needsUpdate=true
      loaded.push([key,tex])
    }
    for(const [key,tex] of loaded)u[key].value=tex
    u.mapped.value=1
    return true
  }catch(error){
    console.warn('Aofie texture unavailable. Retaining the opaque fitted material.',error)
    return false
  }finally{
    if(!u.mapped.value)for(const [,tex] of loaded)tex.dispose()
  }
}

export function createAofieAsset(){
  const data=unpack()
  const {rest,clothEdge,ao,indices,from,region,uv,faces}=data
  const m=from.length,positions=rest.slice(),normals=new Float32Array(rest.length)
  const geometry=new T.BufferGeometry()
  const vectors=()=>new Float32Array(3*m)
  const position=vectors(),normal=vectors(),original=vectors(),strain=new Float32Array(m)
  const edge=new Float32Array(m),occ=new Float32Array(m)
  for(let i=0;i<m;i++){
    const k=from[i]
    edge[i]=clothEdge[k];occ[i]=ao[k]
    for(let j=0;j<3;j++)original[3*i+j]=rest[3*k+j]
  }
  function attribute(name,array,size,live=false){
    const a=new T.BufferAttribute(array,size)
    if(live)a.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,a)
    return a
  }
  const pos=attribute('position',position,3,true),norm=attribute('normal',normal,3,true)
  const heat=attribute('strain',strain,1,true)
  attribute('original',original,3)
  attribute('uv',uv,2)
  attribute('region',region,1)
  attribute('ao',occ,1)
  attribute('clothEdge',edge,1)
  geometry.setIndex(new T.BufferAttribute(faces,1))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),84)
  geometry.userData.appearance=aofieInfo
  const {material,u}=fittedMaterial()
  const study=studyMaterial(u)
  let soften
  let disposed=false
  const ready=textures(u,()=>disposed)
  function sync(){
    normalsAt(positions,indices,normals)
    for(let i=0;i<m;i++){
      const s=from[i]*3,d=i*3
      position[d]=positions[s];position[d+1]=positions[s+1];position[d+2]=positions[s+2]
      normal[d]=normals[s];normal[d+1]=normals[s+1];normal[d+2]=normals[s+2]
    }
    pos.needsUpdate=true
    norm.needsUpdate=true
  }
  function updateSurface(p,display,stress){
    u.jerseyTint.value.set(p.tint||'#9670ed')
    u.heatMode.value=+!!display.heat
    u.stressScale.value=.9+.024*(p.elastic??50)
    if(display.heat){
      const stride=stress?.length===rest.length?3:1
      for(let i=0;i<m;i++)strain[i]=stress?.[stride*from[i]]??0
      heat.needsUpdate=true
    }
    if(p.cloth!==false)return material
    soften??=studyNormals(data,geometry,normals)
    soften()
    const props=study.uniforms
    const rgb=Object.hasOwn(finishes,p.finish)?finishes[p.finish]:finishes.ice
    props.finish.value.setRGB(...rgb,T.SRGBColorSpace)
    const azimuth=(p.azimuth??-38)*Math.PI/180
    props.key.value.set(Math.sin(azimuth),.88,Math.cos(azimuth)).normalize()
    props.mainPower.value=(p.keyLight??100)/100
    props.fillPower.value=(p.fillLight??100)/100
    return study
  }
  function dispose(){
    if(disposed)return
    disposed=true
    for(const key of Object.keys(aofieMaps)){
      u[key].value?.dispose()
      u[key].value=null
    }
    geometry.dispose()
    material.dispose()
    study.dispose()
  }
  sync()
  return {...data,geometry,material,positions,normals,sync,ready,updateSurface,dispose,
    info:aofieInfo,tips:aofieInfo.tips,probes:aofieInfo.probes}
}
