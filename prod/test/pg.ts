// Disposable PostgreSQL cluster for tests: temporary directory, loopback TCP, random port, deleted afterwards.
import {spawnSync,execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,chmodSync,writeFileSync,appendFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:net'
import pg from 'pg'
const bin=process.env.PG_BIN||'/usr/lib/postgresql/16/bin'
const asPg=(cmd:string,args:string[])=>{
  const root=process.getuid?.()===0
  const r=spawnSync(root?'runuser':join(bin,cmd),root?['-u','postgres','--',join(bin,cmd),...args]:args,{encoding:'utf8'})
  if(r.status!==0)throw Error(cmd+' failed: '+r.stderr)
  return r.stdout
}
const client=(cmd:string,args:string[],password:string)=>{
  const r=spawnSync(join(bin,cmd),args,{encoding:'utf8',env:{...process.env,PGPASSWORD:password}})
  if(r.status!==0)throw Error(cmd+' failed: '+r.stderr)
}
const freePort=()=>new Promise<number>(res=>{const s=createServer().listen(0,'127.0.0.1',()=>{const p=(s.address() as {port:number}).port;s.close(()=>res(p))})})
export async function cluster(){
  const dir=mkdtempSync(join(tmpdir(),'unloq-pg-'));chmodSync(dir,0o777)
  const data=join(dir,'data'),port=await freePort()
  const superPass=randomBytes(12).toString('hex'),appPass=randomBytes(12).toString('hex')
  const pw=join(dir,'pw');writeFileSync(pw,superPass);chmodSync(pw,0o644)
  if(process.getuid?.()===0)execFileSync('chown',['postgres',dir])
  asPg('initdb',['-D',data,'-U','unloq_owner','--pwfile='+pw,'-A','scram-sha-256','--no-instructions'])
  if(process.getuid?.()===0)execFileSync('chmod',['a+w',join(data,'postgresql.conf')])
  appendFileSync(join(data,'postgresql.conf'),"\nlisten_addresses='127.0.0.1'\nport="+port+"\nunix_socket_directories='"+dir+"'\nfsync=off\n")
  const start=()=>asPg('pg_ctl',['-D',data,'-l',join(dir,'log'),'-w','start'])
  start()
  const url=(user:string,pass:string,db='postgres')=>'postgres://'+user+':'+pass+'@127.0.0.1:'+port+'/'+db
  const admin=new pg.Client({connectionString:url('unloq_owner',superPass)});await admin.connect()
  await admin.query('CREATE DATABASE unloq_test')
  await admin.end()
  return {
    owner:url('unloq_owner',superPass,'unloq_test'),
    ownerFor:(db:string)=>url('unloq_owner',superPass,db),
    appUrl:url('unloq_web',appPass,'unloq_test'),
    appPass,port,dir,
    restart:(mode='immediate')=>{asPg('pg_ctl',['-D',data,'-m',mode,'-w','restart','-l',join(dir,'log')])},
    dump:(db:string,file:string)=>client('pg_dump',['-h','127.0.0.1','-p',String(port),'-U','unloq_owner','-Fc','-f',file,db],superPass),
    restore:(db:string,file:string)=>client('pg_restore',['-h','127.0.0.1','-p',String(port),'-U','unloq_owner','-d',db,file],superPass),
    stop(){try{asPg('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}finally{rmSync(dir,{recursive:true,force:true})}}
  }
}
