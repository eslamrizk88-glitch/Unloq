// M4 compliance tooling. Rules are versioned data with a source, effective date, owner and an
// independent reviewer. Nothing turns on by itself: a rule is enforced only after review AND an
// explicit activation. Thresholds from the historical brief are test fixtures pending professional review.
import {check} from './rules.js'
export function registry(clock=Date.now){
  const versions=[]
  return {
    versions,
    propose({key,value,source,effective,owner}){
      check(/^[a-z0-9_.-]{3,60}$/.test(key)&&typeof source==='string'&&source.length>3,'INVALID')
      check(Number.isSafeInteger(effective)&&typeof owner==='string','INVALID')
      const v={key,version:versions.filter(x=>x.key===key).length+1,value:structuredClone(value),source,effective,owner,reviewer:null,status:'draft',active:false,ts:clock()}
      versions.push(v);return v
    },
    review(key,version,reviewer,approve){
      const v=versions.find(x=>x.key===key&&x.version===version);check(v&&v.status==='draft','MISSING')
      check(reviewer!==v.owner,'CONFLICT') // no self-review
      v.reviewer=reviewer;v.status=approve?'approved':'rejected';return v
    },
    activate(key,version,operator){
      const v=versions.find(x=>x.key===key&&x.version===version);check(v&&v.status==='approved','UNREVIEWED')
      check(operator!==v.owner,'CONFLICT');v.active=true;return v
    },
    /** The rule in force at time t: latest active, approved version already effective. */
    current(key,t=clock()){
      return versions.filter(x=>x.key===key&&x.active&&x.status==='approved'&&x.effective<=t).at(-1)??null
    }
  }
}
// Seller-facing exports never reveal small cohorts: counts below k are suppressed and totals rounded.
export function sellerExport(rows,k=10){
  return rows.map(r=>r.count<k?{group:r.group,count:'<'+k,revenue:null}:{group:r.group,count:Math.floor(r.count/k)*k,revenue:Math.round(r.revenue/1000)*1000})
}
