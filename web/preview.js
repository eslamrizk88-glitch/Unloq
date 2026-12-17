// Private browser preview of UNLOQ. It runs the real src/ modules (rules, market, identity,
// operations, ledger checks) against SQLite compiled to JavaScript, inside this page.
// Test aid only: the demo-accounts panel and stored session must never ship in a production build.
import initSqlJs from 'sql.js/dist/sql-asm.js'
import {files} from './shims/fs.js'
import {connect} from '../src/store.js'
import {createApi} from '../src/api.js'
import {totp} from '../src/security.js'

const KEY='unloq-preview-v1',DIR='/data'
const store={get(){try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}},set(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}},clear(){try{localStorage.removeItem(KEY)}catch{}}}
let api,db,cookie=''
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)}
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const ready=(async()=>{
  globalThis.__unloqSQL=await initSqlJs()
  const saved=store.get()
  if(saved?.db){globalThis.__unloqBytes=unb64(saved.db);for(const [k,v] of Object.entries(saved.files||{}))files.set(k,v);cookie=saved.cookie||''}
  db=connect(DIR)
  api=createApi(db,DIR,{})
  setInterval(()=>{api.tick();save()},30000)
})()
let timer
function save(){clearTimeout(timer);timer=setTimeout(()=>store.set({db:b64(db.db.db.export()),files:Object.fromEntries(files),cookie}),300)}
async function call(payload){
  await ready
  const res={setHeader(n,v){if(n==='Set-Cookie')cookie=(/^uq=([^;]*)/.exec(v)||['',''])[1]}}
  const out=await api.handle(payload,cookie,res)
  save()
  return out
}
const original=globalThis.fetch?.bind(globalThis)
globalThis.fetch=async(url,options)=>{
  if(url!=='/api')return original(url,options)
  const out=await call(JSON.parse(options.body))
  return new Response(JSON.stringify(out.body),{status:out.status,headers:{'Content-Type':'application/json'}})
}

// ---- Demo accounts panel (test aid)
const ar=()=>document.documentElement.lang==='ar'
const t=(en,a)=>ar()?a:en
const names={buyer:['Buyer','مشتري'],buyer2:['Second buyer','مشتري تاني'],merchant:['Merchant','تاجر'],merchant2:['Second merchant','تاجر تاني'],creator:['Creator','صانع محتوى'],admin:['Admin','أدمن'],finance:['Finance','المالية'],risk:['Risk','المخاطر']}
const accounts=()=>(files.get(DIR+'/local-accounts.txt')||'').trim().split('\n').filter(Boolean).map(l=>{const [id,email,password,mfa]=l.split(/\s+/);return {id,email,password,mfa:mfa==='-'?null:mfa}})
async function signIn(a){
  await call({action:'logout'})
  const out=await call({action:'login',email:a.email,password:a.password})
  panel.close()
  if(out.status!==200)return
  document.dispatchEvent(new Event('unloq:refresh'))
  setTimeout(()=>document.querySelector('[data-act="account"]:not([hidden])')?.click(),350)
}
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const panel=document.createElement('dialog'),open=document.createElement('button')
panel.className='demo-panel';open.className='demo-open';open.type='button'
function draw(){
  open.textContent=t('Demo accounts','حسابات التجربة')
  panel.setAttribute('dir',ar()?'rtl':'ltr')
  panel.innerHTML='<h2>'+t('Demo accounts','حسابات التجربة')+'</h2><p>'+t('Private test preview. Everything runs inside this page: no server, no payments, nothing is sent. Data stays in this browser only.','معاينة خاصة للتجربة. كل حاجة شغالة جوه الصفحة دي: مفيش سيرفر ولا دفع ولا رسايل بتتبعت. البيانات بتفضل في المتصفح ده بس.')+'</p>'+
    accounts().map((a,i)=>'<div class="demo-row"><div><b>'+esc(t(...names[a.id]))+'</b><small dir="ltr">'+esc(a.email)+(a.mfa?' · '+t('code','كود')+' <span data-totp="'+i+'">'+totp(a.mfa)+'</span>':'')+'</small></div><button type="button" data-demo="'+i+'">'+t('Sign in','دخول')+'</button></div>').join('')+
    '<p class="demo-note">'+t('Staff actions ask for the password and the code: a fill button appears in that form.','إجراءات فريق العمل بتطلب كلمة المرور والكود: هيظهر زرار تعبئة جوه النموذج.')+'</p><div class="demo-actions"><button type="button" data-demo="reset">'+t('Reset all data','مسح كل البيانات')+'</button><button type="button" data-demo="close">'+t('Close','إغلاق')+'</button></div>'
}
panel.addEventListener('click',async e=>{
  const k=e.target.closest('[data-demo]')?.dataset.demo
  if(k==='close')return panel.close()
  if(k==='reset'){store.clear();return location.reload()}
  if(k!==undefined)signIn(accounts()[+k])
})
open.addEventListener('click',async()=>{await ready;draw();panel.showModal()})
setInterval(()=>{if(panel.open)for(const s of panel.querySelectorAll('[data-totp]'))s.textContent=totp(accounts()[+s.dataset.totp].mfa)},1000)
// Step-up helper: fill password and current code for the signed-in staff account
new MutationObserver(()=>{
  const f=document.querySelector('dialog[open] form[data-form=elevate]')
  if(!f||f.querySelector('.demo-fill'))return
  const b=document.createElement('button');b.type='button';b.className='btn outline full demo-fill';b.textContent=t('Demo: fill password and code','تجربة: املأ كلمة المرور والكود')
  b.onclick=async()=>{
    const r=await call({action:'state'}),me=accounts().find(a=>a.email===r.body.user?.email)
    if(!me?.mfa)return
    f.querySelector('input[name=password]').value=me.password
    f.querySelector('input[name=code]').value=totp(me.mfa)
  }
  f.prepend(b)
}).observe(document.documentElement,{childList:true,subtree:true})
addEventListener('DOMContentLoaded',()=>{draw();document.body.append(open,panel)})
new MutationObserver(()=>{if(!panel.open)draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
