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
export {seed}
