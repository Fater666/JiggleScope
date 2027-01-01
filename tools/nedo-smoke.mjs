// node tools/nedo-smoke.mjs [standalone HTML]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'

const url=pathToFileURL(process.argv[2]||'JiggleScope.html').href+'?classic'
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
async function check(disableGPU){
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:820}})
  const errors=[]
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GPUValidationError|uncaptured WebGPU error/i.test(m.text()))errors.push(m.text().slice(0,450))
  })
  page.on('request',r=>{
    if(/^https?:/.test(r.url())||r.url().startsWith('file:')&&r.url()!==url)errors.push('External request '+r.url())
  })
  await page.addInitScript(disable=>{
    if(disable)Object.defineProperty(navigator,'gpu',{value:undefined})
    window.positionReads=0
    if(!navigator.gpu)return
    // Check the actual position buffer returned by nedo-web-sim, independently
    // of the step counter published by the application.
    const getRange=GPUBuffer.prototype.getMappedRange
    GPUBuffer.prototype.getMappedRange=function(...args){
      const data=getRange.apply(this,args)
      if(this.label.startsWith('nedo-stream-pos-')){
        const xyz=new Float32Array(data)
        if(xyz.length%3||!xyz.every(Number.isFinite)||!xyz.some(v=>v!==0))console.error('Invalid NeDO positions')
        window.positionReads++
      }
      return data
    }
  },disableGPU)
  const el=id=>page.locator('#'+id)
  const frames=(n=2)=>page.evaluate(async count=>{
    for(let i=0;i<count;i++)await new Promise(requestAnimationFrame)
  },n)
  const state=()=>page.evaluate(()=>({
    status:document.getElementById('clothSolver')?.dataset.status,
    steps:Number(document.getElementById('view')?.dataset.nedoSteps),
    timer:document.getElementById('timer')?.textContent,
    reads:window.positionReads
  }))
  try{
    await page.goto(url)
    await page.locator('#view[data-model="sam-torso"]').waitFor()
    const gpu=await page.evaluate(async()=>{
      const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
      return !!adapter&&!adapter.info?.isFallbackAdapter
    })
    if(disableGPU)assert.equal(gpu,false)
    await el('wardrobe').click()
    await el('garment').waitFor()
    assert.equal(await el('garment').inputValue(),'')
    assert.equal(await el('clothSolver').inputValue(),'nedo')
    assert.ok(await el('clothSolver').isHidden())
    assert.equal((await state()).status,'idle')
    assert.equal((await state()).steps,0)
    await el('clothSolver').evaluate(select=>{
      window.statuses=[]
      new MutationObserver(records=>{
        for(const r of records)window.statuses.push(r.oldValue)
      }).observe(select,{attributeFilter:['data-status'],attributeOldValue:true})
    })
    const running=async(prev=0,reads=0)=>{
      await page.waitForFunction(([prev,reads])=>{
        const status=document.getElementById('clothSolver').dataset.status
        return status==='fallback'||status==='ready'&&window.positionReads>reads&&Number(document.getElementById('view').dataset.nedoSteps)>prev
      },[prev,reads],{timeout:60000})
      const s=await state()
      assert.equal(s.status,gpu?'ready':'fallback')
      if(gpu)assert.ok(s.steps>prev&&s.reads>reads,'Expected NeDO position readback')
      else assert.equal(s.steps,0)
      return s
    }
    await el('garment').selectOption('sport')
    await el('clothSolver').waitFor()
    const first=await running()
    if(gpu)assert.ok(await page.evaluate(()=>window.statuses.includes('loading')))
    console.log('PASS sport',disableGPU?'(WebGPU disabled)':'',first)
    await el('play').click()
    await frames()
    const paused=await state()
    await frames(6)
    const later=await state()
    assert.equal(later.timer,paused.timer)
    assert.equal(later.steps,paused.steps)
    await el('play').click()
    await page.waitForFunction(t=>document.getElementById('timer').textContent!==t,paused.timer)
    await running(paused.steps)
    await el('clothSolver').selectOption('classic')
    await frames(4)
    assert.equal(await el('clothSolver').inputValue(),'classic')
    assert.equal((await state()).steps,0)
    await el('clothSolver').selectOption('nedo')
    // Change the mesh while the previous solver may still be initializing or reading back.
    for(const item of ['satin','sport','satin']){
      await el('garment').selectOption(item)
      await frames(1)
    }
    assert.equal(await el('garment').inputValue(),'satin')
    const satin=await running()
    if(gpu)await running(satin.steps,satin.reads)
    await el('garment').selectOption('')
    await frames(4)
    assert.ok(await el('clothSolver').isHidden())
    assert.equal((await state()).status,'idle')
    assert.equal((await state()).steps,0)
    await el('presets').click()
    await page.getByRole('button',{name:'Sam · NeDO Satin Dress Takeoff'}).click()
    assert.equal(await el('garment').inputValue(),'satin')
    assert.equal(await el('mode').inputValue(),'takeoff')
    await running(0,(await state()).reads)
    assert.deepEqual(errors,[])
    console.log('PASS pause, classic, rapid changes, satin, removal and preset offline',gpu?'WebGPU':'fallback')
  }catch(error){
    console.error('NeDO smoke test',await state().catch(()=>null),errors)
    throw error
  }finally{await page.close()}
}
try{
  await check(false)
  await check(true)
}finally{await browser.close()}
