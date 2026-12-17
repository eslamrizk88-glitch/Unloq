import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {createApp} from '../server.js'
import {totp} from '../src/security.js'
// Next unused one-time code for a staff fixture (codes cannot be replayed)
export const code=(secret,offset=0)=>totp(secret,Date.now()+offset*30000)
export async function instance(){
 const dir=mkdtempSync(join(tmpdir(),'unloq-test-'))
 const server=createApp(dir).listen(0,'127.0.0.1')
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 const credentials={}
 for(const line of readFileSync(join(dir,'local-accounts.txt'),'utf8').trim().split('\n')){
  const [id,email,password,mfa]=line.split('  ')
  credentials[id]={email,password,...(mfa!=='-'&&{mfa})}
 }
 const close=async()=>{server.close();server.closeAllConnections();await once(server,'close');rmSync(dir,{recursive:true,force:true})}
 return {dir,url,credentials,close}
}
