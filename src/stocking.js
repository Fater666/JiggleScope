// Sheer nylon bodystocking renderer, procedural textile library & tear/ladder engine.
// Adapted from guishiw/filament-lab (MIT License, Copyright (c) 2026 guishiw)
// https://github.com/guishiw/filament-lab
import * as T from 'three'
import {lightUniforms,sceneLightShader,spotVertex,spotVertexPars} from './sceneLighting.js'

const TAU=Math.PI*2
const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v
const smooth=(lo,hi,x)=>{
  const t=clamp((x-lo)/(hi-lo),0,1)
  return t*t*(3-2*t)
}

export const stockingStyles={
  black:'Obsidian Black',
  white:'Pearl Ivory',
  fishnet:'Black Fishnet',
  lace:'Ivory Lace'
}
export const stockingPresets={
  black:  {ivory:0,patterned:false,color:'#18171e',repeat:[1,1]},
  white:  {ivory:1,patterned:false,color:'#f0ece3',repeat:[1,1]},
  fishnet:{ivory:0,patterned:true, color:'#18171e',repeat:[40,28],kind:'fishnet'},
  lace:   {ivory:1,patterned:true, color:'#f0ece3',repeat:[4,3.5],kind:'lace'}
}
export const stockingDefaults={
  stockingStyle:'black',
  stockingDenier:20,
  stockingElastic:60,
  stockingTear:true
}

// Cylindrical torso UV chart (u wraps cleanly at the back spine; v spans -24..+26 cm).
const CHART_Z=2.5,CHART_Y0=-24,CHART_SPAN=50,CHART_CIRC=84
export function torsoChart(x,y,z){
  let u=Math.atan2(x,z+CHART_Z)/TAU+.5
  u=((u%1)+1)%1
  const v=clamp((y-CHART_Y0)/CHART_SPAN,0,1)
  return [u,v]
}

function makeCanvas(w,h=w){
  if(typeof document==='undefined')return null
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c
}

// Procedural fishnet & botanical lace textures ported from guishiw/filament-lab src/textiles.js (MIT).
function drawDiagonalNet(ctx,size,step,width,bright){
  for(const slope of [-1,1]){
    const path=new Path2D()
    for(let x=-size*2;x<=size*2;x+=step){
      path.moveTo(x,0)
      path.lineTo(x+slope*size,size)
    }
    ctx.strokeStyle=bright?'#b4b4b4':'#6c6c6c'
    ctx.lineWidth=width
    ctx.stroke(path)
    ctx.strokeStyle=bright?'#ffffff':'#a8a8a8'
    ctx.lineWidth=width*.44
    ctx.stroke(path)
  }
}

function buildFishnetTexture(){
  const canvas=makeCanvas(256)
  if(!canvas){
    const d=new Uint8Array(64*64*4)
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const on=Math.abs(((x+y)%32)-16)<2||Math.abs(((x-y+64)%32)-16)<2
      const v=on?240:0,i=(y*64+x)*4
      d[i]=d[i+1]=d[i+2]=v;d[i+3]=255
    }
    const t=new T.DataTexture(d,64,64,T.RGBAFormat)
    t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
    return t
  }
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#000000'
  ctx.fillRect(0,0,256,256)
  drawDiagonalNet(ctx,256,256,17,true)
  for(const [x,y] of [[0,0],[256,0],[128,128],[0,256],[256,256]]){
    ctx.fillStyle='#eaeaea'
    ctx.beginPath()
    ctx.ellipse(x,y,9.5,15.5,-.24,0,TAU)
    ctx.fill()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=8
  return tex
}

function buildLaceTexture(){
  const size=512
  const canvas=makeCanvas(size)
  if(!canvas){
    const d=new Uint8Array(64*64*4).fill(180)
    const t=new T.DataTexture(d,64,64,T.RGBAFormat)
    t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
    return t
  }
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#050505'
  ctx.fillRect(0,0,size,size)
  drawDiagonalNet(ctx,size,32,1.55,false)
  ctx.lineCap='round'
  ctx.lineJoin='round'
  function drawLeaf(x,y,rot,sc){
    ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(sc,sc)
    const p=new Path2D('M0 0 C-20 -10 -22 -34 -7 -66 C12 -46 18 -18 0 0Z')
    ctx.fillStyle='#9f9f9f';ctx.fill(p)
    ctx.strokeStyle='#ececec';ctx.lineWidth=3;ctx.stroke(p)
    ctx.strokeStyle='#dadada';ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(0,-2);ctx.quadraticCurveTo(0,-34,-7,-62);ctx.stroke()
    ctx.restore()
  }
  function drawFlower(x,y,sc,turn){
    ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(sc,sc)
    for(let i=0;i<5;i++){
      ctx.rotate(TAU/5)
      const petal=new Path2D('M-4 -6 C-18 -13 -24 -27 -15 -38 C-9 -44 -2 -43 0 -39 C8 -46 18 -41 20 -31 C22 -20 11 -11 4 -6 Q0 -11 -4 -6Z')
      ctx.fillStyle='#969696';ctx.fill(petal)
      ctx.strokeStyle='#f3f3f3';ctx.lineWidth=3.8;ctx.stroke(petal)
    }
    ctx.fillStyle='#f4f4f4'
    ctx.beginPath();ctx.arc(0,0,6.5,0,TAU);ctx.fill()
    ctx.restore()
  }
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
    ctx.save();ctx.translate(ox*size,oy*size)
    for(let strand=0;strand<2;strand++){
      ctx.save();ctx.translate(strand*256,strand*256)
      const stem=new Path2D('M104 0 C40 82 50 158 122 232 S172 428 104 512')
      ctx.strokeStyle='#b4b4b4';ctx.lineWidth=5.6;ctx.stroke(stem)
      ctx.strokeStyle='#f0f0f0';ctx.lineWidth=2.2;ctx.stroke(stem)
      const twigs=new Path2D('M72 126 Q106 102 130 82 M131 246 Q96 235 76 208 M148 394 Q182 378 202 348')
      ctx.strokeStyle='#d8d8d8';ctx.lineWidth=3.6;ctx.stroke(twigs)
      drawLeaf(76,134,-.78,.78);drawLeaf(112,102,.82,.84);drawLeaf(135,250,.9,.74)
      drawLeaf(147,386,-.74,.82);drawLeaf(184,366,.5,.65)
      drawFlower(138,78,strand?.74:.88,.32);drawFlower(74,204,.56,-.14);drawFlower(202,344,.62,.61)
      ctx.restore()
    }
    ctx.restore()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=8
  return tex
}

let sharedTiles
function textileLibrary(){
  return sharedTiles??={fishnet:buildFishnetTexture(),lace:buildLaceTexture()}
}

// 1024x1024 RGB integrity map ported from guishiw/filament-lab createTearSystem (MIT):
// R = remaining opacity (0 hole, 26..220 ladders, 255 intact)
// G = solid tear boundary (drives 3D lit curled lip in shader)
// B = frayed fiber highlight channel ((1 - B) * R shimmers with silk spec)
const MASK_W=1024,MASK_H=1024,REL_W=128,REL_H=128

export class StockingDamage {
  constructor(){
    this.holes=[]
    this.history=[]
    this.relief=new Float32Array(REL_W*REL_H)
    this.canvas=makeCanvas(MASK_W,MASK_H)
    if(this.canvas){
      this.pen=this.canvas.getContext('2d',{willReadFrequently:true})
      this.stampCanvas=makeCanvas(MASK_W,MASK_H)
      this.stampPen=this.stampCanvas.getContext('2d',{willReadFrequently:true})
      this.relCanvas=makeCanvas(REL_W,REL_H)
      this.relCtx=this.relCanvas.getContext('2d',{willReadFrequently:true})
      this.pen.fillStyle='#ffffff'
      this.pen.fillRect(0,0,MASK_W,MASK_H)
      this.texture=new T.CanvasTexture(this.canvas)
      this.texture.wrapS=T.RepeatWrapping
      this.texture.wrapT=T.ClampToEdgeWrapping
      this.texture.anisotropy=4
      this.texture.needsUpdate=true
    }else{
      // Headless Node test fallback (256x256 RGBA DataTexture)
      this.fbW=256;this.fbH=256
      this.pixels=new Uint8Array(this.fbW*this.fbH*4).fill(255)
      this.texture=new T.DataTexture(this.pixels,this.fbW,this.fbH,T.RGBAFormat)
      this.texture.wrapS=T.RepeatWrapping
      this.texture.wrapT=T.ClampToEdgeWrapping
      this.texture.magFilter=T.LinearFilter
      this.texture.minFilter=T.LinearFilter
      this.texture.generateMipmaps=false
      this.texture.needsUpdate=true
    }
  }
  get count(){return this.holes.length}
  get hasUndo(){return this.history.length>0}
  clear(){
    if(!this.holes.length&&!this.history.length)return
    this.holes.length=0
    this.history.length=0
    this.relief.fill(0)
    if(this.pen){
      this.pen.fillStyle='#ffffff'
      this.pen.fillRect(0,0,MASK_W,MASK_H)
    }else{
      this.pixels.fill(255)
    }
    this.texture.needsUpdate=true
  }
  undo(){
    const snap=this.history.pop()
    if(!snap)return false
    this.holes=snap.holes
    if(this.pen){
      this.pen.putImageData(snap.pixels,0,0)
      this.#updateReliefCanvas()
    }else{
      this.pixels.set(snap.pixels)
      this.#updateReliefFallback()
    }
    this.texture.needsUpdate=true
    return true
  }
  missingAt(x,y,z){
    if(!this.holes.length)return 0
    const [u,v]=torsoChart(x,y,z)
    if(this.pen){
      const px=Math.floor(u*MASK_W)&(MASK_W-1)
      const py=clamp(Math.floor((1-v)*MASK_H),0,MASK_H-1)
      const r=this.pen.getImageData(px,py,1,1).data[0]/255
      return 1-r
    }
    const px=Math.floor(u*this.fbW)&(this.fbW-1)
    const py=clamp(Math.floor(v*this.fbH),0,this.fbH-1)
    return 1-this.pixels[(py*this.fbW+px)*4]/255
  }
  // Smooth opening field [0..1] for 3D tear-lip relief (filament-lab computeOpeningField).
  reliefAt(x,y,z){
    if(!this.holes.length)return 0
    const [u,v]=torsoChart(x,y,z)
    const fx=u*REL_W-.5,fy=clamp((1-v)*REL_H-.5,0,REL_H-1)
    const c0=((Math.floor(fx)%REL_W)+REL_W)%REL_W,c1=(c0+1)%REL_W
    const r0=clamp(Math.floor(fy),0,REL_H-1),r1=Math.min(REL_H-1,r0+1)
    const tx=fx-Math.floor(fx),ty=fy-r0
    const a=r0*REL_W,b=r1*REL_W
    const top=this.relief[a+c0]+(this.relief[a+c1]-this.relief[a+c0])*tx
    const bot=this.relief[b+c0]+(this.relief[b+c1]-this.relief[b+c0])*tx
    return clamp(top+(bot-top)*ty,0,1)
  }
  addTear(anchor,pullDir=[0,1],denier=20,pattern='black'){
    const [u,v]=torsoChart(anchor[0],anchor[1],anchor[2])
    if(this.pen){
      this.history.push({holes:this.holes.slice(),pixels:this.pen.getImageData(0,0,MASK_W,MASK_H)})
      if(this.history.length>8)this.history.shift()
      this.#stampCanvas(u,v,pullDir,denier,pattern)
      this.#updateReliefCanvas()
    }else{
      this.history.push({holes:this.holes.slice(),pixels:this.pixels.slice()})
      if(this.history.length>8)this.history.shift()
      this.#stampFallback(u,v,pullDir,denier,pattern)
      this.#updateReliefFallback()
    }
    this.holes.push({u,v})
    this.texture.needsUpdate=true
  }
  #stampCanvas(u,v,pullDir,denier,pattern){
    const pen=this.stampPen,w=MASK_W,h=MASK_H
    pen.fillStyle='#ffffff'
    pen.fillRect(0,0,w,h)
    const cx=w/2,cy=(1-v)*h
    const seed=u*198+v*353+this.holes.length*42
    const rand=n=>{const x=Math.sin(n*78.23+seed*41.5)*43758.5;return x-Math.floor(x)}
    const dy=pullDir[1]||0,dxPull=pullDir[0]||0
    const pullMag=Math.hypot(dxPull,dy)||1
    const vertPull=dy/pullMag,horizPull=dxPull/pullMag
    const scaleX=w/CHART_CIRC,scaleY=h/CHART_SPAN
    const rx=(2.0+.55*(1-Math.min(1,Math.abs(vertPull))))*(.80+.34*rand(390))*clamp(1.08-denier*.003,.8,1.06)*scaleX
    const ry=(3.1+Math.min(1.6,Math.abs(vertPull)*1.9))*(.84+.30*rand(493))*scaleY

    pen.save()
    pen.translate(cx,cy)
    pen.rotate(clamp(-horizPull*.09,-.10,.10))
    pen.globalCompositeOperation='darken'

    // Bidirectional ladder runs (filament-lab drawLadders, skipped on fishnet)
    if(pattern!=='fishnet'){
      const lanes=clamp(Math.round(rx*.36),10,20)
      const span=rx*(.76+.12*rand(40))
      const lean=(rand(61)-.5)*.19
      const tSide=(rand(43)-.5)*.86
      const lowerLong=vertPull<.23
      for(const sign of [-1,1]){
        const long=(sign>0)===lowerLong
        const offset=sign>0?tSide:-tSide
        const course=clamp(ry*.12,3.0,6.0)
        const track=(x,y)=>{
          const t=Math.min(1,Math.abs(y)/(ry*5))
          return x*(1-.24*t)+rx*(((lean*y)/ry)*.36+.034*Math.sin((y/ry)*2.4)*t)
        }
        for(let lane=0;lane<lanes;lane++){
          const left=span*(((lane+.2*Math.sin(2.43*lane))*2)/lanes-1)
          const right=span*(((lane+1+.2*Math.sin(2.43*(lane+1)))*2)/lanes-1)
          const mid=(left+right)/2,lu=mid/span
          const env=Math.exp(-((lu-offset)**2)/.51)
          const root=ry*.78*Math.sqrt(Math.max(.04,1-(mid/rx)**2))
          const len=ry*(.60+(long?3.8:2.3)*env)*(.73+.23*rand(lane+sign*20)+.26*Math.sin(lane*1.43+offset)**2)
          const skew=(rand(92+lane)-.5)*3
          for(let j=0,d=0;d<len;j++){
            const t=d/len
            const step=course*(.75+.65*rand(150+j+lane*35))
            const y0=sign*(root+d),y1=sign*(root+Math.min(len,d+step))
            const bar=(j%5===1?.96:.18)+.35*rand(309+j+lane)
            const inset=(right-left)*(.085+.11*rand(lane+200)+.26*smooth(.54,1,t))
            const x0=left+inset,x1=right-inset
            const tone=Math.round(26+75*rand(241+lane)+(143+12*Math.sin(lane*1.43))*smooth(.39,1,t))
            pen.fillStyle=`rgb(${tone},255,255)`
            pen.beginPath()
            pen.moveTo(track(x0,y0),y0);pen.lineTo(track(x1,y0),y0+skew)
            pen.lineTo(track(x1,y1),y1+skew);pen.lineTo(track(x0,y1),y1)
            pen.closePath();pen.fill()

            pen.strokeStyle=`rgb(239,255,${Math.round(77+174*t)})`
            pen.lineWidth=.62
            pen.beginPath();pen.moveTo(track(left,y0),y0);pen.lineTo(track(left,y1),y1);pen.stroke()
            d+=step+bar
          }
        }
        // Loose snagged weft threads across ladders
        pen.save()
        pen.globalCompositeOperation='source-over'
        for(let k=0;k<(long?10:6);k++){
          const dist=sign*ry*(1.04+k*.15+.09*rand(604+k))
          const mid=span*(offset+.42*(rand(630+k)-.5))
          const half=span*(.12+.21*rand(652+k))
          const l=track(mid-half,dist),r=track(mid+half,dist)
          pen.strokeStyle='rgba(183,255,84,0.67)'
          pen.lineWidth=.75+.65*rand(672+k)
          pen.beginPath();pen.moveTo(l,dist);pen.quadraticCurveTo((l+r)/2,dist+2.4,r,dist-.9);pen.stroke()
        }
        pen.restore()
      }
    }

    // Central 110-vertex organic jagged opening
    pen.beginPath()
    for(let k=0;k<=110;k++){
      const a=(k/110)*TAU
      const ruffle=1+.072*Math.sin(3*a+seed)+.036*Math.cos(5*a-seed*.2)+.022*Math.cos(9*a+seed*.3)+.014*Math.sin(19*a+seed)
      const x=(Math.cos(a)*ruffle+.12*Math.sin(a)*Math.sin(seed))*rx
      const y=Math.sin(a)*ry*ruffle+x*.065
      if(k===0)pen.moveTo(x,y);else pen.lineTo(x,y)
    }
    pen.closePath()
    pen.fillStyle='#000000'
    pen.fill()

    // 2..5 surviving tensile filament bridges spanning across the hole
    pen.globalCompositeOperation='source-over'
    const end=rand(42)>.5?1:-1
    const bridges=2+Math.floor(rand(52)*4)
    for(let k=0;k<bridges;k++){
      const frac=(k===bridges-1?-end:end)*(.45+.48*rand(k+425))
      const bw=rx*Math.sqrt(1-frac*frac),by=ry*frac
      const slant=(rand(k+73)-.5)*6
      pen.strokeStyle='rgba(177,0,63,0.96)'
      pen.lineWidth=1.15+1.05*rand(k+63)
      pen.beginPath()
      pen.moveTo(-1.02*bw,by)
      pen.bezierCurveTo(-.43*bw,by+slant,.26*bw,by+1.8+slant,bw*1.02,by+slant*.72)
      pen.stroke()
    }
    pen.restore()

    // Link nearby failures along the same vertical wale
    for(const old of this.holes){
      const du=u-old.u-Math.round(u-old.u),dv=v-old.v
      if(Math.abs(du)>.03||Math.abs(dv)>.22||Math.abs(dv)<.025)continue
      const ox=cx-du*w,oy=(1-old.v)*h
      pen.save()
      pen.globalCompositeOperation='darken'
      for(let i=0;i<56;i++){
        const s=((i/55)*2-1)*rx*.8
        const center=1-Math.abs(i/28-1)
        pen.lineWidth=.7+rand(i+53)*1.6
        const tone=Math.round(195-center*120+rand(i+82)*37)
        pen.strokeStyle=`rgb(${tone},255,229)`
        pen.beginPath()
        pen.moveTo(ox+s,oy)
        pen.bezierCurveTo(ox+s*.77,oy+(cy-oy)*.35,cx+s*.7,oy+(cy-oy)*.65,cx+s,cy)
        pen.stroke()
      }
      pen.restore()
    }

    const shiftX=u*w-cx
    this.pen.save()
    this.pen.globalCompositeOperation='darken'
    this.pen.drawImage(this.stampCanvas,shiftX,0)
    if(shiftX!==0)this.pen.drawImage(this.stampCanvas,shiftX-Math.sign(shiftX)*w,0)
    this.pen.restore()
  }
  #stampFallback(u0,v0,pullDir,denier,pattern){
    const W=this.fbW,H=this.fbH,px=this.pixels
    const rx=2.2/CHART_CIRC,ry=3.4/CHART_SPAN
    const runs=pattern!=='fishnet'
    for(let row=0;row<H;row++){
      const v=(row+.5)/H,dy=v-v0
      for(let col=0;col<W;col++){
        const u=(col+.5)/W
        let du=u-u0;du-=Math.round(du)
        const d=Math.hypot(du/rx,dy/ry)
        const idx=(row*W+col)*4
        if(d<1){
          px[idx]=0;px[idx+1]=0;px[idx+2]=0
        }else if(runs&&Math.abs(du)<rx*.85&&Math.abs(dy)<ry*3.2){
          const ladder=Math.abs(Math.sin(du*W*1.6))>.55
          if(ladder){
            px[idx]=Math.min(px[idx],95)
            px[idx+2]=Math.min(px[idx+2],120)
          }
        }
      }
    }
  }
  #blurRelief(field){
    const tmp=new Float32Array(field.length)
    for(const rad of [2,3]){
      const n=2*rad+1
      for(let y=0;y<REL_H;y++){
        const row=y*REL_W
        let sum=0
        for(let j=-rad;j<=rad;j++)sum+=field[row+((j+REL_W)%REL_W)]
        for(let x=0;x<REL_W;x++){
          tmp[row+x]=sum/n
          sum+=field[row+((x+rad+1)%REL_W)]-field[row+((x-rad+REL_W)%REL_W)]
        }
      }
      for(let x=0;x<REL_W;x++){
        let sum=0
        for(let j=-rad;j<=rad;j++)sum+=tmp[clamp(j,0,REL_H-1)*REL_W+x]
        for(let y=0;y<REL_H;y++){
          field[y*REL_W+x]=sum/n
          sum+=tmp[Math.min(REL_H-1,y+rad+1)*REL_W+x]-tmp[Math.max(0,y-rad)*REL_W+x]
        }
      }
    }
  }
  #updateReliefCanvas(){
    this.relCtx.drawImage(this.canvas,0,0,REL_W,REL_H)
    const data=this.relCtx.getImageData(0,0,REL_W,REL_H).data
    for(let i=0;i<this.relief.length;i++){
      const lost=1-data[4*i+1]/255
      this.relief[i]=lost*lost
    }
    this.#blurRelief(this.relief)
  }
  #updateReliefFallback(){
    const W=this.fbW,H=this.fbH
    for(let y=0;y<REL_H;y++){
      const sy=Math.floor((1-(y+.5)/REL_H)*H)
      for(let x=0;x<REL_W;x++){
        const sx=Math.floor(((x+.5)/REL_W)*W)
        const lost=1-this.pixels[(clamp(sy,0,H-1)*W+clamp(sx,0,W-1))*4+1]/255
        this.relief[y*REL_W+x]=lost*lost
      }
    }
    this.#blurRelief(this.relief)
  }
  dispose(){
    this.texture.dispose()
  }
}

const vertexShader=`
${spotVertexPars}
attribute vec3 original;
attribute float edge,tension;
varying vec3 vRest,vLivePos,vWorldPos,vWorldNormal,vViewPos,vYarnAxis;
varying float vBorder,vStretch;
void main(){
  vRest=original;
  vLivePos=position;
  vBorder=edge;
  vStretch=tension;
  vec4 wp=modelMatrix*vec4(position,1.0);
  vWorldPos=wp.xyz;
  vWorldNormal=mat3(modelMatrix)*normal;
  vYarnAxis=mat3(modelMatrix)*vec3(0.0,1.0,0.0);
  vec4 mv=viewMatrix*wp;
  vViewPos=-mv.xyz;
  ${spotVertex}
  gl_Position=projectionMatrix*mv;
}`

// Ported directly from guishiw/filament-lab STOCKING_FRAGMENT (MIT License),
// adapted for torso cylindrical chart UVs & JiggleScope Studio / AofieScene lighting.
const fragmentShader=`
${sceneLightShader}
varying vec3 vRest,vLivePos,vWorldPos,vWorldNormal,vViewPos,vYarnAxis;
varying float vBorder,vStretch;

uniform float heat,ambient;
uniform vec3 lightDir,lightColor,tint;
uniform float uIvory,uDenier,uPatterned,uSilkPhase,uTintMix;
uniform sampler2D uIntegrity,uYarnTile;
uniform vec2 uYarnRepeat;

const float TAU=6.28318530718;

float filteredCos(float phase){
  float fw=fwidth(phase);
  return cos(phase*TAU)*exp(-3.2*fw*fw);
}

float hash21(vec2 p){
  p=fract(p*vec2(0.1031,0.11369));
  p+=dot(p,p.yx+19.19);
  return fract((p.x+p.y)*p.x);
}

float valueNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  float a=hash21(i),b=hash21(i+vec2(1.0,0.0));
  float c=hash21(i+vec2(0.0,1.0)),d=hash21(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}

vec2 torsoChart(vec3 p){
  float u=atan(p.x,p.z+2.5)/TAU+0.5;
  float v=clamp((p.y+24.0)/50.0,0.0,1.0);
  return vec2(u,v);
}

float fiberRetention(float ext){
  return 1.0/(1.0+2.65*clamp(ext,0.0,5.0));
}

float stripReflection(vec3 L,vec3 V,vec3 N,vec3 wale,vec3 course,float wWidth,float wLength){
  vec3 H=normalize(L+V);
  vec2 slope=vec2(dot(H,course)/wWidth,dot(H,wale)/wLength);
  return exp(-dot(slope,slope))*smoothstep(-0.15,0.30,dot(N,L))*smoothstep(0.16,0.70,dot(N,H));
}

// Micro-knit loops, filament stitches, slub grain and vertical wales (filament-lab knitMicro).
vec4 knitMicro(vec2 uv){
  vec2 yarn=uv*vec2(240.0,260.0);
  float knit=filteredCos(yarn.y+0.24*cos(TAU*yarn.x))*0.55
            +filteredCos(2.0*yarn.x+abs(fract(yarn.y)-0.5))*0.45;
  vec2 fw=fwidth(yarn);
  float resolved=1.0-smoothstep(0.19,0.58,max(fw.x,fw.y));
  float course=fract(yarn.y);
  float needle=abs(fract(yarn.x+0.5)-0.5);
  float path=0.09+0.27*sin(3.14159265*course);
  float filament=exp(-pow((needle-path)/0.09,2.0));
  float slub=(valueNoise(vec2(uv.x*47.0,uv.y*460.0))-0.5)*exp(-fwidth(uv.y)*180.0);
  return vec4(knit,resolved*(filament-0.30),slub,filteredCos(uv.x*156.0+0.10*sin(TAU*uv.y*12.0)));
}

void main(){
  if(heat>0.5){
    vec3 cool=mix(vec3(.13,.34,.68),vec3(.13,.88,.73),smoothstep(0.,.12,vStretch));
    vec3 hc=mix(cool,vec3(1.,.22,.11),smoothstep(.12,.45,vStretch));
    gl_FragColor=sRGBTransferEOTF(vec4(hc,1.));
    #include <colorspace_fragment>
    return;
  }

  vec3 N=normalize(vWorldNormal);
  vec3 V=normalize(cameraPosition-vWorldPos);
  float facing=abs(dot(N,V));

  vec2 uv=torsoChart(vRest);
  vec2 du=dFdx(uv),dv=dFdy(uv);
  du.x-=round(du.x);
  dv.x-=round(dv.x);

  // Sample RGB tear/ladder integrity map (R=intact, G=solid hole edge, B=fray).
  vec3 damage=textureGrad(uIntegrity,uv,du,dv).rgb;
  float intact=damage.r;
  if(intact<0.015)discard;

  vec2 texel=vec2(1.0/1024.0,1.0/1024.0);
  float cutL=1.0-smoothstep(0.045,0.48,textureGrad(uIntegrity,uv-vec2(2.4*texel.x,0.0),du,dv).g);
  float cutR=1.0-smoothstep(0.045,0.48,textureGrad(uIntegrity,uv+vec2(2.4*texel.x,0.0),du,dv).g);
  float cutD=1.0-smoothstep(0.045,0.48,textureGrad(uIntegrity,uv-vec2(0.0,2.4*texel.y),du,dv).g);
  float cutU=1.0-smoothstep(0.045,0.48,textureGrad(uIntegrity,uv+vec2(0.0,2.4*texel.y),du,dv).g);
  float lip=max(max(cutL,cutR),max(cutU,cutD))*smoothstep(0.18,0.70,damage.g);

  // Smooth per-vertex pull & cleavage stretch (filament-lab fiberRetention).
  float pull=clamp(vStretch*3.2,0.0,5.0);
  float retained=fiberRetention(pull);

  vec4 detail=knitMicro(uv);
  float knit=detail.x,loops=detail.y,slub=detail.z,wale=detail.w;

  // Delicate finished welt along neckline, armholes and lower hem.
  float hemBand=1.0-smoothstep(0.18,0.52,vBorder);

  // filament-lab grazing density curve tuned for deep velvety black & soft pearl ivory.
  float baseDensity=mix(0.31+0.0074*uDenier,0.245+0.0060*uDenier,uIvory);
  float edgeExp=mix(0.80,0.71,uIvory);
  float density=1.0-pow(1.0-baseDensity,1.0/max(0.20,pow(facing,edgeExp)));
  density+=0.039*knit+0.082*slub+0.114*loops;
  density=mix(density,max(density,0.74),hemBand*0.52);
  density=mix(density,0.94,lip*(0.52+0.13*knit));

  vec3 defaultDye=mix(vec3(0.012,0.012,0.018),vec3(0.94,0.925,0.892),uIvory);
  vec3 dye=mix(defaultDye,tint,uTintMix);

  // World-space yarn wale (W) and course (T) tangent basis.
  vec3 Nl=faceforward(N,-V,N);
  vec3 dpdx=dFdx(vWorldPos),dpdy=dFdy(vWorldPos);
  vec3 tangent=(du.x*dpdy-dv.x*dpdx)*sign(du.x*dv.y-du.y*dv.x);
  tangent-=Nl*dot(tangent,Nl);
  vec3 W=length(tangent)>1e-10?normalize(tangent):normalize(vYarnAxis-Nl*dot(vYarnAxis,Nl)+vec3(0.0001));
  vec3 restAxis=vYarnAxis-Nl*dot(vYarnAxis,Nl);
  if(length(restAxis)>0.1){
    W=normalize(mix(W,normalize(restAxis)*(dot(restAxis,W)<0.0?-1.0:1.0),1.0-smoothstep(0.08,0.65,pull)));
  }
  vec3 T=normalize(cross(W,Nl));

  // Studio key & rim directions converted into world space for stripReflection.
  mat3 vRot=mat3(viewMatrix);
  vec3 keyW=normalize(lightDir*vRot);
  vec3 rimW=normalize(normalize(vec3(0.81,0.34,-0.91))*vRot);
  vec3 softbox=normalize(normalize(vec3(-0.57+0.22*sin(uSilkPhase),0.44,0.96))*vRot);
  vec3 rimBox=normalize(normalize(vec3(0.92,0.24,-0.58))*vRot);

  float soft=stripReflection(softbox,V,Nl,W,T,0.48,0.86);
  float silk=stripReflection(softbox,V,Nl,W,T,0.215,0.72);
  float rim=stripReflection(rimBox,V,Nl,W,T,0.24,0.76);
  float grazing=pow(1.0-facing,2.3);

  float lightGain=0.65+0.35*clamp(dot(lightColor,vec3(0.333)),0.2,1.6);
  float ambGain=0.72+0.28*clamp(ambient,0.2,1.5);
  vec3 col=dye*(0.75*ambGain+0.25*lightGain*max(dot(Nl,keyW),0.0));
  #if NUM_SPOT_LIGHTS > 0
    vec3 dTerm,gTerm;
    sceneTerms(vViewPos,normalize(mat3(viewMatrix)*Nl),normalize(mat3(viewMatrix)*Nl),24.0,vec3(0.2),dTerm,gTerm);
    float spotScale=clamp(dot(dTerm,vec3(0.333)),0.35,1.55);
    col=dye*(0.45+0.55*spotScale);
  #endif

  // filament-lab grazing velvet halo + cool studio rim + directional lit torn lip.
  col+=mix(vec3(0.026,0.025,0.033),vec3(0.074,0.07,0.068),uIvory)*grazing*ambGain;
  col+=mix(vec3(0.026,0.034,0.044),vec3(0.053,0.086,0.106),uIvory)*pow(max(dot(Nl,rimW),0.0),3.6)*ambGain;
  vec3 B=cross(Nl,T);
  float litLip=(cutR-cutL)*dot(T,keyW)+(cutU-cutD)*dot(B,keyW);
  col+=vec3(0.085,0.080,0.078)*lip*clamp(litLip,-0.46,1.0);
  float microCol=mix(0.34,1.0,uIvory);
  col+=microCol*(0.058*loops+knit*0.044+slub*0.062)+min(pull,1.0)*vec3(0.050,0.056,0.055)*wale;
  col+=mix(vec3(0.010,0.010,0.014),vec3(0.023,0.023,0.026),uIvory)*pow(1.0-facing,3.6);
  col+=vec3(0.032,0.049,0.050)*min(pull,1.4);

  // Patterned mode (Fishnet & Botanical Lace) with screen-space 3D cord normal bump.
  if(uPatterned>0.5){
    vec2 pUv=uv*uYarnRepeat;
    vec2 pDu=du*uYarnRepeat,pDv=dv*uYarnRepeat;
    float thread=textureGrad(uYarnTile,pUv,pDu,pDv).r;
    float yarnCover=clamp(thread*(0.86+0.006*uDenier),0.0,1.0);
    yarnCover=max(yarnCover,hemBand*0.86);
    vec3 across=cross(dpdy,Nl);
    vec3 along=cross(Nl,dpdx);
    float area=dot(dpdx,across);
    vec3 slope=(across*dFdx(yarnCover)+along*dFdy(yarnCover))*sign(area)/max(abs(area),1e-10);
    slope*=0.045/max(1.0,length(slope)*0.11);
    vec3 fiberN=normalize(Nl-slope);
    float fill=mix(0.013,0.034,uIvory)+0.008*uDenier/60.0;
    density=mix(fill,0.97,yarnCover);
    density=mix(density,max(density,0.70),lip*0.48);
    vec3 patDefault=mix(vec3(0.020,0.019,0.026),vec3(0.942,0.925,0.902),uIvory);
    vec3 patDye=mix(patDefault,tint,uTintMix);
    col=patDye*(0.65*ambGain+0.34*lightGain*max(dot(fiberN,keyW),0.0));
    col+=mix(0.40,1.0,uIvory)*(0.032*grazing+0.032*loops+0.025*knit);
  }

  // Stretch-revealed vertical ribbing & thinning (filament-lab fiberRetention).
  float rib=filteredCos(uv.x*188.0+0.13*cos(TAU*uv.y*36.0));
  float stretchedKnit=mix(0.53*knit+0.47*rib,rib,0.55*smoothstep(0.65,1.8,pull));
  float thinSheet=1.0-pow(1.0-clamp(density,0.001,0.992),retained);
  float thinPattern=density*mix(retained,sqrt(retained),0.40);
  density=mix(thinSheet,thinPattern,uPatterned);
  density+=0.094*stretchedKnit*(1.0-retained)*sqrt(retained)*(1.0-uPatterned);
  col+=0.090*stretchedKnit*(1.0-retained);

  // Anisotropic double-band silk sheen with micro-fiber glints + frayed edge shimmer.
  float glints=clamp(1.0+0.40*knit+0.85*loops+0.34*slub,0.52,1.55);
  float fray=(1.0-damage.b)*intact;
  float gloss=mix(1.0,0.48,uIvory)*(1.0-0.26*uPatterned)*lightGain;
  col+=gloss*((vec3(0.195,0.188,0.198)*soft+vec3(0.145,0.140,0.148)*silk)*glints
             +vec3(0.065,0.115,0.140)*rim);
  col+=fray*(vec3(0.072,0.069,0.071)+vec3(0.24,0.22,0.21)*(soft+rim+0.40*grazing)*glints);

  if(!gl_FrontFacing)col*=0.72;
  gl_FragColor=vec4(clamp(col,0.0,1.0),clamp(density*intact,0.0,0.98));
}`

export function createStockingMaterial(baseUniforms,damage){
  const tiles=textileLibrary()
  const uniforms={
    ...lightUniforms(),
    heat:baseUniforms.heat,
    ambient:baseUniforms.ambient??{value:1},
    lightDir:baseUniforms.lightDir??{value:new T.Vector3(0,0,1)},
    lightColor:baseUniforms.lightColor??{value:new T.Vector3(1,1,1)},
    tint:baseUniforms.tint,
    uIvory:{value:0},
    uDenier:{value:stockingDefaults.stockingDenier},
    uPatterned:{value:0},
    uSilkPhase:{value:0},
    uTintMix:{value:0},
    uIntegrity:{value:damage.texture},
    uYarnTile:{value:tiles.fishnet},
    uYarnRepeat:{value:new T.Vector2(40,28)}
  }
  const mat=new T.ShaderMaterial({
    name:'Sheer Bodystocking',
    uniforms,
    vertexShader,
    fragmentShader,
    side:T.DoubleSide,
    lights:true,
    transparent:true,
    depthTest:true,
    depthWrite:false,
    polygonOffset:true,
    polygonOffsetFactor:-1,
    polygonOffsetUnits:-1
  })
  mat.sync=(p,time=0)=>{
    const preset=stockingPresets[p.stockingStyle]??stockingPresets.black
    uniforms.uIvory.value=preset.ivory
    uniforms.uDenier.value=p.stockingDenier??stockingDefaults.stockingDenier
    uniforms.uPatterned.value=preset.patterned?1:0
    uniforms.uSilkPhase.value=time*.45
    if(preset.kind){
      uniforms.uYarnTile.value=tiles[preset.kind]
      uniforms.uYarnRepeat.value.set(preset.repeat[0],preset.repeat[1])
    }
    // Use filament-lab's calibrated obsidian/pearl dye when tint matches preset default;
    // blend custom tint smoothly when the user picks another color swatch.
    const cur=(p.tint||'').toLowerCase()
    uniforms.uTintMix.value=cur===preset.color?0:1
  }
  return mat
}
