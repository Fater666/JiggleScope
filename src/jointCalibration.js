// Genesis2Female landmarks for comparing the offline rig with the local
// Naturalis 93 calibration. Pairs use native vertex IDs (anatomical left,
// right), grouped by their role in the VaM Person soft sets.
const landmarks=[
  // A targets
  [8935,19601],[8926,19592],[8928,19594],[8930,19596],[8925,19591],
  [8948,19614],[8947,19613],[8946,19612],[8945,19611],[8941,19607],
  [8943,19609],[8942,19608],[8939,19605],[8933,19599],[8934,19600],
  // A anchors
  [8917,19583],[8922,19588],[8924,19590],[8909,19575],[8908,19574],
  [8904,19570],[8902,19568],[8905,19571],[8915,19581],[8911,19577],
  [8949,19615],[8951,19617],[8952,19618],[8959,19625],[8970,19636],
  [8969,19635],[8954,19620],
  // Three B targets, a C influence, and the D anchor (also a C influence)
  [2403,13233],[2411,13241],[2592,13410],[7208,17915],[7197,17904]
]

// Fit an axis-aligned ellipsoid to the sampled spans in the chest frame.
// Coordinates are centimetres. The three diameters give pi*X*Y*Z/6 cm^3.
function sideLitres(points,column){
  let product=1
  for(let axis=0;axis<3;axis++){
    let lo=Infinity,hi=-Infinity
    for(const pair of landmarks){
      const value=points[3*pair[column]+axis]
      if(!Number.isFinite(value))throw Error('Missing Genesis landmark '+pair[column])
      lo=Math.min(lo,value)
      hi=Math.max(hi,value)
    }
    product*=hi-lo
  }
  return product*Math.PI/6000
}

// Use the uncorrected morph, before contact, animation, clothing or rendering.
// Both primary joints share a mass calibrated from the mean single-side volume.
// This is a simulation parameter, independent of the individual surface masses.
export function jointCalibration(asset){
  const leftLitres=sideLitres(asset.original,0)
  const rightLitres=sideLitres(asset.original,1)
  const volumeLitres=(leftLitres+rightLitres)*.5
  const min=.15,max=3
  const massKg=Math.min(max,Math.max(min,(volumeLitres*.614)**1.29))
  return {volumeLitres,massKg,normalizedMass:(massKg-min)/(max-min),leftLitres,rightLitres}
}
