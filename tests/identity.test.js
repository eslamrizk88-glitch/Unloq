import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {connect,digest,hash} from '../src/store.js'
import {market} from '../src/market.js'
import {identity} from '../src/identity.js'
import {hotp,totp,checkTotp,base32,STEP,ELEVATION} from '../src/security.js'
import {DAY} from '../src/rules.js'
import {instance,code} from './helpers.js'

function sandbox(t){
 const dir=mkdtempSync(join(tmpdir(),'unloq-m1-')),store=connect(dir)
 t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true})})
 let time=Date.now()
 const clock=()=>time
 const id=identity(store,dir,clock),m=market(store,clock,id.mail)
 const res={setHeader(){}}
 const user=k=>store.one('SELECT * FROM users WHERE id=?',k)
 return {store,id,m,res,user,clock,advance:ms=>{time+=ms},dir}
}
const mailToken=(store,uid)=>store.one('SELECT body FROM outbox WHERE uid=? ORDER BY id DESC LIMIT 1',uid).body.match(/[0-9a-f]{48}/)[0]

test('TOTP matches RFC 6238 vector, tolerates one step of skew, refuses replay',()=>{
 const secret=base32(Buffer.from('12345678901234567890'))
 assert.equal(hotp(secret,1),'287082') // RFC 6238 T=59s, 6-digit truncation of 94287082
 const now=1_700_000_000_000
 assert.notEqual(checkTotp(secret,totp(secret,now-STEP),now),null)
 assert.notEqual(checkTotp(secret,totp(secret,now+STEP),now),null)
 assert.equal(checkTotp(secret,totp(secret,now-3*STEP),now),null)
 const step=checkTotp(secret,totp(secret,now),now)
 assert.equal(checkTotp(secret,totp(secret,now),now,step),null)
 for(const bad of ['12345','abcdef',123456,null,'1234567'])assert.equal(checkTotp(secret,bad,now),null)
})

test('signup needs a verified email before reserving; tokens are hashed, single use and expire',t=>{
 const {store,id,m,res,advance}=sandbox(t)
 const {user}=id.anonymous('signup',{email:'New@Unloq.test',password:'long-test-password',name:'T'},res,'',null)
 assert.equal(user.verified,0)
 assert.throws(()=>id.anonymous('signup',{email:'new@unloq.test',password:'another-password',name:'D'},res,'',null),/EXISTS/)
 assert.throws(()=>m.act(user,'reserve',{id:'desk',region:'VA',cap:12599}),/VERIFY/)
 const first=mailToken(store,user.id)
 assert.equal(store.one('SELECT COUNT(*) n FROM tokens WHERE digest=?',first).n,0,'raw token never stored')
 id.signedIn(user,'resend',{},'')
 assert.throws(()=>id.anonymous('confirm',{token:first},res,'',user),/TOKEN/,'resend invalidates older token')
 const second=mailToken(store,user.id)
 advance(DAY+1)
 assert.throws(()=>id.anonymous('confirm',{token:second},res,'',user),/TOKEN/,'expired')
 id.signedIn(user,'resend',{},'')
 const third=mailToken(store,user.id)
 const other=store.one("SELECT * FROM users WHERE id='buyer2'")
 assert.throws(()=>id.anonymous('confirm',{token:third},res,'',other),/TOKEN/,'token belongs to another account')
})

test('recovery answers the same for unknown emails and revokes every session on reset',t=>{
 const {store,id,res,advance}=sandbox(t)
 assert.deepEqual(id.anonymous('recover',{email:'nobody@unloq.test'},res,'',null).result,{sent:true})
 assert.equal(store.one('SELECT COUNT(*) n FROM outbox').n,0)
 for(const s of ['a','b'])store.run("INSERT INTO sessions(digest,uid,expires) VALUES(?,'buyer',?)",digest(s),Date.now()+DAY)
 id.anonymous('recover',{email:'BUYER@unloq.test'},res,'',null)
 const raw=mailToken(store,'buyer')
 assert.throws(()=>id.anonymous('reset',{token:raw,password:'short'},res,'',null),/LOGIN/)
 id.anonymous('reset',{token:raw,password:'brand-new-password'},res,'',null)
 assert.equal(store.one("SELECT COUNT(*) n FROM sessions WHERE uid='buyer'").n,0)
 assert.throws(()=>id.anonymous('reset',{token:raw,password:'brand-new-password'},res,'',null),/TOKEN/)
 id.anonymous('recover',{email:'buyer@unloq.test'},res,'',null)
 const late=mailToken(store,'buyer');advance(3600001)
 assert.throws(()=>id.anonymous('reset',{token:late,password:'brand-new-password'},res,'',null),/TOKEN/)
 assert.equal(id.anonymous('login',{email:'buyer@unloq.test',password:'brand-new-password'},res,'',null).user.id,'buyer')
})

test('staff need enrollment, password plus code, and the window expires',t=>{
 const {store,id,user,advance,clock}=sandbox(t)
 store.run("INSERT INTO sessions(digest,uid,expires) VALUES('s','admin',?)",clock()+DAY)
 assert.throws(()=>id.guard(user('admin'),'close','s'),/REAUTH/)
 assert.doesNotThrow(()=>id.guard(user('admin'),'state','s'))
 assert.doesNotThrow(()=>id.guard(user('buyer'),'reserve','s'))
 const secret=user('admin').mfa
 assert.throws(()=>id.signedIn(user('admin'),'elevate',{password:'wrong-password-x',code:totp(secret,clock())},'s'),/MFA_CODE/)
 // Use a known synthetic password instead of reading the private fixture file
 const pass='known-test-password'
 store.run("UPDATE users SET pass=? WHERE id='admin'",hash(pass))
 id.signedIn(user('admin'),'elevate',{password:pass,code:totp(secret,clock())},'s')
 assert.doesNotThrow(()=>id.guard(user('admin'),'close','s'))
 assert.throws(()=>id.signedIn(user('admin'),'elevate',{password:pass,code:totp(secret,clock())},'s'),/MFA_CODE/,'replay')
 advance(ELEVATION+1)
 assert.throws(()=>id.guard(user('admin'),'close','s'),/REAUTH/)
 // A staff account created without MFA (e.g. migrated) must enroll first
 store.run("UPDATE users SET mfa=NULL WHERE id='finance'")
 store.run("INSERT INTO sessions(digest,uid,expires) VALUES('f','finance',?)",clock()+DAY)
 assert.throws(()=>id.guard(user('finance'),'settle','f'),/MFA_SETUP/)
 assert.throws(()=>id.signedIn(user('buyer'),'mfaSetup',{},'s'),/FORBIDDEN/)
 const {secret:fresh}=id.signedIn(user('finance'),'mfaSetup',{},'f')
 assert.throws(()=>id.signedIn(user('finance'),'mfaConfirm',{code:'000000'},'f'),/MFA_CODE/)
 id.signedIn(user('finance'),'mfaConfirm',{code:totp(fresh,clock())},'f')
 assert.doesNotThrow(()=>id.guard(user('finance'),'settle','f'))
 assert.equal(user('finance').mfa_pending,null)
})
test('offer evidence is append-only; payment records consent to the exact terms hash',t=>{
 const {store,m,user}=sandbox(t)
 const v=store.one("SELECT * FROM offer_versions WHERE deal='desk'")
 assert.equal(v.version,1);assert.match(v.disclosure,/fee-99c/)
 assert.throws(()=>store.run("UPDATE offer_versions SET terms='{}'"),/append only/)
 assert.throws(()=>store.run('DELETE FROM offer_versions'),/append only/)
 const buyer=user('buyer')
 m.act(buyer,'reserve',{id:'desk',region:'VA',cap:12599})
 m.act(user('admin'),'close',{id:'desk'})
 const deal=m.snapshot(buyer).deals[0]
 assert.equal(deal.terms,v.hash)
 assert.throws(()=>m.act(buyer,'pay',{id:'desk',total:deal.lock.price,currency:'USD',confirm:true,terms:'f'.repeat(64)}),/TERMS/)
 const {id}=m.act(buyer,'pay',{id:'desk',total:deal.lock.price,currency:'USD',confirm:true,terms:deal.terms})
 const o=store.one('SELECT terms,consent FROM orders WHERE id=?',id)
 assert.equal(o.terms,v.hash);assert.ok(o.consent>0)
 // Merchant view never contains another buyer's cap
 assert.doesNotMatch(JSON.stringify(m.snapshot(user('merchant'))),/12599,"ts"|"cap":12599/)
 assert.equal(m.snapshot(user('merchant')).deals[0].cap,null)
})

test('approved request records who approved it and why',t=>{
 const {store,m,user}=sandbox(t)
 const {id}=m.act(user('buyer'),'request',{title:'Lamp',spec:'LED',target:9000,days:10})
 m.act(user('admin'),'simulateInterest',{id})
 m.act(user('merchant'),'bid',{id,levels:[[1,8500]],days:4,stock:20})
 const bid=m.snapshot(user('admin')).requests.find(r=>r.id===id).bids[0].id
 const out=m.act(user('admin'),'approve',{id,bid,reason:'Best fit'})
 const v=store.one('SELECT * FROM offer_versions WHERE deal=?',out.id)
 assert.equal(v.approved_by,'admin');assert.equal(v.reason,'Best fit');assert.equal(v.merchant,'merchant')
})

test('email notice preference, data export and reviewed erasure',t=>{
 const {store,m,user}=sandbox(t)
 m.act(user('buyer'),'prefs',{email:false})
 m.act(user('buyer2'),'reserve',{id:'desk',region:'VA',cap:12599})
 m.act(user('buyer'),'reserve',{id:'desk',region:'VA',cap:12599})
 m.act(user('admin'),'close',{id:'desk'})
 assert.equal(store.one("SELECT COUNT(*) n FROM outbox WHERE uid='buyer' AND kind='notice'").n,0)
 assert.equal(store.one("SELECT COUNT(*) n FROM outbox WHERE uid='buyer2' AND kind='notice'").n,1)
 assert.equal(store.one("SELECT COUNT(*) n FROM notes WHERE uid='buyer'").n,2,'in-app notice still kept')
 const data=m.act(user('buyer'),'export',{}).export
 assert.equal(data.account.email,'buyer@unloq.test');assert.equal(data.account.pass,undefined)
 assert.ok(data.reservations.every(r=>!('uid' in r)))
 assert.doesNotMatch(JSON.stringify(data),/buyer2/)
 // Erasure is reviewed by risk; open orders block it; financial records remain
 const desk=m.snapshot(user('buyer')).deals[0]
 m.act(user('buyer'),'pay',{id:'desk',total:desk.lock.price,currency:'USD',confirm:true,terms:desk.terms})
 m.act(user('buyer'),'erase',{})
 assert.throws(()=>m.act(user('buyer'),'erase',{}),/EXISTS/)
 assert.throws(()=>m.act(user('admin'),'erase',{}),/FORBIDDEN/)
 const req=m.snapshot(user('risk')).privacy[0]
 assert.throws(()=>m.act(user('risk'),'privacy',{id:req.id,accept:true}),/HOLD/)
 store.run("UPDATE orders SET state='delivered' WHERE buyer='buyer'")
 m.act(user('risk'),'privacy',{id:req.id,accept:true})
 const gone=user('buyer')
 assert.equal(gone.blocked,1);assert.match(gone.email,/^erased-/);assert.equal(gone.name,'Erased')
 assert.equal(store.one("SELECT COUNT(*) n FROM orders WHERE buyer='buyer'").n,1)
 assert.equal(store.one("SELECT COUNT(*) n FROM postings").n,1)
})

test('upgrading a version 1 database keeps existing accounts usable',t=>{
 const dir=mkdtempSync(join(tmpdir(),'unloq-v1-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const old=new DatabaseSync(join(dir,'market.sqlite'))
 old.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,pass TEXT NOT NULL,role TEXT NOT NULL,name TEXT NOT NULL,blocked INTEGER DEFAULT 0,created INTEGER NOT NULL);
  CREATE TABLE sessions(digest TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES users,expires INTEGER NOT NULL);
  INSERT INTO users VALUES('u1','old@unloq.test','x','buyer','Old',0,1);PRAGMA user_version=1;`)
 old.close()
 const store=connect(dir)
 try{
  const u=store.one("SELECT * FROM users WHERE id='u1'")
  assert.equal(u.verified,1);assert.equal(u.mfa,null);assert.equal(JSON.parse(u.prefs).email,true)
  assert.equal(store.one('PRAGMA user_version').user_version,2)
  assert.ok(store.one("SELECT elevated FROM sessions LIMIT 1")===undefined)
 }finally{store.db.close()}
})

test('HTTP: staff actions need fresh re-authentication; buyers verify via local mailbox',async t=>{
 const {credentials:c,url,close}=await instance()
 t.after(close)
 const jar={}
 async function call(who,action,params={},expect=200){
  const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json','x-unloq':'local',cookie:jar[who]||''},body:JSON.stringify({action,as:c[who]?.email,...params})})
  const body=await res.json()
  assert.equal(res.status,expect,who+' '+action+' '+(body.error||''))
  if(res.headers.has('set-cookie'))jar[who]=res.headers.get('set-cookie').split(';')[0]
  return body
 }
 await call('admin','login',c.admin)
 const s=await call('admin','state')
 assert.deepEqual(Object.keys(s.user.mfa),['enrolled','until']);assert.equal(s.user.mfa.until,0)
 assert.equal(JSON.stringify(s).includes(c.admin.mfa),false,'secret never in a response')
 assert.equal((await call('admin','close',{id:'speaker'},403)).error,'REAUTH')
 await call('admin','elevate',{password:c.admin.password,code:'000000'},400)
 await call('admin','elevate',{password:c.admin.password,code:code(c.admin.mfa)})
 await call('admin','close',{id:'speaker'})
 c.n={email:'fresh@unloq.test',password:'fresh-test-password',name:'N'}
 const v=await call('n','signup',c.n)
 assert.equal(v.user.verified,false)
 await call('n','reserve',{id:'desk',region:'VA',cap:12599},403)
 const token=v.mailbox[0].body.match(/[0-9a-f]{48}/)[0]
 assert.equal((await call('n','confirm',{token})).user.verified,true)
 await call('n','reserve',{id:'desk',region:'VA',cap:12599})
 assert.ok((await call('n','export')).result.export.reservations.length===1)
})

test('HTTP: each account has its own write throttle',async t=>{
 process.env.UNLOQ_WRITES_PER_MINUTE='5'
 const {credentials:c,url,close}=await instance()
 t.after(async()=>{delete process.env.UNLOQ_WRITES_PER_MINUTE;await close()})
 const jar={}
 const call=async(who,action,params={})=>{
  const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json','x-unloq':'local',cookie:jar[who]||''},body:JSON.stringify({action,as:c[who].email,...params})})
  if(res.headers.has('set-cookie'))jar[who]=res.headers.get('set-cookie').split(';')[0]
  return res.status
 }
 await call('buyer','login',c.buyer);await call('buyer2','login',c.buyer2)
 const codes=[];for(let i=0;i<6;i++)codes.push(await call('buyer','watch',{id:'desk',on:true}))
 assert.deepEqual(codes,[200,200,200,200,200,429])
 assert.equal(await call('buyer2','watch',{id:'desk',on:true}),200)
})
