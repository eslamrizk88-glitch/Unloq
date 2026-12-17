import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {scryptSync,randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {seed} from './fixtures.js'
export const token=()=>randomBytes(24).toString('hex')
export const uid=()=>randomBytes(10).toString('hex')
export const digest=s=>createHash('sha256').update(s).digest('hex')
export function hash(p,salt=uid()){
  return salt+':'+scryptSync(p,salt,64,{N:32768,maxmem:64*1024*1024}).toString('hex')
}
export function matches(pass,value){
  return timingSafeEqual(Buffer.from(hash(pass,value.split(':')[0])),Buffer.from(value))
}
export function connect(dir){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(dir,'market.sqlite'))
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  for(const k of ['audit','postings']){
    for(const op of ['UPDATE','DELETE']) db.exec('CREATE TRIGGER IF NOT EXISTS protect_'+k+op+' BEFORE '+op+' ON '+k+" BEGIN SELECT RAISE(ABORT,'append only'); END")
  }
  const run=(q,...v)=>db.prepare(q).run(...v)
  const one=(q,...v)=>db.prepare(q).get(...v)
  const all=(q,...v)=>db.prepare(q).all(...v)
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE')
    try{const result=fn();db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  const roles=['buyer','buyer2','merchant','merchant2','creator','admin','finance','risk']
  if(!one('SELECT id FROM users LIMIT 1'))transaction(()=>{
    const filename=join(dir,'local-accounts.txt')
    const accounts=roles.map(id=>[id,id+'@unloq.test',token().slice(0,20)])
    const file=accounts.map(a=>a.join('  ')).join('\n')
    if(existsSync(filename)) throw Error('Use an empty data directory for a new database')
    const now=Date.now()
    for(const [id,email,p] of accounts){
      run('INSERT INTO users VALUES(?,?,?,?,?,0,?)',id,email,hash(p),id.replace('2',''),id,now)
    }
    for(const [id,name] of [['merchant','Northline Supply'],['merchant2','Sonic West']]){
      run("INSERT INTO merchants VALUES(?,?,?,'approved','risk')",id,name,'FIXTURE')
    }
    const {deals,requests}=seed(now)
    for(const d of deals){
      const merchant=d.id==='desk'?'merchant':'merchant2'
      d.seller=one('SELECT company FROM merchants WHERE uid=?',merchant).company
      run('INSERT INTO deals(id,merchant,terms,deadline) VALUES(?,?,?,?)',d.id,merchant,JSON.stringify(d),d.end)
    }
    for(const r of requests){
      const {bids,...data}=r
      run("INSERT INTO requests(id,owner,details) VALUES(?,NULL,?)",r.id,JSON.stringify(data))
      bids.forEach((b,i)=>run('INSERT INTO proposals VALUES(?,?,?,?)',uid(),r.id,i?'merchant2':'merchant',JSON.stringify({levels:[[b.min,b.price]],days:b.days,stock:b.stock})))
    }
    writeFileSync(filename,file+'\n',{mode:0o600,flag:'wx'})
  })
  return {db,one,all,run,transaction}
}
