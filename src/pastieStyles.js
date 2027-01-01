// Separate the VaM choices from the lab's procedural shapes. Keep the
// texture payload out of initial setup and out of the resize worker.
export const korisakiStyles={
  kWhiteFull:'Large Round · White',kToneFull:'Large Round · Skin',
  kWhiteSmall:'Small Round · White',kToneSmall:'Small Round · Skin',
  kBlackHeart:'Heart · Black',kBlueHeart:'Heart · Blue',kPinkHeart:'Heart · Pink',
  kRedHeart:'Heart · Red',kWhiteHeart:'Heart · White',kToneHeart:'Heart · Skin',
  kStar:'Star',kHardX:'Sharp X',kSoftX:'Rounded X',
  kEdgeBlack:'Thick Edge · Black',kEdgeBlue:'Thick Edge · Blue',kEdgeRed:'Thick Edge · Red',kEdgeWhite:'Thick Edge · White'
}
export const hasPasties=!!globalThis.jiggleMaps?.pasties
export const isKorisaki=key=>Object.hasOwn(korisakiStyles,key)
let pack
export function pastiesPack(){
  return pack??=JSON.parse(globalThis.jiggleMaps.pasties.textContent)
}
export function pastiePreset(key){
  if(hasPasties&&isKorisaki(key))return pastiesPack().presets.find(p=>p.key===key)
}
