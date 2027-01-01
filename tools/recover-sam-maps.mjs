import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {dirname} from 'node:path'
import {samPack} from './sam-pack.mjs'
const input=process.argv[2]||'JiggleScope-Textures.html'
const {data,outfit,pasties,oil}=samPack(readFileSync(input,'utf8'))
if(!data)throw Error('Expected the matching Sam Textures study HTML')
function recover(path,content){
  mkdirSync(dirname(path),{recursive:true})
  if(!existsSync(path))writeFileSync(path,content,{flag:'wx'})
  else if(readFileSync(path,'utf8')!==content)throw Error('Another local cache exists at '+path)
  console.log('Verified and prepared '+path)
}
recover('.research/hs-skin/textures/maps.json',data)
if(outfit)recover('.research/aofie-outfit.json',outfit)
if(pasties)recover('.research/pasties.json',pasties)
if(oil)recover('.research/geoshell-oil.json',oil)
