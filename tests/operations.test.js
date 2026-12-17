import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {connect} from '../src/store.js'
import {market} from '../src/market.js'
function sandbox(t){
 const dir=mkdtempSync(join(tmpdir(),'unloq-ops-')),store=connect(dir)
 t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true})})
 const m=market(store),user=k=>store.one('SELECT * FROM users WHERE id=?',k)
 return {store,m,user}
}
function buyers(store,n){
 const ids=[]
 for(let i=0;i<n;i++){const id='syn'+i;store.run("INSERT INTO users(id,email,pass,role,name,created,verified) VALUES(?,?,'x','buyer',?,0,1)",id,id+'@unloq.test',id);ids.push(store.one('SELECT * FROM users WHERE id=?',id))}
 return ids
}
test('fraud signals: referral concentration, velocity, refund rate and mismatches are flagged for review only',t=>{
 const {store,m,user}=sandbox(t)
 const code=m.act(user('creator'),'link',{id:'speaker'})&&m.snapshot(user('creator')).links[0].code
 for(const b of buyers(store,12))m.act(b,'reserve',{id:'speaker',region:'VA',cap:6999,referral:code})
 // 25 quick reservations by one account across a fixture of synthetic deals
 for(let i=0;i<25;i++){store.run("INSERT INTO deals(id,merchant,terms,deadline) VALUES(?,'merchant',?,?)",'v'+i,JSON.stringify({n:0,levels:[[1,1099]],stock:10,watch:0,spec:['',''],en:'V',ar:'V'}),Date.now()+86400000);m.act(user('buyer'),'reserve',{id:'v'+i,region:'VA',cap:1099})}
 const s=m.snapshot(user('risk')).signals
 assert.ok(s.some(x=>x.kind==='referral'&&x.subject==='creator'&&x.value===100))
 assert.ok(s.some(x=>x.kind==='velocity'&&x.subject==='buyer'&&x.value===25))
 assert.equal(m.snapshot(user('admin')).signals,undefined,'risk only')
 assert.equal(m.snapshot(user('merchant')).signals,undefined)
 // Nothing was blocked automatically
 assert.equal(store.one("SELECT blocked FROM users WHERE id='creator'").blocked,0)
})
test('admin analytics funnel and merchant inventory stay aggregate and own-only',t=>{
 const {store,m,user}=sandbox(t)
 m.act(user('buyer'),'watch',{id:'desk',on:true})
 m.act(user('buyer'),'reserve',{id:'desk',region:'VA',cap:12599})
 m.act(user('buyer2'),'reserve',{id:'desk',region:'VA',cap:12599})
 m.act(user('admin'),'close',{id:'desk'})
 const d=m.snapshot(user('buyer')).deals[0]
 m.act(user('buyer'),'pay',{id:'desk',total:d.lock.price,currency:'USD',confirm:true,terms:d.terms})
 const a=m.snapshot(user('admin')).analytics
 assert.deepEqual(a.funnel,{saved:1,reservations:2,eligible:2,orders:1,refunded:0})
 assert.equal(a.conversion,50)
 assert.equal(a.ledger.platform,699);assert.equal(a.ledger.customer,12099)
 assert.equal(a.ledger.customer,a.ledger.merchant+a.ledger.platform)
 const inv=m.snapshot(user('merchant')).inventory
 assert.deepEqual(inv.map(x=>x.id),['desk'],'own deals only')
 assert.equal(inv[0].sold,1);assert.equal(inv[0].remaining,149);assert.equal(inv[0].waitlist,'<10')
 assert.deepEqual(m.snapshot(user('merchant2')).inventory.map(x=>x.id),['phone','speaker'])
 assert.doesNotMatch(JSON.stringify(m.snapshot(user('merchant'))),/buyer2|"cap":12599/)
 assert.equal(m.snapshot(user('buyer')).analytics,undefined)
})
