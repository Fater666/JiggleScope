// The native f_mb controls act on material vertices. Build the response once
// in the original Genesis index space, then sample it at each solver target.
// No change to the saved figure, its size control or its reference pose.
import {nativeArray} from './nativeTorsoData.js'
import {clamp} from './physics.js'

const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const shapes=new WeakMap()
export function pressureField(asset,body){
  let field=shapes.get(asset)
  if(!field){
    const {rest,neutral,attach,ids,freedom,shoulder,adjacent}=asset
    const left=nativeArray('flatL'),right=nativeArray('flatR')
    const leftWidth=nativeArray('widthL'),rightWidth=nativeArray('widthR')
    const diameter=nativeArray('diameter')
    field=new Float32Array(rest.length)
    const live=[]
    const scale=clamp(Math.cbrt(body.joint.calibration.volumeLitres/1.79),.60,1.27)
    const sternum=.5*(rest[3*2593+2]+rest[3*7217+2])
    for(const id of ids){
      const i=3*id
      if(attach[id]<.012||!freedom[id]||shoulder[id]||Math.abs(neutral[i])<.085)continue
      const positive=neutral[i]>0
      const flat=positive?left:right,width=positive?leftWidth:rightWidth
      const z=rest[i+2],side=positive?1:-1
      const crown=smooth((z-sternum)/(1.25*asset.radius))
      const outside=smooth((Math.abs(rest[i])-2.5*asset.radius)/asset.radius)
      const projection=smooth((z-(.57-.21*outside)*sternum)/(1.09*asset.radius))
      const w=smooth(attach[id]/.56)*Math.sqrt(freedom[id])*scale*projection
      live.push(id)
      // Redistribute in the plane of the chest. The stock width control
      // also rotates the front inward. Its Z term would undo the load on
      // the medial side and leave a high ridge when the torso is horizontal.
      field[i]=w*(1.14*flat[i]+.78*width[i]+.87*diameter[i]+side*.66*crown)
      field[i+1]=w*(flat[i+1]+1.58*diameter[i+1])
      field[i+2]=w*(.65*flat[i+2]-.84*crown)*smooth((z-.37*sternum)/(2.25*asset.radius))
    }
    // Smooth gradients over welded material neighbours, never across a fold.
    const tmp=field.slice()
    for(let n=0;n<4;n++){
      for(const id of live)for(let k=0;k<3;k++){
        let sum=0
        for(const v of adjacent[id])sum+=field[3*v+k]
        tmp[3*id+k]=.66*field[3*id+k]+.34*sum/adjacent[id].length
      }
      field.set(tmp)
    }
    shapes.set(asset,field)
  }
  const {target,anchor}=bindMotionField(body,field)
  let x=0,z=0
  for(const [n,s] of body.sets.entries())if(s.group!==3){
    x+=body.rest[3*n];z+=body.rest[3*n+2]
  }
  return {field,target,anchor,yaw:Math.atan2(Math.abs(x),z)}
}

export function bindMotionField(body,field){
  const target=new Float32Array(body.rest.length),anchor=target.slice()
  const {starts,influence,coeff}=body.anchorMap
  for(const [n,s] of body.sets.entries()){
    for(let k=0;k<3;k++)target[3*n+k]=field[3*s.target+k]
  }
  for(const [n,s] of body.sets.entries())for(let k=0;k<3;k++){
    let v=field[3*s.anchor+k]
    for(let j=starts[n];j<starts[n+1];j++)v-=coeff[j]*target[influence[j]+k]
    anchor[3*n+k]=v
  }
  return {field,target,anchor}
}

// Measure how far the centre ring has sunk relative to the outer ring.
// Subtract the previous shape contribution to avoid self-amplification.
export function settlePressure(b,j,dt,back,support){
  if(!back&&!b.flatten)return
  const {sets,x,rest,slide,motion}=b
  let rim=0,centre=0,nr=0,nc=0,sx=0,sz=0
  for(let n=0;n<sets.length;n++){
    const group=sets[n].group
    if(group===3)continue
    const i=n*3+2
    const position=x[i]-b.flatten*motion.pressure.target[i]
    const z=position-rest[i]
    sx+=x[i-2]-b.flatten*motion.pressure.target[i-2]
    sz+=position
    if(group===1){rim+=z;nr++}
    else if(group===2){centre+=z;nc++}
  }
  const depth=Math.max(0,.5*(rim/nr-centre/nc-slide[2]))
  const compression=depth/(.11*j.lever)
  // Both depth loss and outward deviation of the whole patch contribute.
  const yaw=Math.atan2(Math.abs(sx),sz)-motion.pressure.yaw
  const outward=clamp(yaw/(5*Math.PI/180),0,1.5)
  const goal=1.32*Math.tanh(back*(.60*compression+.27*outward)/(1+.65*support))
  b.flatten+=(goal-b.flatten)*(1-Math.exp(-16*dt))
  if(b.flatten<1e-7)b.flatten=0
}
