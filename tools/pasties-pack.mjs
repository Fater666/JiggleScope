import assert from 'node:assert/strict'
import {inflateRawSync} from 'node:zlib'
import {korisakiStyles} from '../src/pastieStyles.js'

// Check both a newly imported local pack and a standalone recovery before use.
export function checkPasties(text){
  assert.ok(!text.includes('<'),'Unexpected markup in Pasties pack')
  const {author,license,package:source,parts,presets,maps,reference}=JSON.parse(text)
  assert.deepEqual([author,license,source],['Korisaki','CC BY','Korisaki.Pasties.2.var'])
  assert.deepEqual(parts.map(part=>part.uid),['Korisaki:PastiesBasic','Korisaki:PastieThickEdge'])
  assert.deepEqual(presets.map(p=>p.key).sort(),Object.keys(korisakiStyles).sort())
  const bytes=str=>inflateRawSync(Buffer.from(str,'base64')).length
  assert.equal(bytes(reference.xyz),bytes(reference.ids)*6)
  for(const part of parts){
    const n=bytes(part.raw)/12
    assert.ok(n>0&&n<65536)
    assert.equal(bytes(part.body),6*n)
    assert.equal(bytes(part.projection),12*n)
    assert.equal(bytes(part.uv),8*n)
    assert.equal(bytes(part.index),2*part.groups[0])
  }
  for(const {part,slots} of presets){
    assert.equal(parts[part].groups.length,1)
    assert.equal(slots.length,1)
    const slot=slots[0]
    for(const type of ['MainTex','SpecTex','GlossTex','BumpMap',...(slot.AlphaTex?['AlphaTex']:[])]){
      assert.ok(Object.hasOwn(maps,slot[type]),'Missing '+type)
      assert.deepEqual(slot[type+'ST'],[1,1,0,0])
    }
  }
  for(const [name,data] of Object.entries(maps)){
    const image=Buffer.from(data,'base64')
    if(name.endsWith('.png'))assert.equal(image.readUInt32BE(),0x89504e47)
    else assert.equal(image.readUInt16BE(),0xffd8)
  }
}
