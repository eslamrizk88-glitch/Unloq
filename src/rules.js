export const DAY=86400000, FEE=99
// UNLOQ Plus: optional monthly membership that waives the participation fee on completed orders.
// Price is a placeholder for the owner to confirm; billing is simulated only.
export const PLUS={price:199,days:30}
export class Fault extends Error {
  constructor(code,status=400){ super(code); this.status=status }
}
export function check(condition,reason='INVALID',status=400){
  if(!condition) throw new Fault(reason,status)
}
export function integer(n,lo=1,hi=99999999){
  check(Number.isSafeInteger(n)&&n>=lo&&n<=hi)
  return n
}
export function string(s,max=120){
  check(typeof s==='string' && s.trim() && s.length<=max)
  return s.trim()
}
export function calculate(tiers,caps,baseline=0){
  const rows=tiers.map(([min,price])=>({
    min,price,count:baseline+caps.filter(cap=>cap>=price).length
  }))
  const hit=rows.filter(r=>r.count>=r.min).at(-1)
  return {rows,hit,next:rows[rows.indexOf(hit)+1],count:baseline+caps.length,price:(hit??rows[0]).price}
}
// Net of cumulative customer refunds. Refund the participation fee on a full reversal.
// fee is the participation fee frozen on the order: 99, or 0 when waived by UNLOQ Plus.
export function allocation(total,refund=0,fee=FEE){
  integer(total,100)
  integer(refund,0,total)
  check(fee===FEE||fee===0,'FEE')
  const net=total-refund
  check(net===0||net>fee,'REFUND')
  const item=net?net-fee:0
  const commission=Math.floor((item*500+5000)/10000)
  return {customer:net,merchant:item-commission,platform:net-item+commission,item,commission}
}
export function offer(input){
  const stock=integer(input.stock,1,100000),days=integer(input.days,1,90)
  check(Array.isArray(input.levels)&&input.levels.length>0&&input.levels.length<=6)
  let qty=0,previous=99999999
  const levels=input.levels.map(row=>{
    check(Array.isArray(row)&&row.length===2)
    qty=integer(row[0],qty+1,stock)
    previous=integer(row[1],100,previous-1)
    return [qty,previous]
  })
  return {levels,stock,days}
}
