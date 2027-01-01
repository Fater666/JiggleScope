import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion,Vector3} from 'three'
import {supineStudy,isTorsoMode} from '../src/settings.js'
import {configurationLink,readConfiguration} from '../src/share.js'
import {positionRig} from '../src/hips.js'
import {TorsoFrame} from '../src/motion.js'
import {TorsoPlayer,sampleTorso,torsoClips} from '../src/torsoClips.js'

const near=(v,t,eps=1e-7)=>assert.ok(Math.abs(v-t)<eps,v+' expected '+t)
const zeros=()=>new Float64Array(6)

test('supine stroke remains face up and transfers acceleration only along the spine',()=>{
  const p=supineStudy,root=new Object3D(),turn=new Quaternion()
  const dt=1/120,pose=zeros(),frame=new TorsoFrame(),span=[]
  assert.equal(p.mode,'supine')
  assert.ok(isTorsoMode(p.mode))
  for(let n=-2;n<240;n++){
    sampleTorso(p.mode,n*dt,pose)
    positionRig(root,null,pose,turn,p)
    const sample=frame.sample(root.matrix,dt,p)
    if(n<0)continue
    span.push(root.position.z)
    near(root.position.x,0);near(root.position.y,0)
    near(new Vector3(0,0,1).applyQuaternion(root.quaternion).y,1)
    near(sample.gravity[2],-981)
    near(sample.translation[2],0);near(sample.translation[0],0)
    // Acceleration from the three consecutive position samples is centred
    // at n - 1. It stays continuous through both period boundaries.
    const a=7.5*4*Math.sin(Math.PI*dt)**2/dt**2
    near(sample.translation[1],a*Math.sin(2*Math.PI*(n-1)*dt))
    near(Math.max(...sample.accel.map(Math.abs)),0)
  }
  near(Math.max(...span)-Math.min(...span),15)
})

test('speed changes cadence, amplitude scales only translation, zero holds the pose',()=>{
  for(const [hz,speed,amplitude] of [[90,.5,0],[120,2,50],[240,1.25,160],[120,4,500]]){
    const p={...supineStudy,hz,speed,amplitude}
    const player=new TorsoPlayer(),pose=zeros(),manual=zeros()
    player.start(p,manual,pose,false)
    for(let n=1;n<=hz*2;n++){
      player.advance(p,manual,1/hz,pose)
      near(pose[2],-7.5*amplitude/100*Math.sin(2*Math.PI*n*speed/hz))
      near(pose[3],-Math.PI/2)
    }
  }
})

test('switching between prone and supine blends orientation and keeps the offline preset intact',()=>{
  const p={...supineStudy,fit:0,peeled:0}
  const manual=zeros(),pose=sampleTorso('sample',.25,zeros())
  const player=new TorsoPlayer(),root=new Object3D(),turn=new Quaternion()
  player.start(p,manual,pose,true)
  positionRig(root,null,pose,turn,p)
  for(let n=0;n<150;n++){
    const prev=root.quaternion.clone()
    player.advance(p,manual,1/120,pose)
    positionRig(root,null,pose,turn,p)
    assert.ok(prev.angleTo(root.quaternion)<.055)
  }
  near(pose[3],-Math.PI/2)
  near(torsoClips.supine.duration,1)
  assert.deepEqual(readConfiguration(new URL(configurationLink(p,'file:///lab.html')).hash),p)
  assert.equal(readConfiguration('#jl=1&mode=supine').cloth,false)
  assert.equal(readConfiguration('#jl=1&region=both&mode=supine'),null)
})
