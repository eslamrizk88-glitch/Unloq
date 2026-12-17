import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {scryptSync,randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {seed} from './fixtures.js'
import {newSecret} from './security.js'
export const STAFF=['admin','finance','risk']
export const termsHash=terms=>createHash('sha256').update(typeof terms==='string'?terms:JSON.stringify(terms)).digest('hex')
export const DISCLOSURE='fee-99c-v1|commission-5pct-merchandise|before-tax|VA-only|returns-14d|participation-fee-no-customer-commission|tos-1.0'
export const token=()=>randomBytes(24).toString('hex')
export const uid=()=>randomBytes(10).toString('hex')
export const digest=s=>createHash('sha256').update(s).digest('hex')
export function hash(p,salt=uid()){
  return salt+':'+scryptSync(p,salt,64,{N:32768,maxmem:64*1024*1024}).toString('hex')
}
export function matches(pass,value){
  return timingSafeEqual(Buffer.from(hash(pass,value.split(':')[0])),Buffer.from(value))
}
// Adds columns introduced after the first release. Safe to run repeatedly.
function migrate(db){
  const columns=t=>db.prepare('PRAGMA table_info('+t+')').all().map(c=>c.name)
  const add={
    users:[['verified','INTEGER NOT NULL DEFAULT 0'],['mfa','TEXT'],['mfa_pending','TEXT'],['mfa_step','INTEGER NOT NULL DEFAULT -1'],['prefs',`TEXT NOT NULL DEFAULT '{"email":true}'`]],
    sessions:[['elevated','INTEGER NOT NULL DEFAULT 0'],['created','INTEGER NOT NULL DEFAULT 0']],
    orders:[['terms','TEXT'],['consent','INTEGER'],['fee','INTEGER NOT NULL DEFAULT 99']]
  }
  for(const [table,list] of Object.entries(add)){
    const have=columns(table)
    if(!have.length)continue
    for(const [name,def] of list)if(!have.includes(name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+def)
  }
}
export function connect(dir){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(dir,'market.sqlite'))
  const before=db.prepare('PRAGMA user_version').get().user_version
  migrate(db)
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  // Databases created before M1 keep working: existing accounts count as verified
  if(before===1)db.exec('UPDATE users SET verified=1')
  for(const k of ['audit','postings','offer_versions','outbox']){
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
    const accounts=roles.map(id=>[id,id+'@unloq.test',token().slice(0,20),STAFF.includes(id)?newSecret():'-'])
    const file=accounts.map(a=>a.join('  ')).join('\n')
    if(existsSync(filename)) throw Error('Use an empty data directory for a new database')
    const now=Date.now()
    for(const [id,email,p,mfa] of accounts){
      run('INSERT INTO users(id,email,pass,role,name,blocked,created,verified,mfa) VALUES(?,?,?,?,?,0,?,1,?)',id,email,hash(p),id.replace('2',''),id,now,mfa==='-'?null:mfa)
    }
    for(const [id,name] of [['merchant','Northline Supply'],['merchant2','Sonic West']]){
      run("INSERT INTO merchants VALUES(?,?,?,'approved','risk')",id,name,'FIXTURE')
    }
    const {deals,requests}=seed(now)
    for(const d of deals){
      const merchant=d.id==='desk'?'merchant':'merchant2'
      d.seller=one('SELECT company FROM merchants WHERE uid=?',merchant).company
      run('INSERT INTO deals(id,merchant,terms,deadline) VALUES(?,?,?,?)',d.id,merchant,JSON.stringify(d),d.end)
      run("INSERT INTO offer_versions(deal,version,merchant,seller,terms,hash,disclosure,region,approved_by,reason,ts) VALUES(?,1,?,?,?,?,?,'VA',NULL,'seed fixture',?)",d.id,merchant,d.seller,JSON.stringify(d),termsHash(d),DISCLOSURE,now)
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
