import * as T from 'three'

// AofieScene and Korisaki's masked fabrics share a lighting model. Keep
// Three's skinning, light transforms and shadow lookups, and evaluate the
// cloth response in linear light. The studio supplies irradiance in Three
// units, so a white Lambert reference at normal incidence receives E / pi.
const fragmentShader=`
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <normal_pars_fragment>
  #include <uv_pars_fragment>

  varying vec3 vViewPosition;
  uniform vec3 dye, specColor, subColor;
  uniform float diffuseOffset, specOffset, glossOffset, glossPower, specIntensity;
  uniform float diffuseBump, specBump, fresnel, iblFilter;
  uniform sampler2D bumpTex, specTex;
  uniform vec4 bumpST, specST;
  #ifdef FABRIC_DIFFUSE
    uniform sampler2D diffuseTex;
    uniform vec4 diffuseST;
  #endif
  #ifdef FABRIC_GLOSS
    uniform sampler2D glossTex;
    uniform vec4 glossST;
  #endif
  #ifdef FABRIC_ALPHA
    uniform sampler2D alphaTex;
    uniform vec4 alphaST;
    uniform float cutoff;
  #endif

  vec2 chart(vec4 st){return vUv*st.xy+st.zw;}

  struct Cloth {
    vec3 albedo;
    vec3 specular;
    vec3 specNormal;
    float exponent;
  };

  // VaM broadens the diffuse response by channel using its subdermis
  // color. Only specular has the narrow cutoff at grazing light incidence.
  void clothLight(IncidentLight light, vec3 position, vec3 nd, vec3 v, vec3 unused,
                  Cloth cloth, inout ReflectedLight result){
    float nl=saturate(dot(nd,light.direction));
    vec3 wrap=.5*subColor;
    vec3 scatter=2.*(1.-wrap)*mix(wrap,vec3(1.),nl)*pow2(.5+.5*nl);
    vec3 irradiance=light.color*RECIPROCAL_PI;
    result.directDiffuse+=irradiance*cloth.albedo*scatter;
    vec3 h=normalize(light.direction+v);
    float nh=saturate(dot(cloth.specNormal,h));
    float peak=(cloth.exponent+2.)*(.25*RECIPROCAL_PI);
    result.directSpecular+=irradiance*cloth.specular*peak*pow(nh,cloth.exponent)*saturate(10.*nl);
  }
  #define RE_Direct clothLight

  // The studio's hemisphere is a constant and a first-order sky/ground
  // gradient. Apply the corresponding two bands of the VaM ambient term.
  vec3 environment(vec3 ns){
    vec3 ambient=ambientLightColor;
    #ifdef USE_LIGHT_PROBES
      ambient+=getLightProbeIrradiance(lightProbe,ns);
    #endif
    #if NUM_HEMI_LIGHTS > 0
      vec3 k=1.-subColor/3.;
      vec3 response=mix(k,k*k,subColor);
      for(int i=0;i<NUM_HEMI_LIGHTS;i++){
        vec3 sky=hemisphereLights[i].skyColor,ground=hemisphereLights[i].groundColor;
        float angle=dot(ns,hemisphereLights[i].direction);
        ambient+=.5*(sky+ground+response*angle*(sky-ground));
      }
    #endif
    return abs(ambient)*(1.-iblFilter)*RECIPROCAL_PI;
  }

  void main(){
    float coverage=1.;
    #ifdef FABRIC_ALPHA
      float mask=texture2D(alphaTex,chart(alphaST)).g;
      float aa=max(fwidth(mask)*.5,.001);
      coverage=smoothstep(cutoff-aa,cutoff+aa,mask);
      if(coverage<=0.)discard;
    #endif
    vec3 n=normalize(vNormal);
    vec3 t=normalize(vTangent-dot(vTangent,n)*n);
    vec3 b=cross(n,t);
    if(dot(b,vBitangent)<0.)b=-b;
    // Normal inputs use positive green, R*A for X and a reconstructed
    // Z. The trim's grayscale map is not a three-channel XYZ normal.
    vec4 sampleN=texture2D(bumpTex,chart(bumpST));
    vec2 xy=2.*vec2(sampleN.r*sampleN.a,sampleN.g)-1.;
    vec3 mapped=normalize(mat3(t,b,n)*vec3(xy,sqrt(max(0.,1.-dot(xy,xy)))));
    // The original two-sided pass keeps the authored normal on both sides.
    vec3 normal=normalize(mix(n,mapped,diffuseBump));
    vec3 ns=normalize(mix(n,mapped,specBump));
    vec3 viewDir=normalize(vViewPosition);

    vec3 base=vec3(1.);
    #ifdef FABRIC_DIFFUSE
      base=texture2D(diffuseTex,chart(diffuseST)).rgb;
    #endif
    float gloss=1.;
    #ifdef FABRIC_GLOSS
      gloss=texture2D(glossTex,chart(glossST)).r;
    #endif
    float rough=1.-saturate(gloss+glossOffset);
    float q=1.-saturate(dot(ns,viewDir));
    float angle=pow2(1.-fresnel)+2.*fresnel*(1.-fresnel)*q+pow2(fresnel)*q*q*q;
    float power=specIntensity*(.05+.95*angle);
    vec3 spec=saturate(texture2D(specTex,chart(specST)).rgb+specOffset);
    Cloth material;
    material.albedo=dye*saturate(base+diffuseOffset);
    material.specular=spec*specColor*mix(sqrt(power),power,.922444);
    material.exponent=exp2(mix(glossPower,1.,rough*rough));
    material.specNormal=ns;
    ReflectedLight reflectedLight=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
    #include <lights_fragment_begin>
    vec3 color=reflectedLight.directDiffuse+reflectedLight.directSpecular+material.albedo*environment(ns);
    gl_FragColor=vec4(color,coverage);
    #include <colorspace_fragment>
  }
`

export function vamClothMaterial(slot,texture){
  const color=new T.Color(slot.color)
  const linear=rgb=>new T.Color().fromArray(rgb).convertSRGBToLinear()
  const values={
    dye:color,specColor:linear(slot.specColor),subColor:linear(slot.subColor),
    diffuseOffset:slot.offset,specOffset:slot.specOffset,glossOffset:slot.glossOffset,
    glossPower:slot.gloss,specIntensity:slot.spec,diffuseBump:slot.bump,specBump:slot.specBump,
    fresnel:slot.fresnel,iblFilter:slot.iblFilter
  }
  const defines={USE_UV:'',USE_TANGENT:''}
  for(const [name,key] of [['diffuse','MainTex'],['bump','BumpMap'],['spec','SpecTex'],['gloss','GlossTex'],['alpha','AlphaTex']]){
    if(!slot[key])continue
    values[name+'ST']=new T.Vector4().fromArray(slot[key+'ST'])
    values[name+'Tex']=texture(slot[key],key==='MainTex')
    if(name==='diffuse'||name==='gloss'||name==='alpha')defines['FABRIC_'+name.toUpperCase()]=''
  }
  if(slot.AlphaTex)values.cutoff=.5-slot.alphaAdjust
  const uniforms=T.UniformsUtils.clone(T.UniformsLib.lights)
  for(const [key,value] of Object.entries(values))uniforms[key]={value}
  const material=new T.ShaderMaterial({uniforms,defines,side:T.DoubleSide,lights:true,
    vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader})
  // Same live color interface as the rest of the wardrobe.
  material.color=color
  // Three's shadow depth material must discard the same shape as the main pass.
  if(slot.AlphaTex){
    material.alphaMap=values.alphaTex
    material.alphaTest=values.cutoff
    material.alphaToCoverage=true
  }
  return material
}

// UV derivatives and handedness are fixed. Reuse them when the cloth moves,
// avoiding the per-vertex object allocations of computeTangents every frame.
export function fabricTangents(geo){
  geo.computeTangents()
  const {position,normal,uv,tangent}=geo.attributes
  tangent.setUsage(T.DynamicDrawUsage)
  const index=geo.index.array,t=tangent.array,p=position.array,n=normal.array
  const factors=new Float32Array(2*index.length/3)
  for(let i=0,j=0;i<index.length;i+=3,j+=2){
    const a=index[i],b=index[i+1],c=index[i+2]
    const dv=uv.getY(b)-uv.getY(a),ev=uv.getY(c)-uv.getY(a)
    const det=(uv.getX(b)-uv.getX(a))*ev-(uv.getX(c)-uv.getX(a))*dv
    if(!det)continue
    factors[j]=ev/det;factors[j+1]=-dv/det
  }
  return ()=>{
    for(let i=0;i<t.length;i+=4)t[i]=t[i+1]=t[i+2]=0
    for(let i=0,j=0;i<index.length;i+=3,j+=2){
      const a=index[i],b=index[i+1],c=index[i+2]
      for(let k=0;k<3;k++){
        const d=(p[3*b+k]-p[3*a+k])*factors[j]+(p[3*c+k]-p[3*a+k])*factors[j+1]
        t[4*a+k]+=d;t[4*b+k]+=d;t[4*c+k]+=d
      }
    }
    for(let i=0,j=0;i<t.length;i+=4,j+=3){
      const dot=t[i]*n[j]+t[i+1]*n[j+1]+t[i+2]*n[j+2]
      const x=t[i]-dot*n[j],y=t[i+1]-dot*n[j+1],z=t[i+2]-dot*n[j+2]
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
      t[i]=x*scale;t[i+1]=y*scale;t[i+2]=z*scale
    }
    tangent.needsUpdate=true
  }
}
