// Stable, small keys are used by presets, the resize worker and comparison.
// Do not bundle the compressed character geometry into the resize worker.
export const stockFigures={
  victoria:'Victoria', danika:'Danika', lorraine:'Lorraine', gia:'Gia',
  olympia:'Olympia', stephanie:'Stephanie', adrianna:'Adrianna', norma:'Norma'
}
const milkEdition=typeof MILK_EDITION!=='undefined'&&MILK_EDITION
export const torsoFigures={sam:'Sam',luna:'Luna',redux:'Sam REDUX'}
export const isTorsoOnly=key=>Object.hasOwn(torsoFigures,key)
export const isStock=key=>Object.hasOwn(stockFigures,key)
export const isCharacter=key=>key==='aofie'||isStock(key)||isTorsoOnly(key)
export const characterNames=milkEdition
  ?{...torsoFigures,aofie:'Aofie V2',...stockFigures}
  :{...stockFigures,aofie:'Aofie V2'}
export const figureKeys=Object.keys(characterNames)
const fullKeys=figureKeys.filter(key=>!isTorsoOnly(key))
export function adjacentFigure(key,direction,full=false){
  const keys=full?fullKeys:figureKeys
  const i=keys.indexOf(key)
  if(i===-1)return direction>0?keys[0]:'aofie'
  return keys[(i+direction+keys.length)%keys.length]
}
export function referenceFigure(key){
  if(key==='luna'||key==='redux')return 'sam'
  return key==='aofie'?'victoria':'aofie'
}
