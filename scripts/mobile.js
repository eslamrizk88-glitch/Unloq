import {cpSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
mkdirSync(root+'mobile/dist',{recursive:true})
for(const f of ['desk.webp','desk.mp4','speaker.webp','speaker.mp4','phone.webp','phone.mp4','app.webmanifest','engine.js','fonts','icon.svg'])cpSync(root+'public/'+f,root+'mobile/dist/'+f,{recursive:true})
console.log('Ready: mobile/dist')
