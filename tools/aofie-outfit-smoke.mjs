// Run against a local standalone build containing the AofieScene outfit.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const url=pathToFileURL(process.argv[2]||'JiggleScope-Textures.html').href+'?classic'
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({viewport:{width:1366,height:840},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(()=>{
    window.draws=new Set()
    window.fabric={}
    const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements
    gl.drawElements=function(mode,count,...rest){
      if(mode===this.TRIANGLES)window.draws.add(count)
      if(window.capture?.includes(count)&&!window.fabric[count]){
        const program=this.getParameter(this.CURRENT_PROGRAM)
        const value=name=>{
          const loc=this.getUniformLocation(program,name)
          const v=loc&&this.getUniform(program,loc)
          return ArrayBuffer.isView(v)?Array.from(v):v
        }
        if(value('specBump')!==null)window.fabric[count]={
          specBump:value('specBump'),bumpST:value('bumpST'),specST:value('specST'),
          fresnel:value('fresnel'),glossPower:value('glossPower'),iblFilter:value('iblFilter'),
          specTex:value('specTex'),bumpTex:value('bumpTex'),glossTex:value('glossTex'),
          spot:value('spotLights[5].position'),shadow:value('spotShadowMap[4]'),
          studio:value('directionalLights[0].color')
        }
      }
      return draw.call(this,mode,count,...rest)
    }
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testLink=text}}})
  })
  const el=id=>page.locator('#'+id)
  const preset=async name=>{
    await el('presets').click()
    await page.getByText('Aofie V2 · '+name,{exact:true}).click()
  }
  const check=async (model,parts)=>{
    await page.waitForFunction(model=>document.getElementById('view').dataset.model===model,model)
    const drawn=await page.evaluate(async()=>{
      window.draws.clear()
      for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
      return [...window.draws]
    })
    for(const [part,counts] of Object.entries(groups)){
      assert.equal(counts.every(n=>drawn.includes(n)),parts.includes(part),model+' '+part)
    }
  }
  await page.goto(url)
  const groups=await el('outfit-pack').evaluate(node=>{
    const {top}=JSON.parse(node.textContent)
    return {top:top.groups}
  })
  await check('sam-torso',[])
  assert.equal(await el('lightRig').inputValue(),'studio')
  await el('wardrobe').click()
  await el('garment').selectOption('aofie')
  await check('sam-torso',['top'])
  const change=async (id,v)=>el(id).evaluate((e,v)=>{
    e.value=v
    e.dispatchEvent(new Event('input',{bubbles:true}))
  },v)
  await page.locator('#view[data-material="sam"]').waitFor()
  await change('lightRig','aofie')
  await check('sam-torso',['top'])
  assert.equal(await el('shadows').inputValue(),'soft')
  await change('lightRig','studio')
  await check('sam-torso',['top'])
  await preset('Loose Crop Top')
  await page.evaluate(groups=>window.capture=groups.top,groups)
  await check('aofie-torso',['top'])
  const native=await page.evaluate(n=>window.fabric[n],groups.top[0])
  assert.ok(native,'No active VaM cloth shader on this draw group')
  assert.ok(native.spot?.every(Number.isFinite)&&Number.isInteger(native.shadow))
  assert.equal(native.studio,null)
  assert.equal(native.glossPower,2)
  assert.deepEqual(native.specST,[1,1,0,0])
  assert.notEqual(native.specTex,native.bumpTex)
  assert.equal(native.specBump,Math.fround(.2234674))
  assert.equal(native.iblFilter,Math.fround(.7))
  assert.equal(native.fresnel,Math.fround(.7014921))
  assert.ok(Number.isInteger(native.glossTex))
  assert.equal(await el('tint').inputValue(),'#ffffff')
  await el('presets').click()
  await el('copyLink').click()
  const link=await page.evaluate(()=>window.testLink)
  assert.ok(link.includes('garment=aofie')&&link.includes('lightRig=aofie'))
  await el('close').click()
  await change('finish','hs')
  await check('aofie-torso',['top'])
  await change('finish','ice')
  await change('azimuth',-70)
  await change('shadows','off')
  await check('aofie-torso',['top'])
  await change('lightRig','studio')
  await page.evaluate(()=>window.fabric={})
  await check('aofie-torso',['top'])
  const restored=await page.evaluate(n=>window.fabric[n],groups.top[0])
  assert.equal(restored.spot,null)
  assert.equal(restored.shadow,null)
  assert.ok(restored.studio?.length===3)
  await el('wardrobe').click()
  await el('clothSolver').selectOption('classic')
  await check('aofie-torso',['top'])
  await el('garment').selectOption('sport')
  await check('aofie-torso',[])
  assert.deepEqual(errors,[])
  console.log('PASS AofieScene top mesh, garment changes, lighting rig and offline link')
}finally{
  await browser.close()
}
