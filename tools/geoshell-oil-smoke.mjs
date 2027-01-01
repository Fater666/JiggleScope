// Check the optional Geoshell component on the two offline, sports-top entry points.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:800}})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.savedLink=s}}}))
  const el=id=>page.locator('#'+id)
  const tab=id=>el('page-'+id).click()
  const pressed=async(id,state)=>assert.equal(await el(id).getAttribute('aria-pressed'),String(state),id)
  const tick=(n=3)=>page.evaluate(async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)},n)
  const ready=async(oil,resolution)=>{
    await page.locator('#view[data-garment="sport"][data-material="sam"][data-oil="'+oil+'"][data-resolution="'+resolution+'"]').waitFor()
    await tick()
  }
  async function set(id,value){
    await el(id).evaluate((e,v)=>{
      e.value=v
      e.dispatchEvent(new Event(e.id==='quality'?'change':'input',{bubbles:true}))
    },value)
    await tick()
  }
  async function scene(){
    await tab('scene')
    if(!await el('skinTune').evaluate(e=>e.open))await el('skinTune').locator('summary').click()
    assert.ok(await el('samOil').isVisible())
  }
  async function open(file){
    await page.goto(pathToFileURL(file).href)
    await ready(0,2048)
    assert.equal(await page.evaluate(()=>!!jiggleMaps.oilPack),false)
    await pressed('page-components',true)
    await pressed('toggle-oil',false)
    assert.ok(await el('componentTree').locator('input#component-samOil').isVisible())
    await scene()
    assert.equal(await el('val-samOil').textContent(),'0%')
    await tab('components')
  }
  // Toggling a layer should leave all unrelated settings intact.
  const surroundings=()=>page.evaluate(()=>Object.fromEntries(
    ['figure','mode','garment','tint','support','lightRig','keyLight','fillLight','shadows','engine'].map(id=>[id,document.getElementById(id).value])
  ))
  async function toggle(strength,resolution){
    const before=await surroundings()
    await el('toggle-oil').click()
    await ready(strength,resolution)
    await pressed('toggle-oil',strength>0)
    assert.equal(await el('samOil').inputValue(),String(strength))
    assert.deepEqual(await surroundings(),before)
  }
  async function oil(strength,resolution){
    assert.ok(await el('component-samOil').isVisible())
    await set('component-samOil',strength)
    await ready(strength,resolution)
    await pressed('toggle-oil',strength>0)
    assert.equal(await el('val-samOil').textContent(),strength+'%')
  }
  // Use a fixed framebuffer. Retain a paused frame only in page memory.
  const diff=save=>page.evaluate(save=>new Promise(resolve=>requestAnimationFrame(()=>{
    const gl=document.querySelector('#view').getContext('webgl2')
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,now=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,now)
    if(save)window.dry=now
    if(now.length!==window.dry.length)throw Error('Paused framebuffer size changed')
    let delta=0,bright=0,peak=0
    for(let i=0;i<now.length;i+=4){
      let d=0
      for(let j=i;j<i+4;j++){
        const change=now[j]-window.dry[j]
        delta+=Math.abs(change)
        d=Math.max(d,change)
      }
      if(d>10)bright++
      peak=Math.max(peak,d)
    }
    resolve({delta,bright,peak,error:gl.getError()})
  })),save)
  await open('JiggleScope-Textures.html')
  assert.equal(await el('figure').inputValue(),'aofie')
  assert.equal(await el('view').getAttribute('data-model'),'aofie-torso')
  assert.equal(await el('val-samVeins').textContent(),'30%')
  await el('figure').selectOption('sam')
  await page.locator('#view[data-model="sam-torso"]').waitFor()
  await ready(0,2048)
  await el('play').click()
  await set('quality','fine')
  await ready(0,4096)
  await tick(15)
  const time=await el('timer').innerText()
  await diff(true)
  await toggle(75,4096)
  let last=0
  for(const strength of [25,75,100]){
    await oil(strength,4096)
    const result=await diff(false)
    console.log('Studio',strength,result)
    assert.equal(result.error,0)
    assert.ok(result.delta>last)
    if(strength===100)assert.ok(result.bright>50&&result.peak>20)
    last=result.delta
  }
  await toggle(0,4096)
  assert.equal((await diff(false)).delta,0)
  assert.equal(await el('timer').innerText(),time)
  await set('lightRig','aofie')
  await set('shadows','soft')
  await tick(6)
  await diff(true)
  await toggle(100,4096)
  const spot=await diff(false)
  console.log('AofieScene',spot)
  assert.ok(spot.bright>50&&spot.error===0)
  await scene()
  await el('skinTune').locator('[data-reset-for="samOil"]').click()
  await ready(0,4096)
  await tab('components')
  await pressed('toggle-oil',false)
  assert.equal((await diff(false)).delta,0)
  await page.evaluate(()=>delete window.dry)
  await el('toggle-oil').click()
  await oil(75,4096)
  await set('quality','eco')
  await ready(75,1024)
  const figure=async(name,strength)=>{
    await el('figure').selectOption(name)
    await page.locator('#view[data-model="'+name+'-torso"]').waitFor()
    await ready(strength,1024)
    await pressed('toggle-oil',strength>0)
    assert.equal(await el('samOil').inputValue(),String(strength))
  }
  await figure('luna',0)
  await toggle(75,1024)
  await oil(32,1024)
  await toggle(0,1024)
  await figure('sam',75)
  await figure('luna',0)
  await toggle(32,1024)
  await figure('sam',75)
  console.log('PASS per-figure component state and retained oil strength')
  await tab('tools')
  await el('compareFigures').click()
  const peer=page.frameLocator('#compareView')
  await peer.locator('#view[data-oil="75"]').waitFor()
  await tab('components')
  await oil(43,1024)
  await peer.locator('#view[data-oil="43"]').waitFor()
  await el('closeB').click()
  await ready(43,1024)
  await el('presets').click()
  await el('copyLink').click()
  const link=await page.evaluate(()=>window.savedLink)
  assert.ok(link.includes('samOil=43'))
  await page.goto(link)
  await page.reload()
  await ready(43,2048)
  assert.equal(await el('figure').inputValue(),'sam')
  await pressed('toggle-oil',true)
  console.log('PASS exact dry reset, component controls, 4K to 1K, comparison and saved link')
  await open('JiggleScope-Luna.html')
  await toggle(75,2048)
  await oil(65,2048)
  assert.equal(await el('figure').inputValue(),'luna')
  await el('toggle-skin').click()
  await pressed('toggle-skin',false)
  assert.notEqual(await el('finish').inputValue(),'samSkin')
  await tab('scene')
  assert.ok(await el('samOil').isHidden())
  await tab('components')
  await el('toggle-skin').click()
  await pressed('toggle-skin',true)
  await ready(65,2048)
  await page.setViewportSize({width:390,height:844})
  await tab('components')
  await el('component-samOil').scrollIntoViewIfNeeded()
  assert.ok(await el('componentTree').evaluate(e=>e.scrollWidth<=e.clientWidth+2))
  await oil(54,2048)
  await scene()
  await el('samOil').scrollIntoViewIfNeeded()
  assert.ok(await el('samOil').isVisible())
  assert.ok(await el('skinTune').evaluate(e=>e.scrollWidth<=e.clientWidth+2))
  assert.deepEqual(errors,[])
  console.log('PASS Luna, map switching, mobile layout, offline and WebGL')
}finally{await browser.close()}
