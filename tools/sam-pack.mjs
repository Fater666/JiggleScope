import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {checkPasties} from './pasties-pack.mjs'
import {checkOil} from './oil-pack.mjs'
const start='<script id="surface-pack" type="application/json">'
const end='</script>'
export function samPack(html){
  const i=html.indexOf(start)
  if(i<0)return {html}
  const j=html.indexOf(end,i)
  assert.ok(j>i&&i===html.lastIndexOf(start))
  const data=html.slice(i+start.length,j)
  const parsed=JSON.parse(data)
  const {images,compressed,profile,veinStyles,defaultVeinStyle,edition}=parsed
  const ccPublic=edition==='cc-public'
  assert.equal(defaultVeinStyle,8)
  assert.deepEqual(Object.keys(veinStyles).map(Number),[1,2,3,4,5,6,7,9,10,11,12])
  if(ccPublic){
    assert.deepEqual(Object.keys(images).sort(),['decal','limbsD','limbsS','torsoD','veins'])
    assert.deepEqual(Object.keys(compressed),[])
  }else{
    assert.equal(createHash('sha256').update(data).digest('hex'),'c4baeedee82f9c35fef524e4563d76bd70aa086e4cca07f2e07e76b5329111c7')
    assert.deepEqual(Object.keys(images).sort(),['decal','limbsCompare','limbsD','limbsS','mask','torsoCompare','torsoD','veins'])
    assert.deepEqual(Object.keys(compressed).sort(),['limbsG','limbsN','torsoG','torsoN','torsoS'])
    for(const {levels} of Object.values(compressed))assert.equal(levels.length,13)
  }
  assert.equal(profile.glossControl,.5494199)
  html=html.slice(0,i)+html.slice(j+end.length)
  function optionalPack(id,check){
    const tag='<script id="'+id+'" type="application/json">'
    const p=html.indexOf(tag)
    if(p<0)return
    const q=html.indexOf(end,p)
    assert.ok(q>p&&p===html.lastIndexOf(tag),'Invalid '+id)
    const text=html.slice(p+tag.length,q)
    check?.(text)
    html=html.slice(0,p)+html.slice(q+end.length)
    return text
  }
  const oil=optionalPack('oil-pack',checkOil)
  const pasties=optionalPack('pasties-pack',checkPasties)
  const outfit=optionalPack('outfit-pack')
  if(outfit===undefined)return {html,data,ccPublic,pasties,oil}
  const {scene,top,bottom}=JSON.parse(outfit)
  assert.equal(scene,'Lox.Aofie_V2.2.var')
  assert.equal(top.uid,'xxxa:LooseCropTop')
  assert.equal(bottom.uid,'maru01:panty014')
  assert.equal(top.slots[0].color,'#ffffff')
  assert.ok(bottom.slots.every(s=>s.color==='#a1bf7a'))
  for(const part of [top,bottom])for(const map of Object.values(part.maps)){
    const bytes=Buffer.from(map,'base64')
    assert.equal(bytes.readUInt16BE(),0xffd8)
    assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9)
  }
  return {html,data,outfit,pasties,oil}
}
