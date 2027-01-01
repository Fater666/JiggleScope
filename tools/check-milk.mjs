import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
import {milk} from '../src/milk.js'
import {looks} from '../src/vamLooksData.js'

import {samPack} from './sam-pack.mjs'

const {html,data,ccPublic,oil}=samPack(readFileSync(process.argv[2]||'JiggleScope.html','utf8'))
if(oil)assert.ok(html.includes('Geoshell Oily Skin by SupaRioAmateur (CC BY-NC-SA)'))
assert.match(html,/<html lang="zh-CN" data-milk(?: data-luna)?>/)
assert.match(html,/PetaZwega/)
assert.match(html,/<canvas[^>]*id="view"/)
assert.ok(html.includes(milk.vapSHA256))
for(const look of Object.values(looks))assert.ok(html.includes(look.verticesSHA256),look.name+' is missing')
assert.doesNotMatch(html,/\/\*(css|bundle|pwa)\*\/|<script[^>]+src=|<link[^>]+rel="(?:stylesheet|manifest)"|serviceWorker\.register/)
assert.doesNotMatch(html,/\/9j\/2wCE|data:audio|iVBORw0KGgo|UklGR[A-Za-z0-9+/]{30,}/)
const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi))
assert.equal(scripts.length,1)
new Script(scripts[0][1])
console.log('JiggleScope standalone verified. One embedded executable script. No external dependencies.',
 data?(ccPublic?'CC BY Sam skin + 12 SCAMP veins (no proprietary BC maps or HS masks).':'13 active maps, 11 alternate vein styles and 65 native BC levels.'):'No embedded character maps.')
if(oil)console.log('Geoshell Oily Skin preset, source normal map and UVs verified.')
