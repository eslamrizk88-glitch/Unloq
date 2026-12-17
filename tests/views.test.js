import {test} from 'node:test'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {strict as assert} from 'node:assert'
import vm from 'node:vm'
import {connect} from '../src/store.js'
import {market} from '../src/market.js'

test('render all role templates in both languages with actual database views',t=>{
 const dir=mkdtempSync(join(tmpdir(),'unloq-template-')),store=connect(dir)
 t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true})})
 const marketApi=market(store)
 const elements={}
 const document={documentElement:{},addEventListener(){},querySelector(q){return elements[q]??={showModal(){},close(){}}}}
 const context=vm.createContext({document,localStorage:{},sessionStorage:{},location:{origin:'http://localhost'},window:{}})
 const code=readFileSync('public/engine.js','utf8')+'\n'+readFileSync('public/app.js','utf8').split('\ntask(async()=>')[0]
 vm.runInContext(code,context)
 const buyer=store.one("SELECT * FROM users WHERE id='buyer'")
 marketApi.act(buyer,'request',{title:'<test>',spec:'A & B',days:3,target:2500})
 for(const user of [null,...store.all('SELECT id,role,name,email FROM users')]){
  context.snapshot=marketApi.snapshot(user)
  for(const lang of [true,false]){
   vm.runInContext('db=snapshot;ar='+lang+';view="home";render()',context)
   assert.match(elements.main.innerHTML,/125.99/)
   assert.match(elements.main.innerHTML,lang?/اشتروا/:/Buy together/)
   for(const expression of ['account()','studio()','feed()','catalog()','requests()']){
    const output=vm.runInContext(expression,context)
    assert.ok(output.length>20)
    assert.doesNotMatch(output,/<test>|undefined|NaN/)
   }
   for(const item of context.snapshot.deals){
    vm.runInContext('details(deal("'+item.id+'"))',context)
    assert.match(elements.dialog.innerHTML,/0.99/)
   }
  }
 }
})
