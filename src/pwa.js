;(()=>{
  const button=document.getElementById('install')
  const modal=document.getElementById('modal')
  const article=modal.querySelector('article')
  const standalone=matchMedia('(display-mode: standalone)')
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  let deferred,installed=false,ready=false
  let status='正在准备离线使用…'
  function visibility(){
    button.hidden=installed||standalone.matches||navigator.standalone===true
  }
  visibility()
  standalone.addEventListener('change',visibility)
  function updateStatus(){
    const label=document.getElementById('installStatus')
    if(label){
      label.textContent=status
      label.classList.toggle('ready',ready)
    }
    button.title=ready?'安装 JiggleScope · 已可离线使用':'安装 JiggleScope'
  }
  function instructions(){
    modal.querySelector('h2').textContent='安装 JiggleScope'
    const steps=ios
      ? '在 <strong>Safari</strong> 中打开此页，依次选择<strong>分享</strong>、<strong>添加到主屏幕</strong>、<strong>添加</strong>。如果出现<strong>作为网页 App 打开</strong>，请保持开启。'
      : /Android/.test(navigator.userAgent)
      ? '在 <strong>Chrome</strong> 中打开此页，点按 <strong>⋮</strong>，选择<strong>添加到主屏幕</strong>或<strong>安装应用</strong>并确认。'
      : '在 Chrome 或 Edge 的地址栏或菜单中选择<strong>安装</strong>。若未找到，请检查是否已安装 JiggleScope。'
    article.innerHTML='<p id="installStatus" role="status"></p><p>'+steps+'</p><p>安装后，请联网打开一次 JiggleScope，以便在本机保存离线版本。</p>'
    if(deferred){
      const confirm=document.createElement('button')
      confirm.className='box selected'
      confirm.textContent='安装应用'
      confirm.onclick=install
      article.append(confirm)
    }
    updateStatus()
    if(!modal.open)modal.showModal()
  }
  async function install(){
    if(!deferred)return instructions()
    const prompt=deferred
    deferred=null
    if(modal.open)modal.close()
    try{
      await prompt.prompt()
    }catch{
      instructions()
    }
  }
  button.onclick=install
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    deferred=event
    if(modal.open&&document.getElementById('installStatus'))instructions()
  })
  window.addEventListener('appinstalled',()=>{
    installed=true
    deferred=null
    visibility()
    if(document.getElementById('installStatus'))modal.close()
  })

  async function prepare(){
    const firstVisit=!navigator.serviceWorker?.controller
    try{
      if(!isSecureContext||!('serviceWorker' in navigator))throw new Error('Service workers unavailable')
      const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      const worker=registration.installing
      if(worker&&!registration.active){
        await new Promise((resolve,reject)=>{
          function check(){
            if(worker.state==='redundant')reject(new Error('Offline installation failed'))
            if(worker.state==='activated')resolve()
          }
          worker.addEventListener('statechange',check)
          check()
        })
      }
      await navigator.serviceWorker.ready
      ready=true
      status='已可离线使用'
    }catch(error){
      console.warn('JiggleScope offline setup',error)
      status='暂时无法离线使用。请联网后在非隐私窗口通过 HTTPS 重新打开。'
    }
    updateStatus()
    if(ready&&!firstVisit&&navigator.onLine)return
    const label=document.createElement('div')
    label.id='offlineNotice'
    label.role='status'
    label.textContent=ready&&!navigator.onLine?'正在离线运行':status
    document.body.append(label)
    setTimeout(()=>label.remove(),ready?3000:6500)
  }
  prepare()
})()
