// Genesis2Female front midline, in connected polygon order from the lower
// sternum to the upper chest. The same material points are shared by every
// figure. Their posed X values need not be exactly zero on asymmetric morphs.
const sternum=[10820,10821,10822,10823,10825,10824,7217,2593,2595,2599,2060,2588,2420,2585,2061]

export function chestInspection(source,rest){
  for(const [k,id] of sternum.entries()){
    if(!source.adjacent[id]||(k&&!source.adjacent[id].includes(sternum[k-1])))
      throw Error('Unexpected native sternum topology at '+id)
  }
  // Membership comes from the original soft sets, never the current sign
  // of X. Exclude the continuous bridge between the two independent patches.
  const sides=new Map()
  for(const set of source.sets)for(const id of [set.target,set.anchor,...set.influence]){
    if(sides.has(id)&&sides.get(id)!==set.side)throw Error('Conflicting material side at '+id)
    sides.set(id,set.side)
  }
  if(sides.size!==486||sternum.some(id=>sides.has(id)))throw Error('Unexpected native soft regions')
  const metrics={sternumDriftCm:0,controlAcross:0,displayAcross:0,furthestAcrossCm:0}
  function observe(x,display=false){
    if(!display){
      // Only the solver surface is constrained. The display pass blends
      // neighbouring vertices and is checked independently for intersections.
      for(const id of sternum){
        const i=3*id,d=Math.hypot(x[i]-rest[i],x[i+1]-rest[i+1],x[i+2]-rest[i+2])
        if(!Number.isFinite(d))throw Error('Invalid sternum coordinate at '+id)
        metrics.sternumDriftCm=Math.max(metrics.sternumDriftCm,d)
      }
    }
    let across=0
    for(const [id,side] of sides){
      const d=-side*x[3*id]
      if(d>0){
        across++
        metrics.furthestAcrossCm=Math.max(metrics.furthestAcrossCm,d)
      }
    }
    const key=display?'displayAcross':'controlAcross'
    metrics[key]=Math.max(metrics[key],across)
  }
  return {metrics,observe}
}
