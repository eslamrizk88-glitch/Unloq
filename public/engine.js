const fee=99
function groupState(d){
  let q=d.quote
  const hit=q.rows.find(row=>row.price===q.hit?.price)
  return {...q,hit,eligible:!!hit&&!d.waiting&&d.cap>=hit.price}
}
// Keep decimal input exact through break-even calculations.
function forecast(item,rate,buyer,refund,cac,cost,fixed,processing,goal){
  const [i,r,b,f,a,c,x,p,g]=[item,rate,buyer,refund,cac,cost,fixed,processing,goal].map(v=>BigInt(Math.round(v*100)))
  const n=(i*r+10000n*b)*(10000n-f)-(a+c+p)*100000000n
  const count=v=>n>0n?Number((v*100000000n+n-1n)/n):null
  return {net:Number(n)/1e10,breakEven:count(x),target:count(x+g)}
}
