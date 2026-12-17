import {instance} from '../tests/helpers.js'
import {strict as assert} from 'node:assert'
const {url,close}=await instance()
try{
 for(const route of ['/','/app.js','/engine.js','/style.css','/desk.webp','/phone.webp','/speaker.webp','/desk.mp4','/phone.mp4','/speaker.mp4']){
  const res=await fetch(url+route)
  assert.equal(res.status,200,route)
  assert.ok((await res.arrayBuffer()).byteLength>300)
 }
 const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json','x-unloq':'local'},body:JSON.stringify({action:'state'})})
 assert.equal(res.status,200)
 const state=await res.json()
 assert.equal(state.deals[0].quote.price,12599)
 assert.equal(state.user,null)
 console.log('Smoke OK · local HTTP, static files & anonymous catalog')
}finally{await close()}
