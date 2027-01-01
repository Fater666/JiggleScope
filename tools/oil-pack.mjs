import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

// The Oily preset in version 8 actually selects Combo_Normal. The similarly
// named Oily_Normal and Oilier_Normal maps in the archive are unused here.
export function checkOil(text){
  assert.ok(!text.includes('<'),'Unexpected markup in Geoshell pack')
  const {package:source,author,license,preset,normal,params,uv}=JSON.parse(text)
  assert.deepEqual([source,author,license,preset],[
    'SupaRioAmateur.Geoshell_For_Wet_Texture.8.var','SupaRioAmateur','CC BY-NC-SA','Oily'
  ])
  assert.deepEqual([params.Gloss,params['Alpha Adjust'],params['Specular Intensity'],
    params['Specular Fresnel'],params['Specular Bumpiness'],params['Diffuse Bumpiness'],
    params['Diffuse Texture Offset'],params['Specular Texture Offset'],params['Gloss Texture Offset']],
    [8,-.969,10,1,.3,2,-1,1,1])
  assert.equal(params.customTexture_BumpMap,normal.name)
  assert.ok(normal.name.endsWith('G2F Geoshell RainGen_Combo_Normal.png'))
  assert.ok(['image/png','image/webp'].includes(normal.mime),'Unexpected Geoshell mime')
  assert.ok([2048,8192].includes(normal.size),'Unexpected Geoshell size')
  assert.equal(normal.linear,true)
  const digest=data=>createHash('sha256').update(data,'base64').digest('hex')
  if(normal.size===8192)assert.equal(digest(normal.data),
    '807742bcb77f500dd66ff603e6b50ad2d5a45a380a86b76dacd40f4b4f51aadb','Unexpected Geoshell normal map')
  else assert.ok(Buffer.from(normal.data,'base64').length>100000,'Unexpected compressed Geoshell normal map')
  // Pin the corner order as well as the size. A reordered chart would silently
  // scramble the tangent frame even with the correct number of UVs.
  assert.equal(digest(uv),
    'fcc12a051437064fa9963cfb57d630b3b9685555c8fbe7ecb871dfe34547ceb1','Unexpected Geoshell UV chart')
}
