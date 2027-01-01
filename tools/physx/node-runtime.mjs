// Run the browser build in a private context with the local wasm bytes.
// No DOM, network or access to user files inside the test environment.
import {readFileSync as read} from 'node:fs'
import {runInNewContext} from 'node:vm'
const base=new URL('node_modules/physx-js-webidl/physx-js-webidl.',import.meta.url).href
export async function testRuntime(){
 const source=read(new URL(base+'mjs'),'utf8').replaceAll('import.meta.url',JSON.stringify(base+'mjs')).replace('export default PhysX;','PhysX')
 const context={window:{},console,TextDecoder,TextEncoder,performance,setTimeout,clearTimeout,URL,WebAssembly,crypto:globalThis.crypto,Uint8Array,ArrayBuffer}
 const factory=runInNewContext(source,context,{filename:'physx-js-webidl.mjs'})
 return factory({wasmBinary:read(new URL(base+'wasm'))})
}
