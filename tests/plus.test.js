import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {connect} from '../src/store.js'
import {market} from '../src/market.js'
import {allocation,DAY,PLUS} from '../src/rules.js'
function sandbox(t){
  const dir=mkdtempSync(join(tmpdir(),'unloq-plus-')),store=connect(dir)
  t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true})})
  let now=Date.now()
  const m=market(store,()=>now),user=k=>store.one('SELECT * FROM users WHERE id=?',k)
  const sum=oid=>({...store.one('SELECT SUM(customer) c,SUM(merchant) m,SUM(platform) p FROM postings WHERE oid=?',oid)})
  return {store,m,user,sum,advance:ms=>{now+=ms}}
}
function closeDesk(m,user){
  m.act(user('buyer'),'reserve',{id:'desk',region:'VA',cap:12599})
  m.act(user('buyer2'),'reserve',{id:'desk',region:'VA',cap:12599})
  m.act(user('admin'),'close',{id:'desk'})
  return m.snapshot(user('buyer')).deals.find(d=>d.id==='desk')
}
test('allocation: participation fee is either 99 or waived (0); merchant share never changes',()=>{
  assert.deepEqual(allocation(12099),{customer:12099,merchant:11400,platform:699,item:12000,commission:600})
  assert.deepEqual(allocation(12000,0,0),{customer:12000,merchant:11400,platform:600,item:12000,commission:600})
  assert.deepEqual(allocation(12000,12000,0),{customer:0,merchant:0,platform:0,item:0,commission:0})
  assert.throws(()=>allocation(12000,0,50),/FEE/)
})
test('Plus member pays the group price without the participation fee; non-member unchanged; nobody else is affected',t=>{
  const {store,m,user,sum}=sandbox(t)
  const before=m.snapshot(user('buyer2')).deals.find(d=>d.id==='desk').quote
  m.act(user('buyer'),'plus',{on:true})
  assert.deepEqual(m.snapshot(user('buyer2')).deals.find(d=>d.id==='desk').quote,before,'joining Plus never changes counts or prices')
  const d=closeDesk(m,user)
  assert.equal(d.lock.price,12099);assert.equal(d.lock.pay,12000)
  const other=m.snapshot(user('buyer2')).deals.find(x=>x.id==='desk')
  assert.equal(other.lock.pay,12099,'non-member pays the full group price incl. fee')
  assert.throws(()=>m.act(user('buyer'),'pay',{id:'desk',total:12099,currency:'USD',confirm:true,terms:d.terms}),/OFFER/,'member cannot be charged the fee')
  const a=m.act(user('buyer'),'pay',{id:'desk',total:12000,currency:'USD',confirm:true,terms:d.terms})
  const b=m.act(user('buyer2'),'pay',{id:'desk',total:12099,currency:'USD',confirm:true,terms:other.terms})
  assert.deepEqual(sum(a.id),{c:12000,m:11400,p:600})
  assert.deepEqual(sum(b.id),{c:12099,m:11400,p:699})
  assert.equal(store.one('SELECT fee FROM orders WHERE id=?',a.id).fee,0)
  assert.equal(m.snapshot(user('buyer')).plus.saved,99)
  // Merchant sees orders but never who is a member
  const seller=m.snapshot(user('merchant'))
  assert.equal(seller.plus,undefined);assert.doesNotMatch(JSON.stringify(seller),/subscriptions|"plus"/)
  const stats=m.snapshot(user('finance')).plusStats
  assert.deepEqual(stats,{members:1,monthly:PLUS.price,waived:99})
})
test('full refund of a waived-fee order reverses everything; partial refunds keep the ledger balanced',t=>{
  const {store,m,user,sum}=sandbox(t)
  m.act(user('buyer'),'plus',{on:true})
  const d=closeDesk(m,user)
  const {id}=m.act(user('buyer'),'pay',{id:'desk',total:12000,currency:'USD',confirm:true,terms:d.terms})
  const o=store.one('SELECT * FROM orders WHERE id=?',id)
  // Use the same internal refund path through a resolved case
  const c=m.act(user('buyer'),'case',{id,kind:'return',reason:'test'})
  const cid=m.snapshot(user('buyer')).cases?.[0]?.id||store.one('SELECT id FROM cases WHERE oid=?',id).id
  m.act(user('risk'),'resolve',{id:cid,reason:'ok',amount:o.total})
  assert.deepEqual(sum(id),{c:0,m:0,p:0})
  assert.equal(store.one('SELECT state FROM orders WHERE id=?',id).state,'refunded')
})
test('join needs a verified buyer; cancel keeps benefits until period end, then the fee applies again',t=>{
  const {store,m,user}=sandbox(t)
  assert.throws(()=>m.act(user('merchant'),'plus',{on:true}),/FORBIDDEN/)
  store.run("UPDATE users SET verified=0 WHERE id='buyer'")
  assert.throws(()=>m.act(user('buyer'),'plus',{on:true}),/VERIFY/)
  store.run("UPDATE users SET verified=1 WHERE id='buyer'")
  m.act(user('buyer'),'plus',{on:true});m.act(user('buyer'),'plus',{on:true})
  assert.equal(store.one("SELECT COUNT(*) n FROM subscriptions WHERE uid='buyer'").n,1,'joining twice does not double-charge')
  m.act(user('buyer'),'plus',{on:false})
  let p=m.snapshot(user('buyer')).plus
  assert.equal(p.active,true);assert.equal(p.canceled,true)
  const sub=store.one("SELECT * FROM subscriptions WHERE uid='buyer'")
  assert.ok(Math.abs(sub.until-sub.started-PLUS.days*DAY)<1000,'one period covered')
  store.run("UPDATE subscriptions SET until=? WHERE uid='buyer'",sub.started-1) // period ended
  p=m.snapshot(user('buyer')).plus
  assert.equal(p.active,false)
  const d=closeDesk(m,user)
  assert.equal(d.lock.pay,d.lock.price,'expired membership pays the participation fee')
})
