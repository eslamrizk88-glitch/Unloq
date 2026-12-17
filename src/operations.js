// Operations read models: fraud signals for risk, business analytics for administration,
// and inventory for merchants. All aggregate; nothing here exposes another buyer's cap or identity
// to a merchant. Signals are prompts for human review, never automatic penalties.
import {DAY} from './rules.js'
import {sellerExport} from './compliance.js'
export const THRESHOLDS={reservationsPerHour:20,referralShare:0.6,referralMin:10,refundRate:0.3,refundMinOrders:5,mismatches:2}
export function operations({one,all},clock=Date.now){
  function fraudSignals(){
    const now=clock(),out=[]
    // 1. Reservation velocity per account (bots, scripted sign-ups)
    for(const r of all('SELECT uid,COUNT(*) n FROM reservations WHERE ts>=? GROUP BY uid HAVING n>=?',now-3600000,THRESHOLDS.reservationsPerHour))
      out.push({kind:'velocity',subject:r.uid,value:r.n,detail:'reservations in the last hour'})
    // 2. One creator link driving most of a group's reservations (possible manipulated referral traffic)
    for(const r of all(`SELECT c.uid creator,r.deal,COUNT(*) n,(SELECT COUNT(*) FROM reservations x WHERE x.deal=r.deal) total
      FROM reservations r JOIN creators c ON c.code=r.referral GROUP BY c.uid,r.deal`))
      if(r.n>=THRESHOLDS.referralMin&&r.n/r.total>=THRESHOLDS.referralShare)out.push({kind:'referral',subject:r.creator,value:Math.round(r.n/r.total*100),detail:'% of reservations on '+r.deal})
    // 3. Merchant refund rate
    for(const r of all('SELECT merchant,COUNT(*) n,SUM(CASE WHEN refunded>0 THEN 1 ELSE 0 END) refunds FROM orders WHERE created>=? GROUP BY merchant',now-90*DAY))
      if(r.n>=THRESHOLDS.refundMinOrders&&r.refunds/r.n>=THRESHOLDS.refundRate)out.push({kind:'refunds',subject:r.merchant,value:Math.round(r.refunds/r.n*100),detail:'% of orders refunded (90 days)'})
    // 4. Repeated reconciliation mismatches on the same order
    for(const r of all('SELECT oid,COUNT(*) n FROM reconciliation WHERE expected<>reported GROUP BY oid HAVING n>=?',THRESHOLDS.mismatches))
      out.push({kind:'reconciliation',subject:r.oid,value:r.n,detail:'payment mismatches'})
    // 5. Buyer with several open cases
    for(const r of all("SELECT uid,COUNT(*) n FROM cases WHERE status='open' GROUP BY uid HAVING n>=3"))
      out.push({kind:'cases',subject:r.uid,value:r.n,detail:'open cases'})
    return out
  }
  function analytics(){
    const n=q=>one(q).n??0
    const ledger=one('SELECT COALESCE(SUM(customer),0) customer,COALESCE(SUM(merchant),0) merchant,COALESCE(SUM(platform),0) platform FROM postings')
    const funnel={
      saved:n('SELECT COUNT(*) n FROM saved'),
      reservations:n('SELECT COUNT(*) n FROM reservations'),
      eligible:n("SELECT COUNT(*) n FROM reservations WHERE state='eligible'"),
      orders:n('SELECT COUNT(*) n FROM orders'),
      refunded:n("SELECT COUNT(*) n FROM orders WHERE refunded>0")
    }
    const deals=all('SELECT id,terms,state,locked FROM deals ORDER BY rowid').map(d=>{
      const t=JSON.parse(d.terms)
      const reserved=one("SELECT COUNT(*) n FROM reservations WHERE deal=? AND state<>'waiting'",d.id).n
      const orders=one('SELECT COUNT(*) n,COALESCE(SUM(total-refunded),0) net FROM orders WHERE deal=?',d.id)
      return {id:d.id,en:t.en,ar:t.ar,state:d.state,reserved:reserved+(t.n||0),orders:orders.n,net:orders.net,locked:d.locked}
    })
    return {ledger,funnel,deals,conversion:funnel.reservations?Math.round(funnel.orders/funnel.reservations*1000)/10:0}
  }
  // Merchant inventory: own deals only, aggregate counts, small cohorts suppressed
  function inventory(merchant){
    return all('SELECT id,terms,state FROM deals WHERE merchant=? ORDER BY rowid',merchant).map(d=>{
      const t=JSON.parse(d.terms)
      const sold=one("SELECT COUNT(*) n FROM orders WHERE deal=? AND state<>'refunded'",d.id).n
      const waiting=one("SELECT COUNT(*) n FROM reservations WHERE deal=? AND state='waiting'",d.id).n
      const reserved=one("SELECT COUNT(*) n FROM reservations WHERE deal=? AND state<>'waiting'",d.id).n+(t.n||0)
      const [row]=sellerExport([{group:'waitlist',count:waiting,revenue:0}])
      return {id:d.id,en:t.en,ar:t.ar,state:d.state,stock:t.stock,sold,remaining:t.stock-sold,reserved,waitlist:row.count}
    })
  }
  return {fraudSignals,analytics,inventory}
}
