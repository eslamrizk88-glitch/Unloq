const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const code=file=>fs.readFileSync('dist/'+file+'.js','utf8')
const nodes={},document={documentElement:{},addEventListener(){},querySelector(q){return nodes[q]??={showModal(){},close(){}}}}
const ctx=vm.createContext({crypto,structuredClone,document,sessionStorage:{},localStorage:{getItem:k=>ctx.localStorage[k],setItem:(k,v)=>ctx.localStorage[k]=v}})
vm.runInContext([code('engine'),code('mobile'),code('app').split('\ntask(async()=>')[0]].join('\n'),ctx)
const run=(a='state',p={})=>{
 ctx.a=a;ctx.p=p
 const v=vm.runInContext('db=Mobile.act(a,p).view;db',ctx)
 for(const ar of [true,false]){
  vm.runInContext('ar='+ar+';render();switcher();account();studio();requests();feed();details(db.deals[0]);',ctx)
  assert.doesNotMatch(nodes.main.innerHTML,/undefined|NaN/)
 }
 return v
}
const role=id=>run('switch',{id}),desk={id:'desk'}
assert.equal(run().deals[0].quote.price,12599)
role('creator')
const codeId=run('link',desk).links[0].code
role('buyer')
run('visit',{id:codeId})
assert.equal(run('reserve',{...desk,cap:12599,referral:codeId}).deals[0].quote.price,12099)
role('admin');run('close',desk)
role('buyer')
const oid=run('pay',{...desk,total:12099,confirm:true}).orders[0].id
assert.equal(role('creator').links[0].gross,12099)
role('merchant');run('ship',{id:oid,tracking:'ABC'})
role('buyer');run('deliver',{id:oid})
role('finance');run('reconcile',{id:oid,reported:12099});run('settle',{id:oid})
role('admin');assert.equal(run('release',{id:oid}).orders[0].balance,0)
role('buyer');const c=run('case',{id:oid,kind:'return',reason:'test'}).cases[0].id
role('risk');assert.equal(run('resolve',{id:c,reason:'ok',amount:12099}).orders[0].balance,-11400)
role('buyer')
const id=run('request',{title:'Example',target:9000,spec:'test',days:10}).requests[0].id
role('admin');run('simulateInterest',{id})
role('merchant');const bid=run('bid',{id,levels:[[1,8500]],days:4,stock:20}).requests[0].bids[0].id
role('admin');assert.equal(run('approve',{id,bid,reason:'test'}).deals[3].quote.count,0)
assert.equal(run('reset').orders.length,0)
console.log('PASS: mobile role views AR/EN, group price, purchase, referral, shipment, receipt, reconciliation, settlement, full refund, offer review and reset')
