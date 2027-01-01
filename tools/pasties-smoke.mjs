// node tools/pasties-smoke.mjs [standalone Sam HTML with the Korisaki pack]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {Color} from 'three'

const url=pathToFileURL(process.argv[2]||'JiggleScope-Textures.html').href+'?classic'
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:840}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/WebGL: INVALID_|GL_INVALID_|GL_OUT_OF_MEMORY/.test(m.text()))errors.push(m.text().slice(0,360))
  })
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testLink=text}}})
    const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements
    gl.drawElements=function(mode,count,...rest){
      const sample=window.sampleFrame
      if(!sample||mode!==this.TRIANGLES||this.canvas.id!=='view')return draw.call(this,mode,count,...rest)
      sample.draws.push(count)
      if(!sample.probe.includes(count))return draw.call(this,mode,count,...rest)
      const program=this.getParameter(this.CURRENT_PROGRAM)
      const dye=this.getUniformLocation(program,'dye')
      if(!dye)return draw.call(this,mode,count,...rest)
      sample.dye=Array.from(this.getUniform(program,dye))
      sample.mask=!!this.getUniformLocation(program,'alphaTex')
      // Verify that the mesh passes the depth/alpha tests without reading any pixels.
      const query=this.createQuery()
      sample.queries.push(query)
      this.beginQuery(this.ANY_SAMPLES_PASSED,query)
      draw.call(this,mode,count,...rest)
      this.endQuery(this.ANY_SAMPLES_PASSED)
    }
  })
  const el=id=>page.locator('#'+id)
  const ready=figure=>page.locator('#view[data-model="'+figure+'-torso"][data-material="sam"]').waitFor()
  const change=(id,value)=>el(id).evaluate((input,value)=>{
    input.value=value
    input.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  await page.goto(url)
  await ready('sam')
  assert.equal(await el('mode').inputValue(),'frontPress')
  assert.equal(await el('garment').inputValue(),'')
  assert.equal(await el('pasties').inputValue(),'')
  await el('wardrobe').click()
  const {presets,top}=await page.evaluate(()=>{
    const pack=document.getElementById('pasties-pack')
    if(!pack)throw Error('Missing Korisaki pack in standalone build')
    const {parts,presets}=JSON.parse(pack.textContent)
    const outfit=document.getElementById('outfit-pack')
    return {
      presets:Object.fromEntries(presets.map(({key,part,slots})=>[key,{
        groups:parts[part].groups,color:slots[0].color,mask:!!slots[0].AlphaTex
      }])),
      top:outfit?JSON.parse(outfit.textContent).top.groups:[]
    }
  })
  const keys=await el('pasties').evaluate(select=>Array.from(select.options,o=>o.value).filter(k=>k.startsWith('k')))
  assert.ok(keys.length>1,'No Korisaki options')
  assert.deepEqual([...keys].sort(),Object.keys(presets).sort())
  const counts=[...new Set(Object.values(presets).flatMap(p=>p.groups))]
  assert.ok(counts.length&&counts.every(n=>n>0&&n%3===0))
  const check=async(key,garment='')=>{
    assert.equal(await el('pasties').inputValue(),key)
    assert.equal(await el('garment').inputValue(),garment)
    const groups=presets[key]?.groups||[]
    const {draws,visible,dye,mask,error}=await page.evaluate(async probe=>{
      const gl=document.getElementById('view').getContext('webgl2')
      const tick=()=>new Promise(requestAnimationFrame)
      await tick()
      await tick()
      const sample=window.sampleFrame={probe,draws:[],queries:[]}
      await tick()
      delete window.sampleFrame
      const {draws,queries,dye,mask}=sample
      const deadline=performance.now()+5000
      while(queries.some(q=>!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))){
        if(gl.isContextLost()||performance.now()>deadline)throw Error('WebGL visibility query failed')
        await tick()
      }
      const visible=queries.some(q=>gl.getQueryParameter(q,gl.QUERY_RESULT))
      for(const q of queries)gl.deleteQuery(q)
      return {draws,visible,dye,mask,error:gl.getError()}
    },groups)
    assert.equal(error,0,'WebGL error for '+key)
    assert.ok(draws.length,'No scene rendered')
    for(const count of [...counts,...top]){
      const expected=groups.includes(count)||(garment==='aofie'&&top.includes(count))
      assert.equal(draws.includes(count),expected,(key||'off')+' / '+garment+' group '+count)
    }
    if(key){
      const tint=await el('patchTint').inputValue()
      assert.deepEqual(dye,new Color(tint).toArray().map(Math.fround),'Shader color for '+key)
      assert.equal(mask,presets[key].mask,'Shader alpha mask for '+key)
      if(!garment)assert.ok(visible,'No visible samples for '+key)
    }
    assert.deepEqual(errors,[])
  }
  await check('')
  for(const key of keys){
    await el('pasties').selectOption(key)
    assert.equal(await el('patchTint').inputValue(),presets[key].color,key)
    await check(key)
  }
  const key=keys.at(-1),patchTint='#16c2a9',patchSize='6.7'
  const custom={pasties:key,patchTint,patchSize}
  const checkCustom=async()=>{
    for(const [id,value] of Object.entries(custom))assert.equal(await el(id).inputValue(),value,id)
  }
  await el('patchTint').waitFor()
  await el('patchSize').waitFor()
  await change('patchTint',patchTint)
  await change('patchSize',patchSize)
  await check(key)
  const outer=top.length?'aofie':'sport'
  await el('garment').selectOption(outer)
  await check(key,outer)
  await el('garment').selectOption('')
  await check(key)
  await checkCustom()
  await el('presets').click()
  await el('copyLink').click()
  const link=await page.evaluate(()=>window.testLink)
  const params=new URLSearchParams(new URL(link).hash.slice(1))
  for(const [id,value] of Object.entries(custom))assert.equal(params.get(id),value,id)
  await page.goto('about:blank')
  const classicLink=new URL(link)
  classicLink.search='?classic'
  await page.goto(classicLink.href)
  await ready('sam')
  await checkCustom()
  await check(key)
  await el('figure').selectOption('luna')
  await ready('luna')
  await checkCustom()
  await check(key)
  await el('wardrobe').click()
  await el('pasties').selectOption('')
  await check('')
  assert.deepEqual(errors,[])
  console.log('PASS',keys.length,'Korisaki presets, tint, size, clothing layers, offline link, Luna and removal')
}finally{await browser.close()}
