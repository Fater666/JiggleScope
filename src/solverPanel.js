// The learning view reports actual state of this pane. It never mutates the
// preset or feeds the measured volume back into the reference simulation.
export function solverPanel(scene,p,change,sync){
  const root=document.createElement('section')
  root.id='solverPanel'
  root.innerHTML=`<div class="row"><label class="select mode"><select id="engine" aria-label="Solver"><option value="physx">VaM Native · PhysX</option><option value="lab">Volume-Preserving</option></select></label>
    <button id="compareSolvers" type="button" class="box" title="Compare the same figure, settings, and motion on the other solver">Compare</button></div>
    <details id="solverInfo"><summary>How the two solvers differ</summary>
      <div class="sample"><strong>Left primary joint</strong><output id="jointSample"></output>
      <strong>Front-press weight</strong><output id="impactSample"></output>
      <strong>Back-force total</strong><output id="forceSample"></output></div>
      <p><b>Primary Joint</b> — The VaM path uses two 6-DOF joints locked laterally and vertically, moving in/out while restoring toward target angles. The volume-preserving solver uses custom angular and travel equations.</p>
      <p><b>Soft Body</b> — 222 kinematic targets each pull a zero-gravity rigid body connected by 24 springs. The volume-preserving solver adds shear and volume constraints along the mesh.</p>
      <p><b>Back Force</b> — Removes per-axis XYZ thresholds, sums per slot, and clamps total force. The volume-preserving solver mainly feeds back during presses or grabs.</p>
      <p><b>Surface</b> — After tri-axis skinning, 486 vertices are written back directly. The volume-preserving solver also propagates across neighbors and prevents folding. Toggle "Show Nodes" to inspect both.</p>
      <p><b>Readouts</b> — Width is the average lateral span across both sides; volume is normalized to each static rest mesh. PhysX only measures and never forces volume preservation.</p>
      <p>Runs PhysX 5.12 in the browser. Sam, Luna, and Sam REDUX use their own joint centers while sharing VaM bone axes and skin weights. Cloth follows the surface; hand and chest-wall contact differ from VaM, and fast motion may clip.</p>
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
    for(const key of ['joint','impact','force'])write(key,'Replay')
    return
  }
  const value=b.joint.state[2]
  write('joint',value.toFixed(2)+' cm')
  write('impact',b.native?.figure==='sam'?(b.native.samImprint?'Saved':b.impact.toFixed(3)):'—')
  write('force',px?px.force.length().toFixed(2)+' N':'Custom feedback')
}
