import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {createAofieAsset} from '../src/aofieAsset.js'
import {aofieMaps} from '../src/aofieData.js'

const hash=data=>createHash('sha256').update(data).digest('hex')

test('Aofie reconstructs the original fitted mesh, UV maps and mask without quantization loss',()=>{
  const a=createAofieAsset()
  const {vertices:n,drawCount:m,triangles}=a.info
  assert.equal(a.info.creator,'Lox')
  assert.equal(a.info.license,'CC BY-NC-SA')
  assert.equal(a.info.units,'cm')
  assert.equal(a.geometry.attributes.position.count,m)
  assert.equal(a.indices.length,3*triangles)
  const welded=new Int16Array(6*n+a.indices.length)
  for(let i=0;i<n;i++){
    for(let k=0;k<3;k++)welded[6*i+k]=Math.round(500*a.rest[i*3+k])
    welded[6*i+3]=Math.round(30000*a.attach[i])
    welded[6*i+4]=Math.round(1000*a.clothEdge[i])
    welded[6*i+5]=Math.round(30000*a.ao[i])
    if(a.attach[i]>.5)assert.ok(a.clothEdge[i]>.12)
  }
  welded.set(a.indices,n*6)
  const chart=new Uint16Array(4*m+a.faces.length)
  for(let i=0;i<m;i++){
    chart[4*i]=a.from[i]
    chart[4*i+1]=Math.round(65535*a.uv[2*i])
    chart[4*i+2]=Math.round(65535*a.uv[2*i+1])
    chart[4*i+3]=a.region[i]
  }
  chart.set(a.faces,m*4)
  // Expected digests were computed over the source literals in ElasticTorso.
  assert.equal(hash(welded),'bbaf116e5d365fbe4bc527828f37f79b51c3c96354a1dc6d28a70c6b2e060dbd')
  assert.equal(hash(chart),'8a85c6e746763a3d0278d78b81cf72c15dc86c9859897c7120e3454b476131bb')
  assert.equal(hash(Uint8Array.from(a.shoulder,v=>Math.round(255*v))),'845eb381273c08b89b5ab856fc5949564ff8938cb029bcffcf41701b5a388951')
  if(a.info.originalMaps){
    const h=createHash('sha256')
    for(const key of Object.keys(aofieMaps).sort())h.update(Buffer.from(aofieMaps[key],'base64'))
    assert.equal(h.digest('hex'),'520ce31fb55fd05c9c8d0102c533151a356492789316618525c00f34cd687640')
  }else assert.deepEqual(aofieMaps,{})
  a.dispose()
})

test('Aofie keeps garment coverage and copies welded normals and strain across UV seams',async()=>{
  const a=createAofieAsset()
  assert.equal(await a.ready,false) // Node has no browser image decoder.
  for(const pair of [a.tips,a.probes]){
    assert.equal(pair.length,2)
    assert.ok(a.rest[3*pair[0]]<0&&a.rest[3*pair[1]]>0)
    for(const index of pair)assert.ok(a.clothEdge[index]>1)
  }
  const {position,normal,strain,clothEdge}=a.geometry.attributes
  const seam=a.from.findIndex((k,i)=>i>0&&k===a.from[i-1])
  assert.ok(seam>0)
  const k=a.from[seam]
  a.positions[3*k+2]+=.1
  a.sync()
  const input=new Float32Array(a.info.vertices)
  input[k]=.25
  a.updateSurface({cloth:false,tint:'#ab8aee'},{heat:true},input)
  for(const i of [seam-1,seam]){
    assert.equal(position.getZ(i),a.positions[3*k+2])
    assert.equal(normal.getY(i),a.normals[3*k+1])
    assert.equal(strain.getX(i),.25)
    assert.equal(clothEdge.getX(i),a.clothEdge[k])
  }
  const shader={...T.ShaderLib.standard,uniforms:{}}
  a.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.jerseyTint.value.getHexString(),'ab8aee')
  assert.equal(shader.uniforms.heatMode.value,1)
  assert.equal(a.material.side,T.DoubleSide)
  assert.equal(a.material.transparent,false)
  assert.equal(a.material.opacity,1)
  assert.match(shader.fragmentShader,/mix\(exposed,fabric,jersey\)/)
  a.dispose()
})
