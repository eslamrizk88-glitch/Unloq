// Builds web/dist: the public/ app plus preview.js, which runs the real src/ server modules in the page.
import {build} from 'esbuild'
import {cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url)),root=here+'../',out=here+'dist/'
rmSync(out,{recursive:true,force:true});mkdirSync(out,{recursive:true})
const shim=f=>here+'shims/'+f
await build({
  entryPoints:[here+'preview.js'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,legalComments:'eof',
  outfile:out+'preview.js',
  alias:{'node:sqlite':shim('sqlite.js'),'node:fs':shim('fs.js'),'node:path':shim('path.js'),'node:crypto':shim('crypto.js'),fs:shim('empty.js'),path:shim('empty.js'),crypto:shim('empty.js')},
  inject:[shim('buffer.js')],
  define:{'process.env':'{}','import.meta.url':'"file:///preview/src/store.js"','import.meta.main':'false'},
  loader:{'.sql':'text'},
  logLevel:'warning'
})
for(const f of ['app.js','style.css','engine.js','fonts','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','desk.webp','desk.mp4','phone.webp','phone.mp4','speaker.webp','speaker.mp4'])cpSync(root+'public/'+f,out+f,{recursive:true})
let html=readFileSync(root+'public/index.html','utf8')
const css='<style>body{padding-bottom:64px}.demo-open{position:fixed;z-index:30;inset-inline-start:12px;bottom:calc(84px + env(safe-area-inset-bottom));min-height:44px;padding:0 16px;border:0;border-radius:999px;background:#b6ff00;color:#0b0c0e;font:700 14px/1 inherit;box-shadow:0 4px 18px rgba(0,0,0,.25)}@media(min-width:900px){.demo-open{bottom:20px}}.demo-panel{width:min(92vw,440px);border:0;border-radius:20px;padding:20px;background:#fff;color:#0b0c0e}.demo-panel::backdrop{background:rgba(11,12,14,.55)}.demo-panel h2{margin:0 0 6px;font-size:22px}.demo-panel p{margin:0 0 12px;font-size:14px;color:#3d4148}.demo-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid #e7e8ea}.demo-row small{display:block;color:#5b6068;font-size:13px}.demo-row button,.demo-actions button{min-height:44px;padding:0 16px;border-radius:999px;border:0;background:#0b0c0e;color:#fff;font:700 14px/1 inherit}.demo-actions{display:flex;gap:8px;justify-content:space-between;margin-top:8px}.demo-actions button:first-child{background:#fff;color:#0b0c0e;border:1px solid #0b0c0e}.demo-note{margin-top:12px!important}</style>'
html=html.replace('<link rel="manifest" href="app.webmanifest">','')
  .replace('<title>UNLOQ · Group shopping</title>','<title>UNLOQ · Group shopping</title><meta name="claude:search" content="Private test preview of UNLOQ, a bilingual Arabic and English group-buying marketplace. Visitors reserve free, see the group price drop as more people join, and pay only if they accept the final offer. Includes buyer, merchant, creator, admin, finance and risk workspaces in a charcoal, white and lime design.">'+css)
  .replace('<script src="engine.js" defer></script>','<script src="preview.js" defer></script><script src="engine.js" defer></script>')
if(!html.includes('preview.js'))throw Error('index.html anchors changed')
writeFileSync(out+'index.html',html)
console.log('Ready: web/dist')
