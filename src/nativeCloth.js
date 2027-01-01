import {BufferAttribute} from 'three'
import {AOFIE_Y} from './aofieBinding.js'

// The draw mesh keeps Genesis IDs, including the unused full-body vertices
// and appended render caps. Sample just the native upper-body polygons for
// contact, with an extra midpoint on each edge for straps and narrow seams.
export function nativeClothSurface(source,skin){
  const {ids,indices,shoulder,neutral}=source
  const from=[],to=[],faces=[],edges=new Map()
  const order=new Uint16Array(shoulder.length)
  for(const id of ids){
    order[id]=from.length
    from.push(3*id)
    to.push(3*id)
  }
  function midpoint(a,b){
    const key=Math.min(a,b)*65536+Math.max(a,b)
    let id=edges.get(key)
    if(id===undefined){
      id=from.length
      edges.set(key,id)
      from.push(3*a)
      to.push(3*b)
    }
    return id
  }
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    const d=midpoint(a,b),e=midpoint(b,c),f=midpoint(c,a)
    faces.push(order[a],d,f, d,order[b],e, f,e,order[c], d,e,f)
  }
  const count=from.length,one=Uint32Array.from(from),two=Uint32Array.from(to)
  const original=new Float32Array(count*3),position=original.slice(),normal=original.slice()
  const {original:r,position:v,normal:n}=skin.attributes
  // Cut armholes in material coordinates, independent of enlargement and
  // arm swing. The contour uses the actual shoulder skinning weights.
  const opening=new Float32Array(count)
  for(let i=0;i<count;i++){
    const a=one[i],b=two[i],k=3*i
    for(let j=0;j<3;j++)original[k+j]=.5*(r.array[a+j]+r.array[b+j])
    const x=Math.abs(.5*(neutral[a]+neutral[b]))
    const y=.5*(neutral[a+1]+neutral[b+1])+AOFIE_Y
    const arm=.5*(shoulder[a/3]+shoulder[b/3])
    // A projection-space width cut would punch holes in wide figures.
    // Narrow the strap only above the breast and below the neckline.
    opening[i]=Math.min(9*(.26-arm),Math.max(17.5-y,13.8-x),28.3-y,y+15)
  }
  function follow(){
    const p=v.array,m=n.array
    for(let i=0;i<count;i++){
      const a=one[i],b=two[i],k=3*i
      for(let j=0;j<3;j++)position[k+j]=.5*(p[a+j]+p[b+j])
      const x=m[a]+m[b],y=m[a+1]+m[b+1],z=m[a+2]+m[b+2]
      const s=1/(Math.sqrt(x*x+y*y+z*z)||1)
      normal[k]=x*s;normal[k+1]=y*s;normal[k+2]=z*s
    }
  }
  return {index:new BufferAttribute(Uint16Array.from(faces),1),userData:{nativeOpening:opening,source,skin},
    attributes:{original:new BufferAttribute(original,3),position:new BufferAttribute(position,3),
      normal:new BufferAttribute(normal,3)},follow}
}

// A close-fitting panel must bridge a fold instead of following both sides
// into the body. Build the outer contact envelope in angle / height space
// from this frame's actual skin. Its slope limit models material tension.
// Neither the references nor the simulated points are modified.
export function fitNativePanel(layer,item,source){
  const {geo,normal,base,follow}=layer,rest=geo.attributes.original.array
  const {nativeOpening}=source.userData
  const positions=source.attributes.position.array,initial=source.attributes.original.array
  // Include the full upward stroke at high softness. The neckline taper
  // belongs to the cut piece of material, even when it travels past 21 cm.
  // Allow the moving lower fold to descend past the standing waist plane.
  // Sixteen extra 4 mm rows preserve the existing grid above that plane.
  const W=97,extraRows=16,H=116+extraRows,mid=(W-1)/2
  const grid=new Float32Array(W*H),tmp=grid.slice(),envelope=grid.slice()
  const {max,min,atan2,sqrt}=Math
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
  const broad=[1,6,7,8,9,10,11].includes(item.id)
  let extension=0
  const h=broad?.33:.56,v=broad?.34:.5
  const active=[],band=[],baseRadius=new Float32Array(rest.length/3)
  for(let i=0;i<rest.length;i+=3){
    baseRadius[i/3]=sqrt(rest[i]**2+(rest[i+2]+3)**2)
    // Include the whole material taper in project(). Otherwise a shoulder
    // triangle can have two projected corners and one trapped on the skin.
    if(rest[i+2]>-6&&rest[i+1]>-12&&rest[i+1]<27)active.push(i)
    if(rest[i+1]<-6)band.push(i)
  }
  // The display cap is not part of the cloth reference. Continue a closed
  // waist around the section so that the hem cannot catch on its cut edge.
  const waist=new Float32Array(96)
  function sampleWaist(){
    waist.fill(0)
    for(let i=0;i<positions.length;i+=3){
      const d=Math.abs(positions[i+1]+11.7)
      if(d>2.6||nativeOpening[i/3]<-.1)continue
      const x=positions[i],z=positions[i+2],r=sqrt(x*x+z*z)-.31*d
      const j=Math.round(atan2(x,z)*48/Math.PI)
      for(let k=-3;k<=3;k++){
        const h=(96+j+k)%96
        waist[h]=max(waist[h],r-.29*Math.abs(k))
      }
    }
    for(let j=0;j<96;j++)tmp[j]=.25*(waist[(j+95)%96]+2*waist[j]+waist[(j+1)%96])
    waist.set(tmp.subarray(0,96))
  }
  function waistband(p){
    for(const i of band){
      const x=p[i],z=p[i+2],y=p[i+1],r=sqrt(x*x+z*z)
      if(r<1||y>-6)continue
      const a=96+atan2(x,z)*48/Math.PI,j=a|0,t=a-j
      const lift=max(0,waist[j%96]*(1-t)+waist[(j+1)%96]*t+.54-r)
      const s=1+lift*smooth((-y-6)/4)/r
      p[i]*=s;p[i+2]*=s
    }
  }
  function raster(){
    grid.fill(0)
    for(let j=0;j<positions.length;j+=3){
      if(nativeOpening[j/3]<-.12||positions[j+2]<-1.6)continue
      const x=positions[j],y=positions[j+1],z=positions[j+2]+3
      const u=Math.round(mid+atan2(x,z)*32),t=Math.round((y+12)*2.5)+extraRows
      if(u<0||u>=W||t<0||t>=85+extraRows+Math.round(31*extension))continue
      const i=t*W+u
      // A widening lower fold can fall between samples after smoothing.
      // Project its lateral expansion onto the local radial direction.
      // Add up to one grid spacing of clearance only where it moves out.
      const radius=sqrt(x*x+z*z)
      const spread=(Math.abs(x)-Math.abs(initial[j]))*Math.abs(x)/radius
      grid[i]=max(grid[i],radius+.4*smooth(spread/1.25))
    }
    for(let i=0;i<grid.length;i+=W){
      for(let k=i+1;k<i+W;k++)grid[k]=max(grid[k],grid[k-1]-h)
      for(let k=i+W-2;k>=i;k--)grid[k]=max(grid[k],grid[k+1]-h)
    }
    for(let i=W;i<grid.length;i++)grid[i]=max(grid[i],grid[i-W]-v)
    for(let i=grid.length-W-1;i>=0;i--)grid[i]=max(grid[i],grid[i+W]-v)
    // Laplacian smoothing can cut into a projecting lower fold. Keep
    // the raw angular envelope as a one-sided bound on the smoothed fit.
    envelope.set(grid)
    for(let pass=0;pass<3;pass++){
      for(let i=1;i<grid.length-1;i++)tmp[i]=.25*(grid[i-1]+2*grid[i]+grid[i+1])
      for(let i=W;i<grid.length-W;i++)grid[i]=.25*(tmp[i-W]+2*tmp[i]+tmp[i+W])
    }
    for(let i=0;i<grid.length;i++)grid[i]=max(grid[i],envelope[i]-.06)
  }
  function project(p,gap,n){
    for(const i of active){
      const x=p[i],y=p[i+1],z=p[i+2]+3
      // Carry the lower taper with displaced material, keeping the waist
      // and stationary folds on the existing clearance profile.
      const lower=y+min(extraRows/2.5,max(0,rest[i+1]-y))
      if(z<1||lower<=-11||y>=21+12*extension)continue
      const s=mid+atan2(x,z)*32,t=(y+12)*2.5+extraRows
      if(s<0||s>=W-1)continue
      const u=s|0,b=t|0,k=b*W+u,a=s-u,c=t-b
      const limit=(1-c)*((1-a)*grid[k]+a*grid[k+1])+c*((1-a)*grid[k+W]+a*grid[k+W+1])
      const r=sqrt(x*x+z*z)
      // During large excursions a stretched panel edge can cut through
      // the fold even with both corner samples clear. Reserve up to one
      // grid cell for the edge, once on the final cloth, never on its base.
      const extra=n?0:.35*smooth((r-baseRadius[i/3]-5)/5)
      if(r>=limit+gap&&!extra)continue
      const height=y-extension*max(0,y-rest[i+1])
      // Blend at the material edge too. During a large stroke two samples
      // straddling the armhole can both move in front of the section.
      // Keep the armhole taper continuous even at ordinary softness. Reach
      // full clearance above the waist before a downward stroke arrives.
      const rim=smooth((rest[i+2]+6)/4)
      const blend=rim*smooth((z-1)/(4-extension))*smooth((lower+11)/2.25)*smooth((21+6*extension-height)/6)
      const lift=(max(0,limit+gap-r)+extra)*blend/r
      p[i]+=x*lift;p[i+2]+=z*lift
      if(n){
        const w=smooth(lift*4)
        n[i]+=w*(x/r-n[i]);n[i+1]*=1-w;n[i+2]+=w*(z/r-n[i+2])
      }
    }
  }
  // Blend the fabric lighting normals across the folds of a broad panel.
  // Do not move the fabric back through the skin after collision projection.
  const links=[],offsets=[0],smoothIds=[],amount=[]
  if(broad){
    const rows=[],tri=geo.index.array,edge=geo.attributes.edge.array
    for(let k=0;k<tri.length;k++){
      const i=tri[k],j=tri[k%3===2?k-2:k+1]
      ;(rows[i]??=[]).push(3*j)
    }
    for(const i of active){
      const y=rest[i+1]
      const w=smooth((rest[i+2]-1)/4)*smooth((y+9)/4)*smooth((13-y)/7)*smooth(edge[i/3]/1.2)
      if(w>0&&rows[i/3]){
        smoothIds.push(i);amount.push(.4*w)
        links.push(...rows[i/3]);offsets.push(links.length)
      }
    }
  }
  const buf=base.slice()
  if(broad)layer.shade=()=>{
    const p=geo.attributes.normal.array
    for(let pass=0;pass<3;pass++){
      for(let k=0;k<smoothIds.length;k++){
        const i=smoothIds[k],a=offsets[k],b=offsets[k+1]
        let x=0,y=0,z=0
        for(let q=a;q<b;q++){
          const j=links[q]
          x+=p[j];y+=p[j+1];z+=p[j+2]
        }
        const t=amount[k],s=t/(b-a)
        buf[i]=(1-t)*p[i]+s*x
        buf[i+1]=(1-t)*p[i+1]+s*y
        buf[i+2]=(1-t)*p[i+2]+s*z
      }
      for(const i of smoothIds){
        p[i]=buf[i];p[i+1]=buf[i+1];p[i+2]=buf[i+2]
      }
    }
    for(const i of smoothIds){
      const scale=1/(Math.sqrt(p[i]**2+p[i+1]**2+p[i+2]**2)||1)
      p[i]*=scale;p[i+1]*=scale;p[i+2]*=scale
    }
  }
  layer.follow=p=>{
    extension=p?.TittyMagic?.enabled?smooth(max(p.TittyMagic.joint,p.TittyMagic.soft)/100):p?smooth(max((p.jointSoftness-100)/100,(p.skinSoftness-100)/100,
      (24-max(p.elastic,p.ligament))/20)):0
    follow()
    raster()
    project(base,.12,normal)
    if(band.length){sampleWaist();waistband(base)}
  }
  layer.clearance=()=>{
    const p=geo.attributes.position.array
    layer.relax?.(p)
    project(p,(layer.margin??.39)+.23*extension)
    if(band.length)waistband(p)
  }
}
