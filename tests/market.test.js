import {test} from 'node:test'
import assert from 'node:assert/strict'
import {instance,code} from './helpers.js'
import {allocation,calculate,offer,DAY} from '../src/rules.js'
import {market} from '../src/market.js'
import {connect} from '../src/store.js'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import vm from 'node:vm'

test('price caps count independently',()=>{
 const tiers=[[25,13599],[50,12599],[100,12099]]
 const caps=[...Array(90).fill(12600),...Array(10).fill(12100)]
 assert.equal(calculate(tiers,caps).price,12099)
 caps.pop();assert.equal(calculate(tiers,caps).price,12599)
 assert.equal(calculate(tiers,[],24).hit,undefined)
})
test('reject invalid tier schedules',()=>{
 for(const levels of [[[0,500]],[[1,500],[1,400]],[[1,500],[2,600]],[[11,500]],[[1,99]],[[1,1.2]]])
  assert.throws(()=>offer({stock:10,days:7,levels}))
})
test('half-up fee math, full and partial reversals',()=>{
 const x=allocation(12099)
 assert.equal(x.customer*70,846930);assert.equal(x.platform*70,48930)
 assert.equal(x.merchant*70,798000);assert.equal(x.commission*70,42000)
 assert.equal(x.platform*69,48231);assert.equal(allocation(12099,12099).platform,0)
 assert.equal(allocation(12099,1000).platform,649)
 assert.throws(()=>allocation(12099,12000))
 for(let i=100;i<30000;i+=7){const v=allocation(i);assert.equal(v.merchant+v.platform,i)}
})
test('contribution and no break-even scenarios',()=>{
 const src=readFileSync('./public/engine.js','utf8')
 const f=(rate,cost)=>vm.runInNewContext(src+';forecast(120,'+rate+',0.99,8,3.25,1.2,2400,'+cost+',10000)')
 assert.equal(f(5,0).net,1.9808);assert.equal(f(5,0).target,6261);assert.equal(f(5,0).breakEven,1212)
 assert.equal(f(0,0).net,-3.5392);assert.equal(f(5,3.81).net,-1.8292);assert.equal(f(0,0).target,null)
})
test('expiration, last unit, waitlist promotion and immutable snapshots',t=>{
 const dir=mkdtempSync(join(tmpdir(),'unloq-clock-')),store=connect(dir)
 t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true})})
 let time=Date.now()
 const m=market(store,()=>time),buyer={id:'buyer',role:'buyer',verified:1},other={id:'buyer2',role:'buyer',verified:1}
 const terms={id:'only',n:0,levels:[[1,1099]],stock:1,watch:0}
 store.run("INSERT INTO deals(id,terms,merchant,deadline) VALUES('only',?,'merchant',?)",JSON.stringify(terms),time+10)
 assert.throws(()=>store.run("UPDATE deals SET terms='{}' WHERE id='desk'"))
 const p={id:'only',region:'VA',cap:1099}
 m.act(buyer,'reserve',p);m.act(other,'reserve',p)
 assert.equal(m.snapshot(other).deals.at(-1).waiting,true)
 m.act(buyer,'undo',p)
 assert.equal(m.snapshot(other).deals.at(-1).waiting,false)
 time+=11;m.tick()
 assert.equal(m.snapshot(other).deals.at(-1).lock.price,1099)
 assert.throws(()=>m.act(buyer,'reserve',p))
 time+=DAY;m.tick()
 assert.throws(()=>m.act(other,'pay',{...p,currency:'USD',total:1099,confirm:true,terms:m.snapshot(other).deals.at(-1).terms}),/EXPIRED/)
 assert.equal(m.snapshot(other).orders.length,0)
 time+=DAY;m.tick()
 assert.equal(m.snapshot(other).deals[2].lock.price,null)
})
test('HTTP scenarios on a disposable market',async t=>{
 const {credentials,url,close}=await instance()
 t.after(close)
 const sessions={}
 async function call(who,action,params={},expect=200){
  const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json','x-unloq':'local',cookie:sessions[who]||''},body:JSON.stringify({action,as:credentials[who]?.email,...params})})
  const body=await res.json()
  assert.equal(res.status,expect,who+' '+action+' '+(body.error||''))
  if(res.headers.has('set-cookie'))sessions[who]=res.headers.get('set-cookie').split(';')[0]
  return body
 }
 const buy=(a,p,status)=>call('buyer',a,p,status)
 const admin=(a,p,s)=>call('admin',a,p,s)
 const desk={id:'desk'},reservation={...desk,region:'VA',cap:12599}
 await t.test('reject wrong origin, private files and anonymous changes',async()=>{
  assert.equal((await fetch(url+'/api',{method:'POST'})).status,403)
  assert.equal((await fetch(url+'/data/local-accounts.txt')).status,404)
  await buy('reserve',reservation,401)
  const state=await buy('state');assert.equal(state.user,null)
  assert.ok(state.requests.every(r=>!r.target&&!r.bids.length))
 })
 await t.test('eight separate identities and permissions',async()=>{
  for(const [id,c] of Object.entries(credentials)){
   await call(id,'login',c)
   if(c.mfa)await call(id,'elevate',{password:c.password,code:code(c.mfa)})
  }
  await buy('close',desk,403);await buy('state')
  await buy('pause',desk,403)
  await buy('reserve',{...reservation,region:'NY'},400)
  await call('merchant','verify',{id:'buyer'},403)
  await call('buyer','reserve',{...reservation,as:'another'},409)
 })
 await t.test('signup is buyer-only, simulated merchant review is restricted',async()=>{
  const c=credentials.extra={email:'sample@unloq.test',password:'test-password-only',name:'Test'}
  assert.equal((await call('extra','signup',{...c,role:'admin'})).user.role,'buyer')
  await call('extra','apply',{company:'Mock',reference:'mock-1'},403)
  const token=(await call('extra','state')).mailbox[0].body.match(/[0-9a-f]{48}/)[0]
  await call('extra','confirm',{token})
  await call('extra','confirm',{token},400) // single use
  await call('extra','apply',{company:'Mock',reference:'mock-1'})
  const pending=(await call('risk','state')).pending[0]
  await call('risk','verify',{id:pending.uid,accept:true})
  assert.equal((await call('extra','state')).user.role,'merchant')
 })
 await t.test('100th reservation, isolation, duplicate join, $60 phone drop and withdrawal',async()=>{
  assert.equal((await buy('watch',{...desk,on:true})).deals[0].quote.count,99)
  await Promise.all([buy('reserve',reservation),buy('reserve',reservation)])
  const s=await buy('state');assert.equal(s.deals[0].quote.count,100);assert.equal(s.deals[0].quote.price,12099)
  assert.equal((await call('merchant','state')).deals[0].cap,null)
  assert.equal((await buy('undo',desk)).deals[0].quote.price,12599)
  assert.equal((await buy('reserve',{...reservation,id:'phone',cap:108099})).deals[1].quote.price,102099)
 })
 await t.test('merchant bid privacy, minimum audience and fresh opt-in',async()=>{
  const x=await buy('request',{spec:'HDMI',title:'Test',days:4,target:6020})
  const id=x.result.id
  const bid={id,days:3,stock:30,levels:[[5,5000],[15,4000]]}
  await call('merchant','bid',bid,403)
  await admin('simulateInterest',{id})
  await call('merchant','bid',bid)
  const m=await call('merchant2','state')
  assert.equal(m.requests.find(r=>r.id===id).bids.length,0)
  assert.equal(m.requests.find(r=>r.id===id).target,undefined)
  const row=(await admin('state')).requests.find(r=>r.id===id)
  const group=await admin('approve',{id,bid:row.bids[0].id,reason:'Test'})
  assert.equal(group.deals.at(-1).quote.count,0)
  await buy('delete',{id},400)
 })
 let oid
 await t.test('referral, safety hold, price lock, denied tampering, concurrent duplicate checkouts',async()=>{
  const code=(await call('creator','link',desk)).links[0].code
  await buy('visit',{id:code})
  await admin('pause',{...desk,on:true});await buy('reserve',reservation,400)
  await admin('pause',{...desk,on:false})
  await buy('reserve',{...reservation,referral:code})
  await admin('close',desk)
  const p={...desk,total:12099,currency:'USD',confirm:true,terms:(await buy('state')).deals[0].terms}
  await buy('pay',{...p,terms:'0'.repeat(64)},400)
  await buy('pay',{...p,total:100},400);await call('buyer2','pay',p,400)
  const [a,b]=await Promise.all([buy('pay',p),buy('pay',p)])
  oid=a.result.id;assert.equal(oid,b.result.id)
  assert.equal((await admin('state')).ledger.length,1)
  assert.equal((await call('creator','state')).links[0].conversions,1)
  assert.equal((await call('buyer2','state')).orders.length,0)
 })
 await t.test('dispatch ownership, reconciliation exception and dual approval',async()=>{
  const p={id:oid,tracking:'BOX-2'}
  await call('merchant2','ship',p,403);await call('merchant','ship',p)
  const shipped=(await buy('state')).orders[0]
  assert.equal(shipped.tracking,'BOX-2');assert.equal(shipped.carrier,'manual','providers off by default: seller-entered tracking only')
  await buy('deliver',p)
  await call('finance','reconcile',{id:oid,reported:100})
  await call('finance','settle',p,400)
  await call('finance','reconcile',{id:oid,reported:12099})
  await call('finance','settle',p)
  await call('finance','release',p,403)
  const done=await admin('release',p)
  assert.equal(done.orders[0].balance,0)
 })
 await t.test('partial then full refund after settlement, duplicate decision, seller receivable',async()=>{
  for(const amount of [1000,11099]){
    const c=await buy('case',{id:oid,kind:'return',reason:'test'})
    const p={id:c.cases[0].id,reason:'ok',amount}
    await call('risk','resolve',p)
    await call('risk','resolve',p,400)
  }
  const end=await admin('state')
  for(const key of ['customer','merchant','platform'])assert.equal(end.ledger.reduce((s,x)=>s+x[key],0),0)
  assert.equal(end.orders[0].balance,-11400)
  assert.equal((await call('creator','state')).links[0].conversions,0)
 })
 await t.test('logout invalidates session',async()=>{
  await buy('logout');await buy('watch',desk,401)
 })
})

test('optional local model receives counts only, stays disabled by default',async()=>{
 const {summarize}=await import('../src/insights.js')
 const old=process.env.UNLOQ_LOCAL_MODEL
 try{
  const v={orders:[{buyer:'dummy-private',state:'paid'}],deals:[],requests:[]}
  delete process.env.UNLOQ_LOCAL_MODEL
  await assert.rejects(summarize(v,'en'),/MODEL_OFF/)
  process.env.UNLOQ_LOCAL_MODEL='unit-test'
  const out=await summarize(v,'ar',async(url,init)=>{
   assert.equal(url,'http://127.0.0.1:11434/api/generate')
   assert.doesNotMatch(init.body,/dummy-private/)
   return {ok:true,json:async()=>({response:'ok'})}
  })
  assert.equal(out,'ok')
 }finally{if(old)process.env.UNLOQ_LOCAL_MODEL=old;else delete process.env.UNLOQ_LOCAL_MODEL}
})
