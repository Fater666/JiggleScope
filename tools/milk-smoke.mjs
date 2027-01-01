// node tools/milk-smoke.mjs [standalone HTML] [author .vap]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {milk} from '../src/milk.js'
import {completeBlocks} from '../src/vamParameters.js'

const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:850},hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{console.error(e.stack?.slice(0,450));errors.push(e.message)})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.testLink=t}}}))
  const el=id=>page.locator('#'+id)
  const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const set=(id,v)=>el(id).evaluate((control,value)=>{
    control.value=value
    control.dispatchEvent(new Event('input',{bubbles:true}))
  },v)
  const reset=id=>page.locator('[data-reset-for="'+id+'"]').click()
  const enter=async(id,v)=>{
    await el('val-'+id).click()
    const input=page.locator('.parameterNumber')
    await input.fill(String(v))
    await input.press('Enter')
    await input.waitFor({state:'detached'})
  }
  const download=async()=>{
    const dl=page.waitForEvent('download')
    await page.locator('#vamFiles button').last().click()
    const file=await dl
    assert.ok(file.suggestedFilename().endsWith('.vap'))
    const data=JSON.parse(readFileSync(await file.path(),'utf8'))
    await file.delete()
    return data
  }
  const file=process.argv[2]||'JiggleScope.html'
  const physical=readFileSync(file,'utf8').includes('globalThis.jiggleBoot=boot;')
  await page.goto(pathToFileURL(file).href+'?classic')
  await el('milkScene').waitFor()
  await tick()
  assert.equal(await el('view').getAttribute('data-model'),'sam-torso')
  if(await el('finish').inputValue()==='samSkin'){
    await page.waitForSelector('#view[data-material="sam"]')
    await el('finish').selectOption('ice')
    await tick()
  }
  assert.equal(await el('view').getAttribute('data-material'),'matte')
  assert.equal(await el('view').getAttribute('data-collider'),'1.6')
  assert.equal(await el('mode').inputValue(),physical?'frontPress':'milk')
  if(physical){
    assert.equal(await el('view').getAttribute('data-d6'),'224')
    await page.locator('#solverInfo summary').click()
    await tick()
    assert.match(await el('jointSample').innerText(),/cm/)
    await page.locator('#solverInfo summary').click()
    await el('compareSolvers').click()
    const b=page.frameLocator('#compareView')
    await page.waitForFunction(()=>document.querySelector('#compareView')?.contentDocument?.body.classList.contains('linked'))
    assert.equal(await b.locator('#view').getAttribute('data-solver'),'lab')
    assert.equal(await b.locator('#figure').inputValue(),'sam')
    await el('play').click()
    await el('step').click()
    await tick()
    assert.equal(await el('timer').textContent(),await b.locator('#timer').textContent())
    await el('play').click()
    await el('engine').selectOption('lab')
    await tick()
    assert.equal(await b.locator('#view').getAttribute('data-solver'),'physx')
    await el('compareSolvers').click()
    await el('engine').selectOption('physx')
    await tick()
    assert.equal(await el('view').getAttribute('data-solver'),'physx')
    console.log('PASS PhysX wasm, same figure, opposite solvers, single-step sync and swap')
  }
  assert.equal(await el('hz').inputValue(),'60')
  assert.ok(await el('milkLock').isChecked())
  assert.ok(!await el('tm-enabled').isChecked())
  const vap=process.argv[3]?readFileSync(process.argv[3]):Buffer.from(JSON.stringify(milk.vap))
  const original=JSON.parse(vap.toString().replace(/^\uFEFF/,''))
  assert.deepEqual(original,milk.vap)
  assert.deepEqual(await download(),original)
  for(const [id,fields] of Object.entries(completeBlocks)){
    for(const [name,spec] of Object.entries(fields)){
      const key=id+'-'+name,control=el(key)
      const value=original.storables.find(o=>o.id===id)[name]
      assert.equal(await control.count(),1,key)
      if(typeof spec[2]==='boolean')assert.equal(await control.isChecked(),value==='true',key)
      else assert.equal(Number(await control.inputValue()),Number(value),key)
      assert.equal(await page.locator('[data-reset-for="'+key+'"]').count(),1,key)
    }
  }
  const tabs=page.locator('#vamPhysics .physicsTabs button')
  await tabs.nth(1).click()
  const max='BreastPhysicsMesh-softVerticesBackForceMaxForce',distance='BreastPhysicsMesh-softVerticesDistanceLimit'
  await enter(max,19)
  await enter(distance,.02345678)
  await reset(max)
  assert.equal(await el(max).inputValue(),'50')
  assert.equal(await el(distance).inputValue(),'0.02345678')
  if(physical)assert.ok(await el('geometry-useAuxBreastColliders').isDisabled())
  else{
    await el('geometry-useAuxBreastColliders').click()
    assert.equal((await download()).storables[2].useAuxBreastColliders,'true')
  }
  await el('tm-enabled').click()
  assert.ok(await el('tm-joint').isVisible())
  await page.locator('#vamFiles input').setInputFiles({name:'reference.vap',mimeType:'application/json',buffer:vap})
  await page.waitForFunction(()=>!document.querySelector('#tm-enabled').checked)
  assert.deepEqual(await download(),original)
  console.log('PASS all 34 fields, source .vap, edit, reset, auxiliary state and automatic override off')
  for(const key of ['samShape','samFat']){
    for(const value of [0,1]){
      await set(key,value)
      await page.waitForFunction(([k,v])=>document.getElementById('view').dataset[k]===String(v),[key,value])
    }
    await reset(key)
    assert.equal(await el(key).inputValue(),String(milk.sliders[key].value))
  }
  for(const value of ['true','false']){
    await el('samImprint').click()
    await page.waitForFunction(v=>document.querySelector('#view').dataset.samImprint===v,value)
    assert.deepEqual(await download(),original)
  }
  await enter('samShape',.4612345)
  await el('toggleNodes').click()
  for(const name of ['mesh','anchors','influences','links','xray','original'])await el('node-'+name).click()
  await tick()
  assert.equal(await el('view').getAttribute('data-source-view'),'original')
  await el('node-original').click()
  await el('toggleNodes').click()
  await tick()
  assert.equal(await el('view').getAttribute('data-source-view'),'live')
  const select=(id,v)=>el(id).selectOption(v)
  for(const mode of ['jump','takeoff','supine','gravityPose','sample','groove','v101','v121','bounce','rest','milk']){
    await select('mode',mode)
    await tick()
    assert.equal(await el('mode').inputValue(),mode)
  }
  await select('mode','frontPress')
  await el('reset').click()
  await page.waitForFunction(()=>document.querySelector('#figureBadge').dataset.section?.includes('Vol'))
  if(physical)await page.waitForFunction(()=>+document.querySelector('#view').dataset.backForce>.1)
  else await page.waitForFunction(()=>parseFloat(document.querySelector('#figureBadge').dataset.section?.slice(2))>14.2)
  await select('mode','milk')
  await el('onePush').click()
  await tick()
  assert.equal(await el('onePush').getAttribute('aria-pressed'),'true')
  await el('twoPush').click()
  await tick()
  await el('twoPush').click()
  await select('mode','rest')
  await select('camera','front')
  await el('reset').click()
  await tick()
  await page.locator('[data-tool=press]').click()
  const box=await el('view').boundingBox()
  let contact=false
  for(const u of [.58,.6,.4,.54]){
    await page.mouse.move(box.x+box.width*u,box.y+box.height*.45)
    await page.mouse.down()
    await tick()
    contact=(await el('view').getAttribute('data-press'))==='active'
    await page.mouse.up()
    if(contact)break
  }
  assert.ok(contact,'press reached the model')
  await select('mode','milk')
  await page.locator('[data-tool=orbit]').click()
  await el('record').click()
  await page.waitForTimeout(850)
  await el('record').click()
  await el('replay').click()
  assert.ok(await el('region').isDisabled())
  await el('replay').click()
  await el('presets').click()
  await el('copyLink').click()
  const link=await page.evaluate(()=>window.testLink)
  assert.ok(link.includes('samShape=0.4612345')&&link.includes('milkLock=true'))
  await el('close').click()
  console.log('PASS morph endpoints, original mesh, nodes, 12 motion choices, pressure tools, replay and link')
  const figures=await el('peerFigure').locator('option').evaluateAll(a=>a.map(o=>o.value))
  assert.equal(figures.length,12)
  for(const key of ['luna','redux'])assert.ok(figures.includes(key))
  await el('compareFigures').click()
  await page.waitForFunction(()=>document.querySelector('#compareView')?.contentDocument?.body.classList.contains('linked'))
  const b=page.frameLocator('#compareView')
  assert.equal(await b.locator('#figure').inputValue(),'aofie')
  assert.equal(await b.locator('#BreastControl-mass').inputValue(),'1.7')
  await page.waitForFunction(()=>document.getElementById('figureBadge').dataset.travel?.includes('cm'))
  await set(max,35)
  assert.equal(await b.locator('#'+max).inputValue(),'35')
  await el('milkRestore').click()
  assert.equal(await b.locator('#'+max).inputValue(),'50')
  await select('peerFigure','victoria')
  await tick()
  assert.equal(await b.locator('#figure').inputValue(),'victoria')
  await el('closeB').click()
  for(const figure of figures){
    await select('figure',figure)
    await tick()
    assert.equal(await el('view').getAttribute('data-model'),figure+'-torso')
    assert.equal(await el('BreastControl-mass').inputValue(),'1.7')
  }
  await el('milkLock').uncheck()
  await select('figure','sam')
  await select('figure','aofie')
  assert.equal(await el('BreastControl-mass').inputValue(),'0.6564909')
  await el('milkRestore').click()
  assert.deepEqual(await download(),original)
  // Shared URLs carry the settings in the hash and omit the UI mode.
  const classicLink=new URL(link)
  classicLink.search='?classic'
  await page.goto(classicLink.href)
  await page.waitForFunction(()=>document.querySelector('#view')?.dataset.figure==='sam')
  assert.equal(await el('samShape').inputValue(),'0.4612345')
  assert.deepEqual(await download(),original)
  await el('defaults').click()
  await tick()
  assert.equal(await el('samShape').inputValue(),'0.2515262')
  console.log('PASS synchronized A/B, locked/unlocked figure changes, all twelve figures, restore and shared link')
  for(const [width,height] of [[1366,800],[390,844],[844,390],[360,800]]){
    await page.setViewportSize({width,height})
    await tick()
    if(width<900&&await el('vamPhysics').isHidden())await page.locator('#dock [data-panel=settings]').tap()
    for(const k of [0,1]){
      await tabs.nth(k).click()
      await el('vamPhysics').locator('details').evaluateAll(a=>a.forEach(e=>e.open=true))
      const over=await page.locator('#milkScene,#samControls,#vamPhysics,#vamPhysics .setting,#vamPhysics .vamValues').evaluateAll(
        items=>items.filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.scrollWidth,e.clientWidth]))
      assert.deepEqual(over,[],width+'px '+JSON.stringify(over))
    }
    console.log('PASS layout',width,height)
  }
  assert.deepEqual(errors,[])
  console.log('PASS no external requests or page errors')
}finally{await browser.close()}
