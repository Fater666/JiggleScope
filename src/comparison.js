import {$,icon} from './ui.js'
import {usesVam} from './settings.js'
import {personDefaults} from './vamParameters.js'
import {isTorsoOnly,referenceFigure} from './figureLibrary.js'
import {samMapDefaults} from './samShader.js'
import {supportBadge,supportControls,supportHint} from './supportCompare.js'

// Capture the original controls before UI initialization. Reuse the same
// bundled simulator offline, with a separate DOM, GL context and solver.
export const peer=document.body.classList.contains('peer')
const script=document.currentScript??globalThis.jiggleBoot
const template=peer?null:document.body.cloneNode(true)
template?.querySelectorAll('script,#offlineNotice').forEach(el=>el.remove())

export function comparison(panels,getConfig,follow,draw,restart){
  if(peer){
    // Render both views in the same animation callback. The video encoder
    // can then read both GL buffers before the browser clears either one.
    const paired=window.frameElement.dataset.joints==='true'
    window.modelB={view:$('view'),restart,selectFigure:panels.selectFigure,mirror:panels.mirror,render(packet){follow(packet);draw(performance.now())}}
    if(paired){
      document.body.classList.add('jointPair')
      if(window.frameElement.dataset.gravity==='true')document.body.classList.add('gravityPair')
      panels.sync()
    }
    const supportPair=window.frameElement.dataset.support==='true'
    if(supportPair){
      document.body.classList.add('supportPair')
      const label=()=>supportBadge($('figureBadge'),'B',getConfig().support)
      panels.onSync(label)
      label()
    }
    $('settingsB').hidden=paired||supportPair||window.frameElement.dataset.solvers==='true'
    $('settingsB').onclick=()=>panels.panel(document.querySelector('aside').hidden?'settings':'')
    return {render(){},syncing:()=>false}
  }
  let restartPending=false,restartAfter=0
  let frame,matching=false,jointPair=false,gravityPair=false,solverPair=false,supportPair=false
  const support=globalThis.jigglePhysX?supportControls($('figureTools'),()=>toggle({supports:true}),panels.sync):null
  const section=document.createElement('details')
  section.dataset.studio=''
  section.id='output'
  section.innerHTML=`<summary><i></i>Compare &amp; Record<i></i></summary>
    <div class="line"><button class="box" id="compare">Compare A / B</button><button class="box" id="bendCompare">Bend Compare</button><label id="syncRow" hidden><input type="checkbox" id="linkMotion"> Sync motion</label></div>
    <p id="compareHint" hidden>B can be configured separately. When synced, B follows A's motion and clock. Uncheck to let B play independently.</p>
    <div class="line"><button class="box" id="video">Start Recording</button><select id="format" aria-label="Recording format"></select></div>
    <p id="videoStatus" role="status">Records only the model viewport (no UI or audio), up to 60 seconds.</p>
    <a id="download" hidden>Save Video</a>`
  const compareNodes=document.createElement('button')
  compareNodes.id='compareNodes'
  compareNodes.className='box'
  compareNodes.textContent='Compare Bindings'
  section.querySelector('#compareHint').before(compareNodes)
  $('settings').prepend(section)
  icon(section.querySelector('i'),'expand');icon(section.querySelector('i:last-child'),'down')
  const model=()=>frame?.contentWindow?.modelB
  function syncSupport(){
    if(!support)return
    const p=getConfig()
    if(supportPair&&supportHint(p)){toggle();return}
    support.sync(p,supportPair,!!frame&&!supportPair)
    if(!supportPair)return
    supportBadge($('figureBadge'),'A',p.support)
    const next={...p,support:support.value()}
    if(frame.supportA===p.support&&Object.keys(next).every(k=>next[k]===frame.initialB[k]))return
    frame.supportA=p.support
    frame.initialB=next
    model()?.mirror(next)
    // Mirror immediately while dragging. Start both sample windows from
    // rest once the edit settles, without resetting on each pointer move.
    restartPending=true
    restartAfter=performance.now()+160
  }
  syncSupport()
  function opposite(){
    const config=getConfig()
    if(solverPair)return {...config,engine:config.engine==='lab'?'physx':'lab'}
    if(gravityPair)return {...config,previousGravity:true}
    config.jointMode=config.jointMode==='joint'?'classic':'joint'
    return config
  }
  panels.onSync(()=>{
    syncSupport()
    if(matching){
      const config=getConfig()
      const {milkLock,personPhysics,BreastControl,BreastPhysicsMesh,geometry,TittyMagic,hz,finish,hsIntensity,hsRadius}=config
      if(milkLock!==undefined){
        const update=milkLock?{milkLock,personPhysics,BreastControl,BreastPhysicsMesh,geometry,TittyMagic,hz}:{milkLock}
        if(globalThis.jigglePhysX)Object.assign(update,{finish,hsIntensity,hsRadius})
        if(globalThis.jiggleMaps)for(const key of Object.keys(samMapDefaults))update[key]=config[key]
        for(const key of ['lightRig','shadows','keyLight','fillLight','azimuth','warmth'])update[key]=config[key]
        Object.assign(frame.initialB,update)
        model()?.mirror(update)
      }
    }
    if(!jointPair&&!solverPair)return
    const config=opposite()
    if(!usesVam(config)||(gravityPair&&(!['gravityPose','supine'].includes(config.mode)||config.jointMode!=='joint'))){toggle();return}
    frame.initialB=config
    model()?.mirror(config)
  })
  function toggle({bend=false,compareBinding=false,person=null,joints=false,gravity=false,solvers=false,supports=false}={}){
    const wasJointPair=jointPair,wasSupportPair=supportPair
    restartAfter=0
    if(frame){
      frame.remove()
      frame=null;matching=jointPair=gravityPair=solverPair=supportPair=restartPending=false
    }else{
      frame=document.createElement('iframe')
      frame.id='compareView'
      if(globalThis.jiggleMaps)frame.localMaps=globalThis.jiggleMaps
      jointPair=joints
      gravityPair=gravity
      if(gravityPair)frame.dataset.gravity='true'
      solverPair=solvers
      supportPair=supports
      restartPending=solvers||supports
      frame.initialB=jointPair||solverPair?opposite():getConfig()
      if(supportPair){
        frame.dataset.match=frame.dataset.support='true'
        frame.supportA=frame.initialB.support
        frame.initialB.support=support.value()
      }
      if(solverPair){frame.dataset.match='true';frame.dataset.solvers='true'}
      if(jointPair){
        frame.dataset.joints='true'
        frame.dataset.match='true'
      }
      matching=!!person
      if(person){
        frame.initialB.figure=person
        if(isTorsoOnly(person))frame.initialB.binding='vam'
        if(frame.initialB.BreastControl&&!frame.initialB.milkLock)Object.assign(frame.initialB,personDefaults(person))
        if(frame.initialB.region==='full')frame.initialB.cloth=false
        frame.dataset.match='true'
      }
      if(bend)Object.assign(frame.initialB,{mode:'bend',freq:.55})
      if(compareBinding)frame.initialB.binding=frame.initialB.binding==='vam'?'grid':'vam'
      frame.title='Model B'
      // All markup comes from the static page. Configuration is passed
      // separately and never interpolated into the document.
      frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8">'+
        document.querySelector('link[rel=canonical]').outerHTML+document.querySelector('style').outerHTML+'</head><body class="peer">'+
        template.innerHTML+script.outerHTML+'</body></html>'
      $('stage').append(frame)
    }
    $('stage').classList.toggle('comparing',!!frame)
    document.body.classList.toggle('jointPair',jointPair)
    document.body.classList.toggle('solverPair',solverPair)
    document.body.classList.toggle('supportPair',supportPair)
    document.body.classList.toggle('gravityPair',gravityPair)
    $('compareGravity').textContent=gravityPair?'Close Gravity Compare':'Gravity Compare'
    $('compareGravity').setAttribute('aria-pressed',String(gravityPair))
    $('compareGravity').hidden=!!getConfig().BreastControl||!!frame&&!gravityPair||!usesVam(getConfig())||getConfig().jointMode!=='joint'
    $('compareJoints').hidden=!!frame&&(!jointPair||gravityPair)
    $('compareJoints').textContent=jointPair?'Close Compare':'Joint Compare'
    $('compareJoints').setAttribute('aria-pressed',String(jointPair))
    $('compare').textContent=frame?'Close B':'Compare A / B'
    $('bendCompare').hidden=!!frame
    $('closeB').hidden=!frame
    $('syncRow').hidden=$('compareHint').hidden=!frame||jointPair||supportPair
    compareNodes.hidden=!!frame
    $('linkMotion').checked=!!frame&&(compareBinding||matching||jointPair||solverPair||supportPair)
    if($('compareSolvers')){
      $('compareSolvers').textContent=solverPair?'Close Compare':'Compare'
      $('compareSolvers').disabled=!!frame&&!solverPair
      $('compareSolvers').classList.toggle('selected',solverPair)
      if(solverPair)$('syncRow').hidden=$('compareHint').hidden=true
    }
    $('compareFigures').textContent=frame?'Close Compare':'Compare'
    $('compareFigures').classList.toggle('selected',!!frame)
    $('peerFigure').disabled=!!frame&&!matching
    if(!frame&&$('peerFigure').value===getConfig().figure)$('peerFigure').value=referenceFigure(getConfig().figure)
    if(jointPair!==wasJointPair||supportPair!==wasSupportPair)panels.sync()
    else syncSupport()
    if(jointPair&&document.body.classList.contains('compact'))panels.panel('')
  }
  $('compare').onclick=$('closeB').onclick=()=>toggle()
  $('bendCompare').onclick=()=>toggle({bend:true})
  compareNodes.onclick=()=>{if(!isTorsoOnly(getConfig().figure))toggle({compareBinding:true})}
  if($('compareSolvers'))$('compareSolvers').onclick=()=>toggle({solvers:true})
  $('compareFigures').onclick=()=>toggle({person:$('peerFigure').value})
  $('compareJoints').onclick=()=>toggle({joints:true})
  $('compareGravity').onclick=()=>toggle({joints:true,gravity:true})
  $('peerFigure').onchange=()=>{
    if(matching&&frame){
      frame.initialB.figure=$('peerFigure').value
      model()?.selectFigure($('peerFigure').value)
    }
  }
  const syncing=()=>!!(frame&&$('linkMotion').checked&&model())
  return {
    syncing,
    render(snapshot){
      const b=model()
      if(!b)return
      if(restartPending&&(solverPair||supportPair)&&performance.now()>=restartAfter){
        restartPending=false
        if(restart?.())b.restart?.()
      }
      const packet=syncing()?snapshot():null
      if(packet&&(matching||jointPair||solverPair||supportPair))packet.syncCamera=true
      if(packet&&(solverPair||supportPair))packet.samePerson=true
      if(packet&&supportPair)packet.supportPair=true
      b.render(packet)
      const figure=b.view.dataset.figure
      if(matching&&figure&&$('peerFigure').value!==figure)$('peerFigure').value=figure
    },
    capture(){return model()?.view}
  }
}
