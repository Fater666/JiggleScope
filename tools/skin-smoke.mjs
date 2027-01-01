import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({offline:true,viewport:{width:1366,height:820},hasTouch:true})
 const errors=[]
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>{errors.push(e.message);console.warn(e.message.slice(0,240))})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,600));console.warn(m.text().slice(0,600))}})
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Network '+req.url())})
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.savedLink=url}}}))
 const el=id=>page.locator('#'+id)
 const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const select=async k=>{await el('finish').selectOption(k);await tick()}
 const set=async(k,n)=>{await el(k).evaluate((x,value)=>{x.value=value;x.dispatchEvent(new Event('input',{bubbles:true}))},n);await tick()}
 const reset=async k=>{await page.locator('[data-reset-for="'+k+'"]').click();await tick()}
 const state=()=>el('view').evaluate(e=>({...e.dataset}))
 // Take small in-memory pixel statistics while the renderer still owns
 // the completed frame. Do not save canvas captures.
 const sample=async()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
   const view=document.querySelector('#view')
   const gl=view.getContext('webgl2')
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
   const pixels=new Uint8Array(w*h*4)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   const mean=[0,0,0]
   let n=0
   for(let y=Math.floor(h*.3);y<h*.65;y+=2)for(let x=Math.floor(w*.4);x<w*.6;x+=2){
     const i=(y*w+x)*4
     if(pixels[i+3]<252)continue
     for(let j=0;j<3;j++)mean[j]+=pixels[i+j]
     n++
   }
   resolve({n,mean:mean.map(x=>Math.round(x/Math.max(1,n))),error:gl.getError()})
 })))
 await page.goto(pathToFileURL(process.argv[2]||'JiggleScope.html').href+'?classic')
 await el('skinStudy').waitFor()
 await el('play').click()
 const timer=await el('timer').innerText()
 const before=await state(),matte=await sample()
 assert.equal(await el('finish').inputValue(),'ice')
 await select('hs')
 const after=await state(),skin=await sample()
 console.log('Paused matte and HS',matte,skin,after.sssLevels)
 assert.equal(after.material,'hs')
 assert.ok(+after.sssLevels>=1)
 assert.equal(skin.error,0)
 assert.ok(matte.n>200&&skin.n>200&&matte.mean[2]>matte.mean[0]&&skin.mean[0]>skin.mean[2]+20)
 for(const key of ['solver','d6','axial','impact','backForce','figure','size','binding'])assert.equal(before[key],after[key])
 assert.equal(await el('timer').innerText(),timer)
 const tune=page.locator('#skinTune summary')
 await tune.click()
 assert.equal(await el('hsIntensity').inputValue(),'0.25')
 assert.equal(await el('hsRadius').inputValue(),'2.5')
 await set('hsIntensity',0)
 const direct=await sample()
 await set('hsIntensity',.5)
 const bright=await sample()
 assert.ok(bright.mean[0]>direct.mean[0]+5)
 await set('hsRadius',4.5)
 assert.ok(+(await state()).sssLevels>+after.sssLevels)
 await el('presets').click()
 await el('copyLink').click()
 const url=await page.evaluate(()=>window.savedLink)
 assert.ok(url.includes('finish=hs')&&url.includes('hsIntensity=0.5')&&url.includes('hsRadius=4.5'))
 await el('close').click()
 await reset('hsIntensity');await reset('hsRadius')
 assert.equal(await el('hsIntensity').inputValue(),'0.25')
 await reset('finish')
 assert.equal((await state()).material,'matte')
 assert.equal((await state()).sssLevels,undefined)
 for(const name of ['clay','graphite','jade','ice','hs'])await select(name)
 await page.goto(url.includes('?')?url:url.replace('#','?classic#'))
 await tick()
 assert.equal(await el('finish').inputValue(),'hs')
 assert.equal(await el('hsRadius').inputValue(),'4.5')
 console.log('PASS skin values, scatter, presets, reset and no change to paused solver')
 await el('compareSolvers').click()
 await page.waitForFunction(()=>document.querySelector('#compareView')?.contentDocument?.querySelector('#view')?.dataset.material==='hs')
 const b=page.frameLocator('#compareView')
 await select('ice')
 await page.waitForFunction(()=>document.querySelector('#compareView').contentDocument.querySelector('#view').dataset.material==='matte')
 await select('hs')
 assert.equal(await b.locator('#finish').inputValue(),'hs')
 await el('closeB').click()
 await el('engine').selectOption('lab')
 await tick()
 assert.equal((await state()).material,'hs')
 await el('compareFigures').click()
 await page.waitForFunction(()=>document.querySelector('#compareView')?.contentDocument?.querySelector('#view')?.dataset.material==='hs')
 await select('ice')
 await page.waitForFunction(()=>document.querySelector('#compareView').contentDocument.querySelector('#view').dataset.material==='matte')
 await el('closeB').click()
 await select('hs')
 await el('heat').click();await tick()
 assert.equal((await state()).material,'matte')
 await el('heat').click();await tick()
 assert.equal((await state()).material,'hs')
 await el('toggleNodes').click();await tick()
 assert.equal((await state()).material,'hs')
 await el('toggleNodes').click()
 await el('figure').selectOption('aofie');await tick()
 assert.equal((await state()).material,'hs')
 console.log('PASS synchronized comparison, both engines, heat overlay, nodes and figure swap')
 for(const [width,height] of [[390,844],[844,390],[360,800]]){
   await page.setViewportSize({width,height})
   await tick()
   if(await el('finish').isHidden())await page.locator('#dock [data-panel=settings]').tap()
   if(!await el('skinTune').evaluate(e=>e.open))await tune.click()
   await el('skinStudy').scrollIntoViewIfNeeded()
   const over=await page.locator('#skinStudy,#skinStudy .row,#skinStudy .setting').evaluateAll(items=>items.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.scrollWidth,e.clientWidth]))
   assert.deepEqual(over,[])
   assert.ok(+(await state()).sssLevels>=1)
 }
 assert.deepEqual(errors,[])
 console.log('PASS narrow layout, scene resize, no network, page or WebGL errors')
}finally{await browser.close()}
