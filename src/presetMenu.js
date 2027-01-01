const categories=['全部','我的','人物','动作','服装','实验']
const symbols={'我的':'bookmark','人物':'body','动作':'activity','服装':'shirt','实验':'settings'}
const searchable=value=>value.normalize('NFKC').toLowerCase().replace(/[\s·]+/g,'')

export function presetMenu(article,icon){
  article.innerHTML=`<div id="presetMenu">
    <div class="row presetSearch">
      <input type="search" autocomplete="off" placeholder="搜索预设" aria-label="搜索预设">
      <button class="box" id="copyLink" type="button" title="复制当前设置的链接">复制链接</button>
    </div>
    <input readonly hidden id="shareUrl" aria-label="设置链接">
    <div id="shareStatus" role="status"></div>
    <div class="presetFilters" role="group" aria-label="预设分类"></div>
    <div class="presetItems"></div>
    <div class="presetEmpty" role="status" hidden></div>
    <form>
      <input name="presetName" required maxlength="32" autocomplete="off" placeholder="为当前设置命名" aria-label="预设名称">
      <button class="box" type="submit">保存</button>
    </form>
  </div>`
  const menu=article.querySelector('#presetMenu')
  const query=menu.querySelector('input[type=search]')
  const filters=menu.querySelector('.presetFilters')
  const list=menu.querySelector('.presetItems')
  const empty=menu.querySelector('.presetEmpty')
  let active='全部'
  function filter(){
    const word=searchable(query.value)
    let count=0
    for(const row of list.children){
      row.hidden=(active!=='全部'&&row.dataset.category!==active)||!row.dataset.search.includes(word)
      if(!row.hidden)count++
    }
    empty.hidden=count>0
    empty.textContent=count?'':active==='我的'&&!word?'还没有保存的预设':'没有匹配的预设'
    list.hidden=!count
  }
  for(const category of categories){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=category
    button.setAttribute('aria-pressed',String(category===active))
    button.onclick=()=>{
      active=category
      for(const other of filters.children)other.setAttribute('aria-pressed',String(button===other))
      filter()
      list.scrollTop=0
    }
    filters.append(button)
  }
  query.oninput=()=>{filter();list.scrollTop=0}
  query.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Escape'&&query.value){
      e.preventDefault()
      query.value=''
      filter()
      list.scrollTop=0
    }
    if(e.key==='Enter'){
      e.preventDefault()
      list.querySelector('.saved:not([hidden]) button')?.click()
    }
  }
  function add(name,category,load,remove){
    const row=document.createElement('div'),button=document.createElement('button')
    row.className='saved'
    row.dataset.category=category
    row.dataset.search=searchable(category+' '+name)
    button.type='button'
    icon(button,symbols[category])
    button.append(document.createTextNode(name))
    button.onclick=load
    row.append(button)
    if(remove){
      const del=document.createElement('button')
      del.type='button'
      icon(del,'trash')
      del.title='删除预设'
      del.setAttribute('aria-label','删除预设 '+name)
      del.onclick=()=>{
        if(!remove())return
        const visible=Array.from(list.children).filter(el=>!el.hidden)
        const i=visible.indexOf(row)
        row.remove()
        filter()
        const next=visible[i+1]||visible[i-1]
        if(next)next.firstElementChild.focus()
        else query.focus()
      }
      row.append(del)
    }
    list.append(row)
  }
  return {add,form:menu.querySelector('form')}
}
