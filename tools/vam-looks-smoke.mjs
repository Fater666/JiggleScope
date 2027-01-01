// node tools/vam-looks-smoke.mjs [standalone HTML]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {looks} from '../src/vamLooksData.js'

const url=pathToFileURL(process.argv[2]||'JiggleScope-Luna.html').href+'?classic'
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:850}})
  page.setDefaultTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,450))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{
    value:{writeText:async text=>{window.testLink=text}}
  }))
  const el=id=>page.locator('#'+id)
  const mass='BreastControl-mass'
  const setMass=value=>el(mass).evaluate((input,v)=>{
    input.value=v
    input.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  async function checkLook(figure,source=figure,scope=page,overrides={}){
    const view=scope.locator('#view[data-model="'+figure+'-torso"][data-garment="sport"][data-material="sam"][data-d6="224"]')
    await view.waitFor()
    const state=await view.evaluate(canvas=>{
      const doc=canvas.ownerDocument
      const get=id=>doc.getElementById(id)
      const params=Array.from(doc.querySelectorAll('#vamPhysics .vamValues input'),input=>
        [input.id,input.type==='checkbox'?input.checked:Number(input.value)])
      return {
        figure:get('figure').value,model:canvas.dataset.figure,solver:canvas.dataset.solver,
        binding:canvas.dataset.binding,region:get('region').value,mode:get('mode').value,
        garment:get('garment').value,finish:get('finish').value,physics:Object.fromEntries(params)
      }
    })
    const {physics,...profile}=state
    assert.deepEqual(profile,{figure,model:figure,solver:'physx',binding:'vam',region:'breasts',
      mode:'rest',garment:'sport',finish:'samSkin'})
    assert.equal(await scope.locator('#physicsSource').textContent(),looks[figure].name)
    assert.equal(await scope.locator('#solverInfo strong').first().textContent(),'Left primary joint')
    assert.equal(physics[mass],source==='luna'?.788706:1.13)
    for(const [block,fields] of Object.entries(looks[source].physics)){
      for(const [key,value] of Object.entries(fields)){
        const id=block+'-'+key,actual=physics[id]
        if(value==='true'||value==='false')assert.equal(actual,value==='true',id)
        // Range controls snap to 1e-9. Luna has one angle smaller than 2e-7.
        else assert.ok(Math.abs(actual-(overrides[id]??Number(value)))<1e-9,source+' '+id+' '+actual+' vs '+value)
      }
    }
  }
  async function checkLimits(){
    assert.ok(await el('binding').isDisabled())
    const region=el('region')
    if(await region.isEnabled()&&await region.locator('option[value="full"]').isEnabled()){
      await region.selectOption('full')
    }
    assert.equal(await region.inputValue(),'breasts')
  }
  const checkStart=()=>checkLook('luna','luna',page,{'BreastControl-targetRotationX':5})
  await page.goto(url)
  await checkStart()
  await el('presets').click()
  await page.getByText('Sam · Light Support',{exact:true}).click()
  await page.locator('#view[data-model="sam-torso"][data-garment="sport"]').waitFor()
  assert.equal(await el('BreastControl-targetRotationX').inputValue(),'8')
  assert.equal(await el('BreastControl-spring').inputValue(),'40')
  for(const [name,figure,overrides] of [
    ['Sam REDUX','redux',{'BreastControl-targetRotationX':8,'BreastControl-spring':42}],
    ['Luna','luna',{'BreastControl-targetRotationX':5}]
  ]){
    await el('presets').click()
    await page.getByText(name+' · Light Support',{exact:true}).click()
    await checkLook(figure,figure,page,overrides)
    await el('engine').selectOption('lab')
    await page.locator('#view[data-solver="lab"][data-garment="sport"][data-material="sam"]').waitFor()
    await el('engine').selectOption('physx')
    await checkLook(figure,figure,page,overrides)
  }
  await el('milkRestore').click()
  await checkLook('luna')
  await checkLimits()
  assert.ok(!await el('milkLock').isChecked())
  for(const id of ['figure','peerFigure']){
    for(const key of ['luna','redux'])assert.equal(await el(id).locator('option[value="'+key+'"]').count(),1)
  }
  await el('figure').selectOption('redux')
  await checkLook('redux')
  await checkLimits()
  await setMass(.925)
  assert.equal(await el(mass).inputValue(),'0.925')
  await page.locator('[data-reset-for="'+mass+'"]').click()
  await checkLook('redux')
  await el('milkLock').check()
  await el('figure').selectOption('luna')
  await checkLook('luna','redux')
  await el('milkLock').uncheck()
  await el('figure').selectOption('redux')
  await checkLook('redux')
  console.log('PASS dressed native looks, source physics, reset, lock and upper-body limits')

  await el('presets').click()
  await el('copyLink').click()
  const link=await page.evaluate(()=>window.testLink)
  const params=new URLSearchParams(new URL(link).hash.slice(1))
  assert.equal(params.get('figure'),'redux')
  assert.equal(params.get('cloth'),'true')
  assert.equal(params.get('milkLock'),'false')
  assert.equal(params.get('BreastControl.mass'),'1.13')
  await el('close').click()
  await el('defaults').click()
  await checkStart()
  await page.goto('about:blank')
  const classicLink=new URL(link)
  classicLink.search='?classic'
  await page.goto(classicLink.href)
  await checkLook('redux')
  assert.ok(!await el('milkLock').isChecked())
  console.log('PASS offline REDUX link restored in a fresh document')

  await el('peerFigure').selectOption('luna')
  await el('compareFigures').click()
  const peer=page.frameLocator('#compareView')
  await peer.locator('body.linked').waitFor({state:'attached'})
  await checkLook('luna','luna',peer)
  await checkLook('redux')
  await el('milkLock').check()
  await checkLook('luna','redux',peer)
  await el('closeB').click()
  await el('defaults').click()
  await checkStart()
  assert.ok(!await el('milkLock').isChecked())
  for(const [width,height] of [[390,844],[844,390]]){
    await page.setViewportSize({width,height})
    // The compact media-query listener closes the desktop panel on entry.
    // Wait for that state before deciding whether to open the mobile panel.
    await page.waitForFunction(w=>innerWidth===w&&document.body.classList.contains('compact'),width)
    if(await page.locator('body').getAttribute('data-panel')!=='settings')
      await page.locator('#dock [data-panel=settings]').click()
    await el('milkScene').waitFor()
    const overflow=await page.locator('#milkScene,#milkScene .row,#figureRow').evaluateAll(rows=>
      rows.filter(row=>row.clientWidth&&row.scrollWidth>row.clientWidth+2).map(row=>row.id||row.className))
    assert.deepEqual(overflow,[])
    console.log('PASS compact layout',width,height)
  }
  assert.deepEqual(errors,[])
  console.log('PASS synchronized A/B with independent and shared physics, Luna defaults and offline boot')
}finally{await browser.close()}
