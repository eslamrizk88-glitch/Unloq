// M3 provider boundary. Interfaces plus deterministic fakes only; no real provider is selected.
// Real adapters wait for merchant-of-record, geography, test credentials and settlement decisions.
// Every integration is OFF unless UNLOQ_PROVIDERS=fake, and fake is refused in production.
import {createHmac,timingSafeEqual,createHash} from 'node:crypto'
import {check,Fault} from './rules.js'

export const KINDS=['kyb','checkout','events','tax','carrier','messaging','refunds']
export function providerMode(env=process.env){
  const mode=env.UNLOQ_PROVIDERS||'off'
  if(!['off','fake'].includes(mode))throw new Fault('UNSUPPORTED_PROVIDER',500)
  if(mode==='fake'&&env.NODE_ENV==='production')throw new Fault('FAKE_IN_PRODUCTION',500)
  return mode
}
// Off mode: every call reports an explicit blocker instead of pretending to succeed
export const blocked=new Proxy({},{get:(_,name)=>()=>{throw new Fault('PROVIDER_OFF:'+String(name),503)}})

// ---- Signed events: HMAC-SHA256 over "timestamp.rawBody" (raw bytes, never re-serialized JSON)
export function sign(raw,secret,ts){
  check(Buffer.isBuffer(raw),'RAW')
  const mac=createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex')
  return 't='+ts+',v1='+mac
}
export function verify(raw,header,secret,now=Date.now(),toleranceMs=300000){
  check(Buffer.isBuffer(raw)&&typeof header==='string','SIGNATURE',400)
  const parts=Object.fromEntries(header.split(',').map(x=>x.split('=')))
  const ts=Number(parts.t)
  check(Number.isSafeInteger(ts)&&Math.abs(now-ts)<=toleranceMs,'SIGNATURE_STALE',400)
  check(/^[0-9a-f]{64}$/.test(parts.v1||''),'SIGNATURE',400)
  const expected=Buffer.from(sign(raw,secret,ts).split('v1=')[1],'hex')
  check(timingSafeEqual(expected,Buffer.from(parts.v1,'hex')),'SIGNATURE',400)
  return JSON.parse(raw.toString('utf8'))
}

// ---- Deterministic fakes
// Shipment status shown to buyers and sellers. Off: the seller-entered code only ('manual').
// Fake: deterministic carrier stub, TEST- codes read as in transit. No carrier is ever contacted.
export function trackStatus(code,mode=providerMode()){
  if(!code)return null
  return mode==='fake'?fakes().carrier.track(code):{code,status:'manual',mode:'off'}
}
export function fakes({account='acct_test_platform',secret='whsec_test_only'}={}){
  const merchants=new Map()
  return {
    secret,
    kyb:{
      // Hosted onboarding only: the fake returns a status, never collects documents itself
      start(merchant){merchants.set(merchant,{status:'pending',account:'acct_test_'+createHash('sha256').update(merchant).digest('hex').slice(0,10)});return {url:'https://example.invalid/onboarding/'+merchant}},
      decide(merchant,approved){const m=merchants.get(merchant);check(m,'MISSING');m.status=approved?'approved':'rejected';return m},
      status:merchant=>merchants.get(merchant)?.status??'none',
      account:merchant=>merchants.get(merchant)?.status==='approved'?merchants.get(merchant).account:null
    },
    checkout:{
      // Hosted checkout session. Card data never touches UNLOQ.
      create({order,amount,currency,region,merchant,platformFee}){
        check(currency==='USD','CURRENCY');check(region==='VA','REGION')
        check(Number.isSafeInteger(amount)&&amount>=100,'AMOUNT')
        check(Number.isSafeInteger(platformFee)&&platformFee>0&&platformFee<amount,'SPLIT')
        const destination=merchants.get(merchant)?.status==='approved'?merchants.get(merchant).account:null
        check(destination,'MERCHANT_NOT_ONBOARDED')
        return {session:'cs_test_'+order,url:'https://example.invalid/checkout/'+order,account,destination,amount,currency,platformFee}
      }
    },
    tax:{quote:({region})=>{check(region==='VA','REGION');return {amount:0,mode:'simulated-zero',note:'Placeholder until a tax engine and professional review are approved'}}},
    carrier:{track:code=>({code,status:/^TEST-/.test(code)?'in_transit':'unknown',mode:'fake'})},
    messaging:{send:()=>{throw new Fault('OUTBOUND_DISABLED',503)}}, // outbound messages are never sent
    event(type,data,ts=Date.now(),id='evt_'+createHash('sha256').update(type+JSON.stringify(data)+ts).digest('hex').slice(0,16)){
      const raw=Buffer.from(JSON.stringify({id,type,account,created:ts,data}))
      return {raw,header:sign(raw,secret,ts),id}
    }
  }
}

// ---- Event processor: verify, deduplicate, validate, apply, else queue for manual review
export function processor({secret,account,orders,ledger,clock=Date.now}){
  const seen=new Map(),review=[],pendingRefunds=new Map()
  const exception=(evt,reason)=>{review.push({id:evt.id,type:evt.type,reason});return {status:'review',reason}}
  function apply(evt){
    const d=evt.data||{}
    const o=orders.get(d.order)
    if(!o)return exception(evt,'unknown order reference')
    if(d.currency!=='USD')return exception(evt,'currency mismatch')
    switch(evt.type){
      case 'payment.succeeded':{
        if(d.destination!==o.destination)return exception(evt,'wrong merchant account')
        if(d.amount!==o.total)return exception(evt,'amount mismatch')
        if(o.paid)return {status:'duplicate'}
        o.paid=true;ledger.capture(o.id,o.total,{processing:d.processing||0})
        // A refund that arrived first is applied now, in order
        for(const r of pendingRefunds.get(o.id)||[])apply(r)
        pendingRefunds.delete(o.id)
        return {status:'applied'}
      }
      case 'payment.failed':
        if(o.paid)return exception(evt,'failure after success')
        o.failed=true;return {status:'applied'}
      case 'refund.succeeded':case 'dispute.lost':{
        if(!o.paid){pendingRefunds.set(o.id,[...(pendingRefunds.get(o.id)||[]),evt]);return {status:'deferred'}}
        if(!Number.isSafeInteger(d.amount)||d.amount<=0)return exception(evt,'invalid amount')
        try{ledger.reverse(o.id,d.amount,evt.type==='refund.succeeded'?'refund':'chargeback',d.fee||0)}
        catch(e){if(e.message==='DOUBLE_REIMBURSEMENT')return exception(evt,'refund plus chargeback exceeds payment');throw e}
        return {status:'applied'}
      }
      case 'dispute.created':
        if(o.disputes?.has(d.dispute))return {status:'duplicate'}
        ;(o.disputes??=new Set()).add(d.dispute);return {status:'applied'}
      default:return exception(evt,'unsupported event type')
    }
  }
  return {
    review,
    /** Takes the raw request bytes and signature header exactly as received. */
    receive(raw,header){
      const evt=verify(raw,header,secret,clock())
      if(evt.account!==account)return {status:'rejected',reason:'wrong platform account'}
      if(seen.has(evt.id))return {status:'duplicate'}
      const out=apply(evt)
      seen.set(evt.id,out.status)
      return out
    }
  }
}
