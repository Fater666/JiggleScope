import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({offline:true,viewport:{width:1366,height:820},hasTouch:true})
 const errors=[]
 page.setDefaultTimeout(30000)
 page.on('pageerror',e=>{errors.push(e.message);console.warn(e.message.slice(0,200))})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,380));console.warn(m.text().slice(0,380))}})
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Network '+req.url())})
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.savedLink=url}}}))
 const el=id=>page.locator('#'+id)
 const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const select=async(id,k)=>{await el(id).selectOption(k);await tick()}
 const pattern=async id=>{
   await select('samVeinStyle',String(id))
   await page.waitForFunction(n=>document.getElementById('view').dataset.veinStyle===String(n),id)
   await tick()
 }
 const slide=async(id,value)=>{
   await el(id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},value)
   await tick()
 }
 const reset=async k=>{await page.locator('[data-reset-for="'+k+'"]').click();await tick()}
 const state=()=>el('view').evaluate(e=>({...e.dataset}))
 const ready=async(size=2048)=>{
   await page.waitForFunction(n=>{const d=document.querySelector('#view')?.dataset;return d?.material==='sam'&&d.mapStatus==='ready'&&Number(d.resolution)===n},size)
   assert.equal((await state()).mapCount,'13')
   await tick()
 }
 // Difference counts only. Discard the temporary comparison frame in memory.
 const sample=async(save=false)=>page.evaluate(save=>new Promise(resolve=>requestAnimationFrame(()=>{
   const gl=document.getElementById('view').getContext('webgl2')
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,a=new Uint8Array(w*h*4)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
   if(save)window.baseline=a
   const b=window.baseline
   if(b.length!==a.length)throw Error('Unexpected adaptive framebuffer resize')
   let delta=0,changed=0,max=0,contrast=0
   for(let i=0;i<a.length;i+=4){
     const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
     if(d)changed++
     if(Math.abs((a[i]-a[i+2])-(b[i]-b[i+2]))>=5)contrast++
     delta+=d;max=Math.max(max,d)
   }
   resolve({delta,changed,max,contrast,error:gl.getError()})
 })),save)
 await page.goto(pathToFileURL(process.argv[2]||'JiggleScope-Textures.html').href+'?classic')
 await ready()
 await el('play').click()
 await el('skinTune').locator('summary').click()
 await tick()
 assert.equal(await el('finish').inputValue(),'samSkin')
 assert.equal(await el('samGloss').inputValue(),'0.5494199')
 assert.equal(await el('samVeinStyle').inputValue(),'8')
 assert.equal(await el('samVeinStyle').locator('option').count(),12)
 assert.equal(await el('samVeins').inputValue(),'30')
 assert.equal(await el('samVeins').getAttribute('max'),'100')
 assert.equal(await el('val-samVeins').innerText(),'30%')
 // Pin the framebuffer resolution for exact paused-frame comparisons.
 await select('quality','fine');await ready(4096)
 const before=await state(),time=await el('timer').innerText()
 assert.equal(before.figure,'sam')
 assert.equal(before.solver,'physx')
 assert.equal(await el('samDecal').isChecked(),true)
 assert.equal(await el('samNormals').isChecked(),true)
 assert.equal(await el('samMask').isChecked(),false)
 // Let the initial camera and presentation settle after switching quality.
 await page.evaluate(async()=>{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)})
 await sample(true)
 for(const id of ['samVeins','samDecal','samNormals','samMask','samGloss','hsIntensity']){
   if(['samVeins','samGloss','hsIntensity'].includes(id))await slide(id,0)
   else {await el(id).click();await tick()}
   const diff=await sample()
   console.log(id,diff)
   assert.equal(diff.error,0)
   assert.ok(diff.changed>10,id+' did not change rendered pixels')
   // The lighter default still has visible contrast and a maximum alpha of 7.5%.
   if(id==='samVeins')assert.ok(diff.changed>1000&&diff.contrast>0&&diff.max<=8,'Check SCAMP contrast and opacity')
   await reset(id)
   const restored=await sample()
   assert.equal(restored.changed,0,id+' did not restore the same frame')
 }
 // Every design should differ from the default, and switching back should
 // restore exactly the same frame without reloading the other twelve maps.
 for(let id=1;id<=12;id++){
   await pattern(id)
   const diff=await sample()
   assert.equal(diff.error,0)
   if(id===8)assert.equal(diff.changed,0)
   else assert.ok(diff.changed>100,'Pattern '+id+' did not replace the default')
 }
 await reset('samVeinStyle')
 assert.equal((await sample()).changed,0)
 console.log('PASS 12 SCAMP patterns and exact reset')
 // The independent vein layer should remain adjustable without Sam's freckles.
 await el('samDecal').click()
 await slide('samVeins',0)
 await sample(true)
 let last=0,half
 for(const level of [25,30,60,80,100]){
   await slide('samVeins',level)
   const diff=await sample()
   console.log('Veins without torso decal',level,diff)
   assert.equal(diff.error,0)
   assert.ok(diff.delta>last)
   if(level===30)half=diff.delta
   if(level===60)assert.ok(Math.abs(half/diff.delta-.5)<.05,'Default opacity should halve the 60% effect')
   last=diff.delta
 }
 assert.equal(await el('val-samVeins').innerText(),'100%')
 await slide('samVeins',0)
 assert.equal((await sample()).changed,0)
 await reset('samDecal')
 await reset('samVeins')
 await page.evaluate(()=>delete window.baseline)
 for(const k of ['solver','figure','d6','impact','axial','backForce','binding','samShape','samFat'])assert.equal((await state())[k],before[k])
 assert.equal(await el('timer').innerText(),time)
 console.log('PASS pixel changes, exact restoration and no change in paused physics')
 await select('quality','eco');await ready(1024)
 await reset('quality');await ready()
 console.log('PASS 4K, 1K and 2K uploads')
 await el('heat').click();await tick();assert.equal((await state()).material,'matte')
 await el('heat').click();await ready()
 await el('toggleNodes').click();await ready()
 await el('toggleNodes').click()
 await select('figure','aofie');await ready()
 await select('figure','sam');await ready()
 await select('finish','hs');assert.equal((await state()).material,'hs')
 assert.ok(await el('samVeins').isHidden())
 assert.ok(await el('samVeinStyle').isHidden())
 await select('finish','ice');assert.equal((await state()).material,'matte')
 await reset('finish');await ready()
 await select('quality','eco');await ready(1024)
 await el('compareSolvers').click()
 const b=page.frameLocator('#compareView')
 await b.locator('#view[data-material="sam"]').waitFor()
 await b.locator('#view[data-material="sam"][data-resolution="1024"]').waitFor()
 await el('samMask').click()
 assert.ok(await b.locator('#samMask').isChecked())
 await slide('samVeins',25)
 assert.equal(await b.locator('#samVeins').inputValue(),'25')
 await el('closeB').click();await ready(1024)
 await reset('quality');await ready()
 await select('engine','lab');await ready()
 await el('compareFigures').click()
 await b.locator('#view[data-material="sam"]').waitFor()
 await el('samDecal').click()
 assert.ok(!await b.locator('#samDecal').isChecked())
 await slide('samVeins',37)
 assert.equal(await b.locator('#samVeins').inputValue(),'37')
 await pattern(9)
 assert.equal(await b.locator('#samVeinStyle').inputValue(),'9')
 await b.locator('#view[data-vein-style="9"]').waitFor()
 await el('closeB').click()
 await el('presets').click()
 await el('copyLink').click()
 const link=await page.evaluate(()=>window.savedLink)
 assert.ok(link.includes('samVeinStyle=9'))
 assert.ok(link.includes('finish=samSkin')&&link.includes('samDecal=false')&&link.includes('samMask=true')&&link.includes('samVeins=37'))
 const classicLink=new URL(link)
 classicLink.search='?classic'
 await page.goto(classicLink.href);await ready()
 assert.ok(!await el('samDecal').isChecked())
 assert.ok(await el('samMask').isChecked())
 assert.equal(await el('samVeins').inputValue(),'37')
 assert.equal(await el('samVeinStyle').inputValue(),'9')
 console.log('PASS heat and nodes, both engines, figure change, A/B and link roundtrip')
 for(const [width,height] of [[390,844],[844,390],[360,800]]){
   await page.setViewportSize({width,height});await tick()
   if(await el('finish').isHidden())await page.locator('#dock [data-panel=settings]').tap()
   if(!await el('skinTune').evaluate(e=>e.open))await el('skinTune').locator('summary').click()
   await el('skinStudy').scrollIntoViewIfNeeded()
   const over=await page.locator('#skinStudy,#skinStudy .row,#skinStudy .setting,#skinTune summary,#skinTune .mapCheck').evaluateAll(items=>items.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.scrollWidth,e.clientWidth]))
   assert.deepEqual(over,[])
 }
 assert.deepEqual(errors,[])
 console.log('PASS phone layouts, no requests or WebGL errors')
}finally{await browser.close()}
