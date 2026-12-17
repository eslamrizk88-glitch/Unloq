import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registry,sellerExport} from '../src/compliance.js'
test('versioned rules need an independent reviewer and explicit activation; nothing auto-enables',()=>{
 let now=Date.UTC(2026,0,1)
 const r=registry(()=>now)
 // Fixture threshold from the historical brief: test data, not a legal conclusion
 const v=r.propose({key:'state.va.marketplace-threshold',value:{sales:10000000,transactions:200},source:'Historical brief fixture · pending professional review',effective:Date.UTC(2026,5,1),owner:'risk'})
 assert.equal(r.current(v.key),null)
 assert.throws(()=>r.activate(v.key,1,'admin'),/UNREVIEWED/)
 assert.throws(()=>r.review(v.key,1,'risk',true),/CONFLICT/)
 r.review(v.key,1,'counsel-test',true)
 assert.equal(r.current(v.key),null,'approved but not activated')
 r.activate(v.key,1,'admin')
 assert.equal(r.current(v.key),null,'not yet effective')
 now=Date.UTC(2026,6,1);assert.equal(r.current(v.key).version,1)
 const v2=r.propose({key:v.key,value:{sales:1},source:'Changed fixture',effective:now,owner:'risk'})
 assert.equal(r.current(v.key).version,1,'draft never replaces the active rule')
 r.review(v.key,2,'counsel-test',false)
 assert.throws(()=>r.activate(v.key,2,'admin'),/UNREVIEWED/)
 assert.equal(v2.status,'rejected')
})
test('seller exports suppress small cohorts',()=>{
 const out=sellerExport([{group:'VA-22201',count:3,revenue:36297},{group:'VA-22202',count:57,revenue:689643}])
 assert.deepEqual(out,[{group:'VA-22201',count:'<10',revenue:null},{group:'VA-22202',count:50,revenue:690000}])
})
