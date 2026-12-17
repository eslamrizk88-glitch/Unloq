const Mobile=(()=>{
const fee=99, day=86400000
function fixture(id,en,ar,n,stock,levels,seller,spec,watch,days){
  return {id,en,ar,n,stock,levels:levels.map(([min,price])=>[min,Math.round(price*100)+fee]),seller,spec,watch,days}
}
function seed(now=Date.now()){
 const deals=[
  fixture('desk','Studio Desk Kit','طقم المكتب ستوديو',99,150,[[25,135],[50,125],[100,120]],'Northline Supply',['K65 · 30 × 11 cm mechanical keyboard + wireless mouse · US layout','لوحة مفاتيح ميكانيكية K65 بتخطيط أمريكي 30 × 11 سم وماوس لاسلكي'],223,3),
  fixture('phone','Aero One Pro','هاتف إيرو ون برو',999,5000,[[100,1140],[500,1080],[1000,1020],[2500,960],[5000,900]],'Aero Sample Store',['Silver · 256 GB · 6.5″ · unlocked','فضي · 256 جيجابايت · 6.5 بوصة · مفتوح الشبكات'],50000,5),
  fixture('speaker','Pulse Mini','سماعة بالس ميني',18,200,[[25,69],[50,59],[100,49]],'Pulse Audio',['Bluetooth speaker · 16 × 9 cm · orange','سماعة بلوتوث · 16 × 9 سم · برتقالي'],71,2)
 ]
 deals.forEach(d=>{d.end=now+d.days*day;d.cap=null})
 const requests=[['R1','Studio headphones','سماعات رأس ستوديو','USB-C · ANC',84,15000],['R2','Portable projector','بروجيكتور محمول','1080p · HDMI',47,22000],['R3','Travel charger','شاحن سفر','65 W · USB-C',32,4000]].map(([id,en,ar,spec,votes,target])=>({id,en,ar,spec,votes,target,days:10,bids:[]}))
 requests[0].bids=[{seller:'Wave Supply',min:30,price:13599,days:7,stock:120},{seller:'Sonic West',min:40,price:13299,days:10,stock:100}]
 return {deals,requests}
}
const DAY=86400000, FEE=99
class Fault extends Error {
  constructor(code,status=400){ super(code); this.status=status }
}
function check(condition,reason='INVALID',status=400){
  if(!condition) throw new Fault(reason,status)
}
function integer(n,lo=1,hi=99999999){
  check(Number.isSafeInteger(n)&&n>=lo&&n<=hi)
  return n
}
function string(s,max=120){
  check(typeof s==='string' && s.trim() && s.length<=max)
  return s.trim()
}
function calculate(tiers,caps,baseline=0){
  const rows=tiers.map(([min,price])=>({
    min,price,count:baseline+caps.filter(cap=>cap>=price).length
  }))
  const hit=rows.filter(r=>r.count>=r.min).at(-1)
  return {rows,hit,next:rows[rows.indexOf(hit)+1],count:baseline+caps.length,price:(hit??rows[0]).price}
}
// Net of cumulative customer refunds. Refund the coordination fee on a full reversal.
function allocation(total,refund=0){
  integer(total,100)
  integer(refund,0,total)
  const net=total-refund
  check(net===0||net>FEE,'REFUND')
  const item=net?net-FEE:0
  const commission=Math.floor((item*500+5000)/10000)
  return {customer:net,merchant:item-commission,platform:net-item+commission,item,commission}
}
function offer(input){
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
const key='unloq-mobile-private-3'
const id=()=>crypto.randomUUID().replaceAll('-','').slice(0,20)
function fresh(){
 const s=seed()
 s.requests[0].bids=s.requests[0].bids.map(b=>({...b,levels:[[b.min,b.price]],id:id()}))
 return {...s,role:'buyer',links:[],cases:[],orders:[],ledger:[],notes:[],audit:[],exceptions:[],pending:[],flags:[]}
}
function quote(d){return calculate(d.levels,d.cap?[d.cap]:[],d.n)}
function lock(d,at){
 const price=quote(d).hit?.price
 d.end=at
 d.lock={price:price||null,eligible:!!price&&d.cap>=price,until:at+DAY}
}
function book(s,o,n){
 const before=o.net||{customer:0,platform:0,merchant:0}
 const next=allocation(o.total,n)
 s.ledger.unshift({id:s.ledger.length+1,event:n?'refund':'capture',oid:o.id,ts:Date.now(),customer:next.customer-before.customer,merchant:next.merchant-before.merchant,platform:next.platform-before.platform})
 o.net=next;o.balance=next.merchant-(o.paidout||0);o.refunded=n;o.matched=false
 if(n===o.total)o.state='refunded'
 if(o.settlement==='pending')o.settlement=null
}
function run(s,a,p){
 const d=s.deals.find(x=>x.id===p.id),r=s.requests.find(x=>x.id===p.id),o=s.orders.find(x=>x.id===p.id)
 const now=Date.now()
 for(const x of s.deals)if(!x.lock&&x.end<=now)lock(x,x.end)
 const permit=(...roles)=>check(roles.includes(s.role),'FORBIDDEN')
 const tell=(en,ar)=>s.notes.unshift({en,ar,ts:now})
 let result={}
 switch(a){
 case 'state':break
 case 'switch':check(['buyer','merchant','creator','admin','risk','finance'].includes(p.id));s.role=p.id;break
 case 'watch':permit('buyer');d.saved=p.on;break
 case 'reserve':
  permit('buyer');check(!d.paused&&!d.lock,'CLOSED');check(d.n<d.stock,'HOLD')
  d.cap=integer(p.cap);d.via=p.referral
  tell('Free reservation recorded','تم تسجيل الحجز المجاني');break
 case 'undo':permit('buyer');check(!d.lock,'CLOSED');d.cap=null;break
 case 'pause':permit('risk','admin');d.paused=p.on;break
 case 'close':
  permit('admin');check(!d.lock&&!d.paused,'CLOSED');lock(d,now)
  tell('Group closed. Check buyer offers.','تم الإغلاق. راجع عروض المشتري.');break
 case 'pay':{
  permit('buyer');check(!d.paused&&d.lock?.eligible&&d.lock.until>now&&d.lock.price===p.total&&p.confirm,'OFFER')
  if(s.orders.some(v=>v.deal===d.id))break
  const order={id:id(),deal:d.id,total:p.total,created:now,state:'paid',merchant:d.seller,via:d.via}
  book(s,order,0);s.orders.unshift(order);tell('Demo order placed','تم تسجيل الطلب التجريبي');break
 }
 case 'ship':permit('merchant');check(o.state==='paid'&&!s.deals.find(x=>x.id===o.deal).paused,'HOLD');o.tracking=string(p.tracking);o.state='shipped';break
 case 'deliver':permit('buyer');check(o.state==='shipped');o.state='delivered';break
 case 'case':permit('buyer');check(!s.cases.some(x=>x.oid===o.id&&x.status==='open'),'EXISTS')
  s.cases.unshift({id:id(),oid:o.id,body:string(p.reason),kind:p.kind,status:'open'});break
 case 'resolve':{
  permit('risk');const c=s.cases.find(x=>x.id===p.id),order=s.orders.find(x=>x.id===c.oid)
  check(c.status==='open')
  if(p.amount)book(s,order,order.refunded+integer(p.amount))
  c.resolution=string(p.reason);c.status='closed';break
 }
 case 'reconcile':
  permit('finance');o.matched=o.net.customer===p.reported
  if(!o.matched)s.exceptions.unshift({oid:o.id,expected:o.net.customer,reported:p.reported})
  break
 case 'settle':case 'release':
  permit(a==='settle'?'finance':'admin');check(o.matched,'MISMATCH')
  check(o.state==='delivered'&&!o.paidout&&!s.cases.some(x=>x.oid===o.id&&x.status==='open'),'HOLD')
  if(a==='settle')o.settlement='pending'
  else{check(o.settlement==='pending','HOLD');o.paidout=o.net.merchant;o.balance=0;o.settlement='posted'}
  break
 case 'link':permit('creator');if(!s.links.some(l=>l.deal===p.id))s.links.push({code:id(),deal:p.id,clicks:0});break
 case 'visit':{const l=s.links.find(x=>x.code===p.id);if(l)l.clicks++;break}
 case 'request':case 'delete':{
  permit('buyer')
  if(p.id){check(r?.mine&&!r.campaign&&!r.bids.length&&!r.votes,'IN_USE');s.requests.splice(s.requests.indexOf(r),1)}
  if(a==='request')s.requests.unshift({id:p.id||id(),en:string(p.title),ar:p.title,spec:string(p.spec),target:integer(p.target,100),days:integer(p.days,1,90),votes:0,voted:true,mine:true,bids:[]})
  break
 }
 case 'vote':permit('buyer');r.voted=p.on;break
 case 'simulateInterest':permit('admin');r.votes+=10;break
 case 'bid':{
  permit('merchant')
  check(!r.campaign&&r.votes+Number(!!r.voted)>=10)
  const b={...offer(p),seller:'Demo Supply',id:id(),mine:true}
  r.bids=[b,...r.bids.filter(x=>!x.mine)];break
 }
 case 'approve':{
  permit('admin')
  const b=r.bids.find(x=>x.id===p.bid)
  check(!r.campaign&&b&&b.days<=r.days&&b.levels[0][1]<=r.target)
  r.campaign=id();r.reason=string(p.reason)
  s.deals.push({id:r.campaign,en:r.en,ar:r.ar,spec:[r.spec,r.spec],n:0,watch:0,stock:b.stock,levels:b.levels,delivery:b.days,seller:b.seller,end:now+3*DAY,custom:true})
  result.id=r.campaign;break
 }
 case 'apply':permit('buyer');check(!s.merchant,'EXISTS');s.pending.push({uid:id(),company:string(p.company),reference:string(p.reference)});s.merchant={status:'pending'};break
 case 'verify':permit('risk');check(s.pending[0]?.uid===p.id);s.pending=[];s.merchant.status=p.accept?'approved':'rejected';break
 default:throw Error('INVALID')
 }
 if(!['state','switch'].includes(a))s.audit.unshift({action:a,ref:p.id||'',ts:now})
 s.notes=s.notes.slice(0,30);s.audit=s.audit.slice(0,80)
 return result
}
function snapshot(s){
 const v=structuredClone(s)
 v.user={role:s.role,email:'UNLOQ',name:'UNLOQ'}
 for(const d of v.deals){
  d.quote=quote(d);d.mine=true
  d.order=v.orders.find(o=>o.deal===d.id)
  d.refund=d.order?.state==='refunded'
 }
 for(const l of v.links){
  const orders=v.orders.filter(x=>x.via===l.code&&x.net.customer>0)
  l.gross=orders.reduce((n,o)=>n+o.net.customer,0);l.conversions=orders.length
 }
 const flags=new Map()
 for(const o of v.orders){
  let f=flags.get(o.merchant)||{merchant:o.merchant,sales:0,gross:0,refunds:0}
  f.sales++;f.gross+=o.total;f.refunds+=o.refunded;flags.set(o.merchant,f)
 }
 v.flags=[...flags.values()]
 if(s.role==='merchant'){
  v.requests=v.requests.filter(r=>r.votes+Number(!!r.voted)>=10)
  for(const r of v.requests){r.votes=Math.floor((r.votes+Number(!!r.voted))/10)*10;r.bids=r.bids.filter(b=>b.mine);delete r.target}
 }
 return v
}
let fallback=null
function act(a,p={}){
 let state=fallback
 try{state=JSON.parse(localStorage.getItem(key))||fallback}catch{}
 if(!state||a==='reset')state=fresh()
 const result=run(state,a==='reset'?'state':a,p)
 fallback=state
 try{localStorage.setItem(key,JSON.stringify(state))}catch{}
 return {result,view:snapshot(state)}
}
return {act}
})()
