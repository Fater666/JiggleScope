import {scaleSurface} from './sizeProfile.js'
import {AOFIE_Y} from './aofieBinding.js'

const cache=new WeakMap()
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

// Work on welded edges only. Two nearby folds may be far apart on this graph.
// Exclude stationary skin and never route a path through the opposite side.
function surfaceGraph({rest,neutral=rest,attach,indices}){
  const graph=new Array(attach.length)
  const fixed=new Map()
  for(let i=0;i<attach.length;i++)if(attach[i]>0)graph[i]=[]
  for(let f=0;f<indices.length;f+=3)for(let k=0;k<3;k++){
    const a=indices[f+k],b=indices[f+(k+1)%3]
    if(!graph[a]&&!graph[b])continue
    const x=3*a,y=3*b
    const d=Math.hypot(rest[x]-rest[y],rest[x+1]-rest[y+1],rest[x+2]-rest[y+2])
    if(!graph[a]||!graph[b]){
      const v=graph[a]?a:b
      fixed.set(v,Math.min(d,fixed.get(v)??Infinity))
      continue
    }
    if(neutral[x]*neutral[y]<=0)continue
    const row=graph[a]
    let j=0
    while(j<row.length&&row[j]!==b)j+=2
    if(j<row.length)continue
    row.push(b,d)
    graph[b].push(a,d)
  }
  const boundary=paths(graph)
  boundary.run([...fixed.keys()],Infinity,fixed)
  return {graph,toFixed:boundary.distance}
}

// Label-correcting shortest paths. Reuse the work arrays for each source.
// The Voronoi pass starts at actual targets. The skin pass also starts at the
// vertices explicitly assigned to that source by the original soft set.
function paths(graph){
  const distance=new Float64Array(graph.length).fill(Infinity)
  const owner=new Int32Array(graph.length)
  const queued=new Uint8Array(graph.length)
  const queue=[],visited=[]
  function visit(id,source,d){
    if(!graph[id]||d>=distance[id])return
    if(distance[id]===Infinity)visited.push(id)
    distance[id]=d
    owner[id]=source
    if(!queued[id]){
      queued[id]=1
      queue.push(id)
    }
  }
  function run(seeds,limit=Infinity,costs){
    for(const v of visited)distance[v]=Infinity
    visited.length=queue.length=0
    seeds.forEach((v,i)=>visit(v,i,costs?.get(v)??0))
    for(let i=0;i<queue.length;i++){
      const v=queue[i],edges=graph[v]
      queued[v]=0
      for(let j=0;j<edges.length;j+=2){
        const d=distance[v]+edges[j+1]
        if(d<=limit)visit(edges[j],owner[v],d)
      }
    }
    return visited
  }
  return {distance,owner,run}
}

function adjacent(graph,sets,search){
  const {owner}=search,n=sets.length
  const ids=search.run(sets.map(s=>s.target))
  const pairs=[],seen=new Set()
  for(const i of ids){
    const row=graph[i],a=owner[i]
    for(let k=0;k<row.length;k+=2){
      const b=owner[row[k]],key=a*n+b
      if(a>=b||seen.has(key))continue
      seen.add(key)
      pairs.push([a,b])
    }
  }
  return pairs
}

function packing(){
  return {ids:[],starts:[0],influence:[],coeff:[]}
}
function packed({ids,starts,influence,coeff}){
  return {ids:Uint32Array.from(ids),starts:Uint32Array.from(starts),
    influence:Uint16Array.from(influence),coeff:Float32Array.from(coeff)}
}

function bindSide(asset,sets,{graph,toFixed}){
  const search=paths(graph),neighbors=adjacent(graph,sets,search)
  const {rest,neutral=rest,attach}=asset,rows=new Array(attach.length)
  const radius=8 // cm, wider than the imported attachment band
  let midline=Infinity
  sets.forEach((set,index)=>{
    const seeds=[set.target,...set.influence]
    if(set.autoInfluenceAnchor)seeds.push(set.anchor)
    for(const v of seeds)midline=Math.min(midline,Math.abs(neutral[v*3]))
    for(const v of search.run(seeds,radius)){
      const row=rows[v]??=[]
      row.push({index,d:search.distance[v]})
    }
  })
  const skin=packing(),ordinal=new Int32Array(attach.length).fill(-1)
  for(let i=0;i<rows.length;i++){
    const row=rows[i]
    if(!row)continue
    ordinal[i]=skin.ids.length
    skin.ids.push(3*i)
    row.sort((a,b)=>a.d-b.d)
    if(row[0].d===0){
      skin.influence.push(3*row[0].index)
      skin.coeff.push(1)
    }else{
      // Modified Shepard interpolation. The nearest node's contribution
      // tends to one with zero slope at each target. Fade the remaining
      // motion into the baked support mask and pin the sternum between sides.
      const end=Math.min(8,row.length),r=row[end]?.d??radius
      // Use the distance to the actual fixed boundary, even where the
      // outermost targets are very close to a stationary strip.
      const fade=smooth(row[0].d/(row[0].d+toFixed[i]))
      const scale=(1-(1-attach[i])*fade)*smooth(Math.abs(neutral[3*i])/midline)*(asset.freedom?.[i]??1)
      const start=skin.coeff.length
      let sum=0
      for(let j=0;j<end;j++){
        const {index,d}=row[j],w=((1-(d/r)**2)/d)**2
        if(w>0){
          skin.influence.push(3*index)
          skin.coeff.push(w)
          sum+=w
        }
      }
      for(let j=start;j<skin.coeff.length;j++)skin.coeff[j]*=scale/sum
    }
    skin.starts.push(skin.coeff.length)
  }
  const anchors=packing()
  for(const {anchor} of sets){
    anchors.ids.push(3*anchor)
    const k=ordinal[anchor]
    if(k>=0)for(let j=skin.starts[k];j<skin.starts[k+1];j++){
      anchors.influence.push(skin.influence[j])
      anchors.coeff.push(skin.coeff[j])
    }
    anchors.starts.push(anchors.coeff.length)
  }
  return {sets,neighbors,anchors:packed(anchors),binding:packed(skin)}
}

function sideFor(asset,sets){
  let entry=cache.get(asset)
  if(!entry){
    entry={...surfaceGraph(asset),sides:new Map()}
    cache.set(asset,entry)
  }
  const side=sets[0].side
  let data=entry.sides.get(side)
  if(!data||data.sets.length!==sets.length||!sets.every((s,i)=>data.sets[i]===s)){
    data=bindSide(asset,sets,entry)
    entry.sides.set(side,data)
  }
  return data
}

// Both offsets in the CSR arrays are XYZ offsets. Neighbor pairs instead
// use the local, zero-based ordinal in sets, independent of the other side.
export const vamAnchorBindings=(asset,sets)=>sideFor(asset,sets).anchors
export const vamNeighbors=(asset,sets)=>sideFor(asset,sets).neighbors
export const vamSkinBinding=(asset,sets)=>sideFor(asset,sets).binding

export function prepareVamSurface(asset,bodies,p){
  const positions=(bodies[0]?.px?asset.physxRest:asset.rest).slice()
  for(let i=1;i<positions.length;i+=3)positions[i]+=AOFIE_Y
  if(!asset.native)scaleSurface(positions,bodies[0].form?.growth)
  const bindings=bodies.map(body=>body.px?.write??sideFor(asset,body.sets).binding)
  return {positions,faces:asset.indices,bindings}
}
