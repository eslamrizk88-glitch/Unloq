// M3 double-entry ledger in integer cents. Every journal entry balances (debits = credits).
// Uses the same allocation rule as the sandbox: $0.99 fee once per retained order, 5% half-up on merchandise only.
import {allocation,check} from './rules.js'
export const ACCOUNTS=['provider_clearing','merchant_payable','platform_fee_revenue','platform_commission_revenue','tax_payable','shipping_payable','processing_cost','dispute_cost','merchant_receivable']
export function ledger(){
  const entries=[],seen=new Set()
  function post(key,lines,memo=''){
    check(typeof key==='string'&&key,'INVALID')
    if(seen.has(key))return false // idempotent by business key
    let dr=0,cr=0
    for(const l of lines){
      check(ACCOUNTS.includes(l.account),'ACCOUNT')
      check(Number.isSafeInteger(l.debit??0)&&Number.isSafeInteger(l.credit??0)&&(l.debit??0)>=0&&(l.credit??0)>=0,'INVALID')
      dr+=l.debit??0;cr+=l.credit??0
    }
    check(dr===cr&&dr>0,'UNBALANCED')
    seen.add(key);entries.push(Object.freeze({key,memo,lines:Object.freeze(lines.filter(l=>l.debit||l.credit).map(Object.freeze))}))
    return true
  }
  // Signed balance: debit-normal accounts positive when debited
  function balance(account){
    return entries.flatMap(e=>e.lines).filter(l=>l.account===account).reduce((s,l)=>s+(l.debit??0)-(l.credit??0),0)
  }
  const D=(account,n)=>({account,debit:n}),C=(account,n)=>({account,credit:n})
  const orders=new Map()
  return {
    entries,balance,post,
    /** Buyer pays total (fee-inclusive, shipping included) plus separately stated tax and shipping adjustments. */
    capture(order,total,{tax=0,shipping=0,processing=0,borne='merchant'}={}){
      check(!orders.has(order),'EXISTS')
      const a=allocation(total)
      orders.set(order,{total,reversed:0,paidOut:0,tax,shipping,charges:borne==='merchant'?processing:0})
      const lines=[D('provider_clearing',total+tax+shipping),C('merchant_payable',a.merchant),C('platform_fee_revenue',a.platform-a.commission),C('platform_commission_revenue',a.commission),C('tax_payable',tax),C('shipping_payable',shipping)]
      post('capture:'+order,lines,'Buyer payment')
      // Processing is the seller's cost by default; a platform-borne scenario needs separate approval
      if(processing)post('processing:'+order,borne==='merchant'?[D('merchant_payable',processing),C('provider_clearing',processing)]:[D('processing_cost',processing),C('provider_clearing',processing)],'Provider processing fee')
      return a
    },
    /** Refund or lost chargeback. Cumulative reversals can never exceed what the buyer paid. */
    reverse(order,amount,kind='refund',disputeFee=0){
      const o=orders.get(order);check(o,'MISSING')
      check(Number.isSafeInteger(amount)&&amount>0,'INVALID')
      check(o.reversed+amount<=o.total,'DOUBLE_REIMBURSEMENT')
      const before=allocation(o.total,o.reversed),after=allocation(o.total,o.reversed+amount)
      const dm=before.merchant-after.merchant,dc=before.commission-after.commission,df=(before.platform-before.commission)-(after.platform-after.commission)
      // After payout the seller balance goes negative: record a receivable instead of hiding it
      const fromPayable=Math.max(0,Math.min(dm,before.merchant-o.charges-o.paidOut))
      o.reversed+=amount
      const lines=[D('merchant_payable',fromPayable),D('merchant_receivable',dm-fromPayable),D('platform_commission_revenue',dc),D('platform_fee_revenue',df),C('provider_clearing',amount)]
      post(kind+':'+order+':'+o.reversed,lines,kind)
      if(disputeFee)post('dispute-fee:'+order+':'+o.reversed,[D('dispute_cost',disputeFee),C('provider_clearing',disputeFee)],'Dispute fee')
      return after
    },
    payout(order,amount){
      const o=orders.get(order);check(o,'MISSING')
      check(amount>0&&amount<=balanceFor(order),'HOLD')
      o.paidOut+=amount
      post('payout:'+order+':'+o.paidOut,[D('merchant_payable',amount),C('provider_clearing',amount)],'Seller payout')
    },
    trialBalance(){
      return entries.flatMap(e=>e.lines).reduce((s,l)=>s+(l.debit??0)-(l.credit??0),0)
    }
  }
  function balanceFor(order){
    const o=orders.get(order)
    return allocation(o.total,o.reversed).merchant-o.charges-o.paidOut
  }
}
