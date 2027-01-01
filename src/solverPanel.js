// The learning view reports actual state of this pane. It never mutates the
// preset or feeds the measured volume back into the reference simulation.
export function solverPanel(scene,p,change,sync){
  const root=document.createElement('section')
  root.id='solverPanel'
  root.innerHTML=`<div class="row"><label class="select mode"><select id="engine" aria-label="求解器"><option value="physx">VaM 机制 · PhysX</option><option value="lab">现版 · 体积保持</option></select></label>
    <button id="compareSolvers" type="button" class="box" title="同一人物、参数和动作，切换另一套求解器">同人对比</button></div>
    <details id="solverInfo"><summary>两种算法的区别</summary>
      <div class="sample"><strong>左侧主关节</strong><output id="jointSample"></output>
      <strong>前压权重</strong><output id="impactSample"></output>
      <strong>回传合力</strong><output id="forceSample"></output></div>
      <p><b>主关节</b>　VaM 路径用 2 个六自由度关节，横向与纵向锁定，前后移动并向目标角回正。体积保持版用自定义角度与行程方程。</p>
      <p><b>软体</b>　222 个运动学目标各牵引一个无重力刚体，另有 24 条弹簧连接。体积保持版沿网格增加剪切和体积约束。</p>
      <p><b>反作用</b>　按 XYZ 逐轴去除阈值，分槽合计后限制力的大小。体积保持版主要在按压或抓取时才回传。</p>
      <p><b>表面</b>　三轴蒙皮后，直接回写 486 个顶点。体积保持版还会按邻接传播、限制翻折。两边可用“显示节点”核对。</p>
      <p><b>读数</b>　宽度取两侧各自横向跨度的平均值，体积按各自静态网格归一化估算。PhysX 路径只测量，不强制保持体积。</p>
      <p>浏览器使用 PhysX 5.12。Sam、Luna 和 Sam REDUX 使用各自的关节中心，共用 VaM 骨轴和蒙皮权重。布料跟随表面，手部和胸壁接触与 VaM 有差异。快速运动时可能出现穿插。</p>
    </details>`
  scene.prepend(root)
  const el=root.querySelector('#engine')
  el.oninput=e=>{
    e.stopPropagation()
    if(change('engine',el.value))p.engine=el.value
    sync()
  }
  root.querySelector('#compareSolvers').hidden=document.body.classList.contains('peer')
  return ()=>{el.value=p.engine}
}

export function reportSolver(bodies,view,replay){
  const b=bodies[1],px=b?.px
  if(!b?.joint||!document.getElementById('solverInfo')?.open)return
  const o=key=>document.getElementById(key+'Sample')
  const write=(key,t)=>{if(o(key).textContent!==t)o(key).textContent=t}
  if(replay){
    for(const key of ['joint','impact','force'])write(key,'回放中')
    return
  }
  const value=b.joint.state[2]
  write('joint',value.toFixed(2)+' cm')
  write('impact',b.native?.figure==='sam'?(b.native.samImprint?'存档值':b.impact.toFixed(3)):'—')
  write('force',px?px.force.length().toFixed(2)+' N':'自定义反馈')
}
