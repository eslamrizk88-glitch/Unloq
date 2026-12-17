import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ledger} from '../src/ledger.js'
import {fakes,processor,providerMode,blocked,sign,verify,trackStatus} from '../src/providers.js'

test('brief acceptance: 70 orders at $120 after close with 100 qualifying reservations',()=>{
 const l=ledger()
 for(let i=0;i<70;i++)l.capture('o'+i,12099)
 const fee=l.balance('platform_fee_revenue'),commission=l.balance('platform_commission_revenue')
 assert.equal(l.balance('provider_clearing'),846930)                   // $8,469.30 collected
 assert.equal(-fee,6930)                                               // $69.30 buyer fees
 assert.equal(-commission,42000)                                       // $420 commissions
 assert.equal(-(fee+commission),48930)                                 // $489.30 gross platform fees
 assert.equal(-l.balance('merchant_payable'),798000)                   // $7,980 merchant balance before processing
 assert.equal(846930-6930,840000)                                      // $8,400 merchandise
 l.reverse('o0',12099)
 assert.equal(-(l.balance('platform_fee_revenue')+l.balance('platform_commission_revenue')),48231) // $482.31
 assert.equal(l.trialBalance(),0)
 for(const e of l.entries){const d=e.lines.reduce((s,x)=>s+(x.debit||0),0),c=e.lines.reduce((s,x)=>s+(x.credit||0),0);assert.equal(d,c)}
})

test('ledger: tax and shipping stay separate, processing is seller-borne by default, debt after payout is visible',()=>{
 const l=ledger()
 l.capture('a',12099,{tax:726,shipping:500,processing:381})
 assert.equal(-l.balance('tax_payable'),726);assert.equal(-l.balance('shipping_payable'),500)
 assert.equal(-l.balance('merchant_payable'),11400-381)
 assert.equal(l.balance('processing_cost'),0)
 l.payout('a',11400-381)
 assert.throws(()=>l.payout('a',1),/HOLD/)
 l.reverse('a',12099,'refund')
 assert.equal(l.balance('merchant_receivable'),11400,'seller owes the reversed amount after payout')
 assert.equal(l.balance('merchant_payable'),0)
 assert.throws(()=>l.reverse('a',1),/DOUBLE_REIMBURSEMENT/)
 assert.equal(l.trialBalance(),0)
 assert.throws(()=>l.post('x',[{account:'provider_clearing',debit:1}]),/UNBALANCED/)
 assert.equal(l.post('capture:a',[{account:'provider_clearing',debit:1},{account:'tax_payable',credit:1}]),false,'idempotent key')
})

test('provider configuration is off by default and rejects unknown or production fakes',()=>{
 assert.equal(providerMode({}),'off')
 assert.equal(providerMode({UNLOQ_PROVIDERS:'fake'}),'fake')
 assert.throws(()=>providerMode({UNLOQ_PROVIDERS:'live'}),/UNSUPPORTED_PROVIDER/)
 assert.throws(()=>providerMode({UNLOQ_PROVIDERS:'fake',NODE_ENV:'production'}),/FAKE_IN_PRODUCTION/)
 assert.throws(()=>blocked.createCheckout(),/PROVIDER_OFF:createCheckout/)
 assert.throws(()=>fakes().messaging.send({to:'x'}),/OUTBOUND_DISABLED/)
})

test('hosted checkout refuses unsupported geography, currency, split and un-onboarded merchants',()=>{
 const f=fakes(),base={order:'o1',amount:12099,currency:'USD',region:'VA',merchant:'m1',platformFee:699}
 assert.throws(()=>f.checkout.create(base),/MERCHANT_NOT_ONBOARDED/)
 f.kyb.start('m1');assert.throws(()=>f.checkout.create(base),/MERCHANT_NOT_ONBOARDED/)
 f.kyb.decide('m1',true)
 assert.throws(()=>f.checkout.create({...base,region:'NY'}),/REGION/)
 assert.throws(()=>f.checkout.create({...base,currency:'EUR'}),/CURRENCY/)
 assert.throws(()=>f.checkout.create({...base,platformFee:12099}),/SPLIT/)
 const s=f.checkout.create(base)
 assert.equal(s.destination,f.kyb.account('m1'));assert.match(s.url,/example\.invalid/)
})

test('signed events: raw bytes, tolerance, tampering, duplicates, out-of-order, wrong references',()=>{
 const f=fakes(),l=ledger();f.kyb.start('m1');f.kyb.decide('m1',true)
 const dest=f.kyb.account('m1'),now=Date.now()
 const orders=new Map([['o1',{id:'o1',total:12099,destination:dest}],['o2',{id:'o2',total:12099,destination:dest}]])
 const p=processor({secret:f.secret,account:'acct_test_platform',orders,ledger:l,clock:()=>now})
 const ev=(type,data,ts=now)=>f.event(type,{currency:'USD',...data},ts)
 // Tampered body or re-serialized JSON fails: the signature covers the exact bytes received
 const good=ev('payment.succeeded',{order:'o1',amount:12099,destination:dest})
 const pretty=Buffer.from(JSON.stringify(JSON.parse(good.raw),null,1))
 assert.throws(()=>p.receive(pretty,good.header),/SIGNATURE/)
 assert.throws(()=>p.receive(good.raw,sign(good.raw,'wrong-secret',now)),/SIGNATURE/)
 const old=ev('payment.succeeded',{order:'o1',amount:12099,destination:dest},now-600000)
 assert.throws(()=>p.receive(old.raw,old.header),/SIGNATURE_STALE/)
 // A browser redirect is not an event: nothing is captured until a verified event arrives
 assert.equal(l.entries.length,0)
 // Refund arrives before the payment: deferred, then applied in order
 const early=ev('refund.succeeded',{order:'o1',amount:1000})
 assert.equal(p.receive(early.raw,early.header).status,'deferred')
 assert.equal(p.receive(good.raw,good.header).status,'applied')
 assert.equal(p.receive(good.raw,good.header).status,'duplicate')
 assert.equal(l.balance('provider_clearing'),12099-1000)
 // Validation failures go to the manual review queue
 const wrongAmount=ev('payment.succeeded',{order:'o2',amount:100,destination:dest})
 const wrongMerchant=ev('payment.succeeded',{order:'o2',amount:12099,destination:'acct_other'})
 const wrongOrder=ev('payment.succeeded',{order:'nope',amount:12099,destination:dest})
 const wrongCurrency=f.event('payment.succeeded',{order:'o2',amount:12099,destination:dest,currency:'EUR'},now)
 for(const e of [wrongAmount,wrongMerchant,wrongOrder,wrongCurrency])assert.equal(p.receive(e.raw,e.header).status,'review')
 assert.deepEqual(p.review.map(r=>r.reason),['amount mismatch','wrong merchant account','unknown order reference','currency mismatch'])
 // Duplicate disputes; refund plus lost chargeback cannot reimburse twice
 const d1=ev('dispute.created',{order:'o1',dispute:'dp_1'},now),d2=ev('dispute.created',{order:'o1',dispute:'dp_1'},now+1)
 assert.equal(p.receive(d1.raw,d1.header).status,'applied');assert.equal(p.receive(d2.raw,d2.header).status,'duplicate')
 const lost=ev('dispute.lost',{order:'o1',amount:12099,fee:1500})
 assert.equal(p.receive(lost.raw,lost.header).status,'review')
 assert.equal(p.review.at(-1).reason,'refund plus chargeback exceeds payment')
 const rest=ev('dispute.lost',{order:'o1',amount:11099,fee:1500})
 assert.equal(p.receive(rest.raw,rest.header).status,'applied')
 assert.equal(l.balance('dispute_cost'),1500)
 // Declined purchase
 const fail=ev('payment.failed',{order:'o2'})
 assert.equal(p.receive(fail.raw,fail.header).status,'applied')
 assert.equal(l.trialBalance(),0)
 // Events for another platform account are rejected
 const other=fakes({account:'acct_someone_else'}).event('payment.succeeded',{order:'o2',currency:'USD'},now)
 assert.equal(p.receive(other.raw,other.header).status,'rejected')
 assert.equal(verify(good.raw,good.header,f.secret,now).id,good.id)
})
test('shipment tracking: manual when providers are off, deterministic fake carrier otherwise, never contacted',()=>{
  assert.equal(trackStatus('',  'off'),null)
  assert.deepEqual(trackStatus('1Z999','off'),{code:'1Z999',status:'manual',mode:'off'})
  assert.equal(trackStatus('TEST-123','fake').status,'in_transit')
  assert.equal(trackStatus('1Z999','fake').status,'unknown')
  assert.throws(()=>trackStatus('TEST-1',providerMode({UNLOQ_PROVIDERS:'fake',NODE_ENV:'production'})),/FAKE_IN_PRODUCTION/)
})
