// Separate the VaM choices from the lab's procedural shapes. Keep the
// texture payload out of initial setup and out of the resize worker.
export const korisakiStyles={
  kWhiteFull:'大圆 · 白',kToneFull:'大圆 · 肤色',
  kWhiteSmall:'小圆 · 白',kToneSmall:'小圆 · 肤色',
  kBlackHeart:'心形 · 黑',kBlueHeart:'心形 · 蓝',kPinkHeart:'心形 · 粉',
  kRedHeart:'心形 · 红',kWhiteHeart:'心形 · 白',kToneHeart:'心形 · 肤色',
  kStar:'星形',kHardX:'直角 X',kSoftX:'圆角 X',
  kEdgeBlack:'厚边 · 黑',kEdgeBlue:'厚边 · 蓝',kEdgeRed:'厚边 · 红',kEdgeWhite:'厚边 · 白'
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
