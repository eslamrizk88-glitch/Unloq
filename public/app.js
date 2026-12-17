const $=s=>document.querySelector(s),modal=$('dialog')
// Storage can be blocked (private mode, sandboxed frames); fall back to memory so the app still runs
const memory=()=>Object.create({clear(){for(const k of Object.keys(this))delete this[k]},removeItem(k){delete this[k]}})
const storage=k=>{try{const s=globalThis[k];s.getItem('x');return s}catch{return memory()}}
const keep=storage('localStorage'),temp=storage('sessionStorage')
let db,ar=keep.lang?keep.lang==='ar':true,view='home',slide=0,filter='all',query='',timer
const save=()=>keep.lang=ar?'ar':'en'
const t=(a,b)=>ar?b:a,esc=v=>String(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])),nameOf=d=>esc(ar?d.ar:d.en),fmt=n=>(n<0?'-':'')+'$'+(Math.abs(n)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),money=n=>'<bdi dir="ltr">'+fmt(n)+'</bdi>',num=n=>n.toLocaleString('en-US'),date=v=>new Date(v).toLocaleString(ar?'ar-EG-u-nu-latn':'en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})+' UTC'
const paths={play:'M6 3 21 12 6 21Z',pause:'M8 5v14M16 5v14',heart:'M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',close:'m5 5 14 14M5 19 19 5',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',group:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2q0-4 8-4t8 4v2M17 5q5 3 0 6m2 4q4 1 3 6',person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2Z',home:'M3 10 12 3 21 10v11h-6v-7H9v7H3Z',plus:'M12 5v14M5 12H19',bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',share:'M12 15V3m-5 5 5-5 5 5M5 13H3v8h18v-8h-2',check:'m4 12 5 5L20 6',bag:'M4 8h16l1 13H3ZM8 10V6a4 4 0 0 1 8 0v4',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',menu:'M4 6h16M4 12h16M4 18h16'}
const icon=(k,w=20,f=false)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="'+(f?'currentColor':'none')+'"><path d="'+paths[k]+'"/></svg>'
const btn=(action,body,cl='btn',label='')=>'<button type="button" data-act="'+action+'" class="'+cl+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+body+'</button>',line=(a,b)=>'<div class="spread line"><span>'+a+'</span><strong>'+b+'</strong></div>',panel=x=>'<div class="panel">'+x+'</div>',input=(name,label,value='',type='text',extra='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(type==='number'?'min="0.01" step=".01" max="999999"':'maxlength="80"')+' '+extra+'></label>',form=(action,body,text)=>'<form data-form="'+action+'">'+body+'<button class="btn primary full">'+text+'</button></form>'
function openBox(title,body){modal.innerHTML='<div class="spread modalHead"><h2>'+title+'</h2>'+btn('x',icon('close'),'icon',t('Close','إغلاق'))+'</div><div class="inside">'+body+'</div>';if(!modal.open)modal.showModal();modal.scrollTop=0}
function notice(x){clearTimeout(timer);$('#toast').textContent=x;timer=setTimeout(()=>$('#toast').textContent='',3600)}
function go(v){modal.close();view=v;filter='all';query='';render();window.scrollTo(0,0)}
function render(){
 document.documentElement.lang=ar?'ar':'en';document.documentElement.dir=ar?'rtl':'ltr'
 const nav=[['home','home',t('Explore','استكشف')],['feed','play',t('Reels','فيديوهات')],['requests','group',t('Requests','الطلبات')],['saved','heart',t('Saved','المحفوظات')],['account','person',db.user?t('Account','حسابي'):t('Sign in','دخول')]]
 $('header').innerHTML='<div class="wrap head"><div class="inline">'+btn('home','UNL<span class="ring"></span>Q','brand','UNLOQ')+'<span class="demo">'+t('DEMO','تجريبي')+'</span></div><nav class="links">'+btn('explore',t('Group deals','العروض'),view==='home'?'active':'')+btn('feed',nav[1][2],view==='feed'?'active':'')+btn('requests',nav[2][2],view==='requests'?'active':'')+btn('how',t('How it works','طريقة الشراء'),'')+btn('studio',t('Workspace','مساحة العمل'),view==='studio'?'active':'')+'</nav><div class="inline actions">'+btn('search',icon('search',22),'icon',t('Search','بحث'))+btn('saved',icon('heart',22),'icon deskonly',nav[3][2])+btn('lang',icon('globe',18)+t('العربية','English'),'inline')+btn('account',db.user?icon('person'):nav[4][2],db.user?'profile':'btn primary signin',nav[4][2])+btn('menu',icon('menu',23),'icon menu',t('Menu','القائمة'))+'</div></div>'
 $('.mobile').innerHTML=nav.map(([v,k,l])=>btn(v,icon(k,22)+l,view===v?'active':'')).join('')
 $('footer').innerHTML='<div class="wrap spread"><span>UNLOQ · '+t('Simulation only · No real orders or charges','محاكاة فقط · لا طلبات حقيقية أو مدفوعات')+'</span><div class="row">'+btn('how',t('How it works','طريقة الشراء'),'')+btn('studio',t('Workspace','مساحة العمل'),'')+btn('terms',t('Terms','الشروط والأحكام'),'')+btn('privacy',t('Demo & privacy','خصوصية التجربة'),'')+'</div></div>'
 $('main').innerHTML=view==='home'?hero(db.deals[slide])+catalog():view==='feed'?feed():view==='saved'?catalog():view==='requests'?requests():view==='studio'?studio():account()
 startVideos()
 if(view==='requests'&&db.user?.role==='merchant')$('main').innerHTML=studio()
}
const feeNote=()=>t('Includes $0.99 platform participation fee & standard shipping · No commission from customers · Before tax · Terms apply','يشمل رسوم المشاركة عبر المنصة 0.99 دولار والشحن العادي · لا عمولة على العميل · قبل الضريبة · تطبق الشروط والأحكام')
const stage=d=>d.paused?t('Paused','موقوف'):d.waiting&&!d.lock?t('Waitlisted','قائمة الانتظار'):d.order?d.refund?t('Refunded','مسترد'):t('Demo order','طلب تجريبي'):d.lock?d.lock.eligible&&Date.now()<d.lock.until?t('Offer ready','العرض متاح'):t('Closed','مغلق'):d.cap?t('Reserved','محجوز'):groupState(d).hit?t('Group estimate','سعر متوقع'):t('Minimum pending','في انتظار الحد الأدنى')
const action=d=>d.paused?stage(d):d.lock?stage(d):d.cap?t('Manage reservation','إدارة الحجز'):t('Reserve free','احجز مجانًا')
const img=d=>d.custom?'<div class="center big">'+nameOf(d)+'</div>':'<img alt="'+nameOf(d)+'" src="'+d.id+'.webp">'
function progress(d,light=false){
 const q=groupState(d),r=q.next||q.hit
 return '<div class="meter"><span style="width:'+Math.min(100,r.count/r.min*100)+'%"></span></div><div class="spread"><small>'+icon('group',17)+' '+num(q.count)+' '+t('reserved','حجز')+'</small><small>'+(d.lock?stage(d):q.next?'<b class="'+(light?'':'lime')+'">'+(ar&&r.min-r.count===1?'باقي حجز واحد لسعر':(r.min-r.count)+' '+t('more for','حجز للوصول إلى'))+' '+money(r.price)+'</b>':t('Best tier reached','وصلنا لأفضل شريحة'))+'</small></div>'
}
function hero(d){
 const q=groupState(d)
 return '<section class="hero"><div class="wrap stage"><div class="intro"><div class="eyebrow">'+icon('bolt',17,true)+t('Featured deal','عرض مميز')+'</div><h1>'+t('Buy together.<br><span class="lime">Pay less.</span>','اشتروا سوا.<br><span class="lime">وادفعوا أقل.</span>')+'</h1><p class="tagline">'+t('Reserve free. See the final price. Decide before you pay.','احجز مجانًا، وشوف السعر النهائي قبل ما تقرر تشتري.')+'</p><div class="row">'+btn('detail:'+d.id,icon(d.cap?'check':'group',20)+action(d),'btn primary')+btn('explore',t('Explore deals','كل العروض'),'btn outline')+'</div><div class="note">'+feeNote()+'</div><div class="controls">'+btn('prev',icon('left',17),'icon',t('Previous','السابق'))+db.deals.slice(0,3).map((o,i)=>btn('slide:'+i,'','slide '+(slide===i?'current':''),nameOf(o))).join('')+btn('next',icon('right',17),'icon',t('Next','التالي'))+'</div></div><div class="visual">'+btn('detail:'+d.id,img(d),'product',nameOf(d))+'<div class="info"><div class="spread"><strong>'+nameOf(d)+'</strong><strong class="money">'+money(q.price)+'</strong></div><div class="spread"><small>'+t('Demo · ','تجربة · ')+date(d.end)+'</small><small>'+stage(d)+'</small></div>'+progress(d)+'</div></div></div></section>'
}
function card(d){
 return '<article class="card"><div class="photo '+d.id+'">'+btn('detail:'+d.id,img(d),'pic',nameOf(d))+'<span class="flag">'+stage(d)+'</span>'+btn('watch:'+d.id,icon('heart',19,d.saved),'icon heart',d.saved?t('Unsave','إزالة'):t('Save','حفظ'))+'</div><h3>'+btn('detail:'+d.id,nameOf(d),'')+'</h3><div class="spread"><b class="money">'+money(groupState(d).price)+'</b>'+btn('detail:'+d.id,t('Details','التفاصيل'),'under small')+'</div><small>'+feeNote()+'</small>'+progress(d,true)+'</article>'
}
function catalog(){
 let list=db.deals.filter(d=>(view!=='saved'||d.saved)&&(filter==='all'||filter===d.id)&&(d.en+' '+d.ar+' '+d.spec.join(' ')).toLowerCase().includes(query.toLowerCase()))
 return '<section id="deals" class="wrap catalog"><div class="spread"><h2>'+(view==='saved'?t('Saved deals','العروض المحفوظة'):t('Explore deals','استكشف العروض'))+'</h2><div class="row filters">'+[['all','All','الكل'],['desk','Desk','مكتب'],['phone','Phones','هواتف'],['speaker','Audio','صوتيات']].map(([id,en,arab])=>btn('filter:'+id,t(en,arab),'chip '+(filter===id?'on':''))).join('')+'</div></div>'+(query?btn('clear',esc(query)+' ×','chip pad'):'')+'<div class="grid">'+list.map(card).join('')+'</div>'+(!list.length?'<p class="blank">'+t('No matching deals. Save a deal with the heart or request a product.','لا توجد عروض مطابقة. احفظ عرضًا بعلامة القلب أو اطلب منتجًا.')+'</p>':'')+'<div class="strip spread"><div><h3>'+t('What should we buy together next?','تحب نشتري إيه مع بعض المرة الجاية؟')+'</h3><p>'+t('Suggest a product or support a community request.','اقترح منتجًا أو ادعم طلبًا موجودًا.')+'</p></div>'+btn('new',icon('plus')+t('Request a product','اطلب منتجًا'))+'</div></section>'
}
const terms=()=>t('Virginia demo · One unit. Standard shipping included. The price shown is what you pay before tax. It includes a one-time platform participation fee of $0.99 per completed order. No commission is charged to the customer and there are no hidden charges.','تجربة فرجينيا · قطعة واحدة والشحن العادي مشمول. السعر المعروض هو ما تدفعه قبل الضريبة، ويشمل رسوم مشاركة عبر المنصة 0.99 دولار لمرة واحدة لكل طلب مكتمل. لا توجد عمولة على العميل ولا رسوم مخفية.')+' '+termsLink()+(['merchant','admin','finance','risk'].includes(role())?' '+t('Seller terms: UNLOQ commission is 5% of the item price, paid by the seller.','شروط البائع: عمولة المنصة 5٪ من سعر السلعة ويدفعها البائع.'):'')
const termsLink=()=>t('Terms and conditions apply.','تطبق الشروط والأحكام.')+' '+btn('terms',t('Read the terms','اقرأ الشروط والأحكام'),'under')
const policy=d=>t('Sold and shipped by ','البائع ومسؤول الشحن ')+esc(d.seller)+t(' · Delivery within ',' · التوصيل خلال ')+(d.delivery||7)+t(' days of checkout. Free returns to seller within 14 days of delivery. Fictional terms.',' أيام من الشراء. إرجاع مجاني للبائع خلال 14 يومًا من الاستلام. شروط افتراضية.')
function feed(){
 return '<section class="feed"><div class="top spread"><h2>'+t('Deal reels','فيديوهات العروض')+'</h2>'+btn('home',icon('close'),'icon',t('Close','إغلاق'))+'</div><div class="reels" tabindex="0">'+db.deals.slice(0,3).map((d,i)=>'<article class="reel"><div class="spread topline"><span>'+t('Demo · Swipe up','عرض تجريبي · اسحب لأعلى')+'</span><div class="inline">'+btn('reel:'+((i+2)%3),icon('right',19),'icon flipup',t('Previous','السابق'))+btn('reel:'+((i+1)%3),icon('right',19),'icon flipdown',t('Next','التالي'))+'</div></div><video preload="metadata" muted loop playsinline poster="'+d.id+'.webp" aria-label="'+nameOf(d)+'" src="'+d.id+'.mp4"></video><div><div class="spread"><h3>'+nameOf(d)+'</h3><b class="money">'+money(groupState(d).price)+'</b></div><p>'+stage(d)+' · '+date(d.end)+'</p><p>'+feeNote()+'</p>'+progress(d)+'<div class="row">'+btn('detail:'+d.id,action(d),'btn primary')+btn('play:'+i,icon('pause'),'icon play',t('Play / pause','تشغيل أو إيقاف'))+(!d.lock?btn('share:'+d.id,icon('share'),'icon',t('Share','مشاركة')):'')+'</div></div></article>').join('')+'</div></section>'
}
let observer
function startVideos(){
 observer?.disconnect()
 if(view!=='feed')return
 observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  const v=entry.target
  if(entry.isIntersecting&&!matchMedia('(prefers-reduced-motion: reduce)').matches)v.play().catch(()=>v.onpause())
  else v.pause()
 }),{threshold:0.6})
 document.querySelectorAll('video').forEach(v=>{
  const control=v.parentElement.querySelector('.play')
  v.onpause=()=>control.innerHTML=icon('play')
  v.onplay=()=>control.innerHTML=icon('pause')
  v.onclick=()=>v.paused?v.play().catch(()=>v.onpause()):v.pause()
  v.onpause()
  observer.observe(v)
 })
}

function details(d){

 const q=groupState(d),id=d.id
 let top='<div class="photo '+id+'">'+img(d).replace('<img','<img class="thumb"')+'</div><div class="spread"><strong class="money">'+(d.lock&&!d.lock.price?'—':money(d.lock&&!d.order&&d.lock.pay<d.lock.price?d.lock.pay:q.price))+'</strong>'+stage(d)+'</div>'+(d.lock&&!d.order&&d.lock.pay<d.lock.price?'<p class="small">'+t('Your UNLOQ Plus price · group price ','سعرك مع UNLOQ Plus · سعر المجموعة ')+money(d.lock.price)+'</p>':'')+'<p class="small">'+esc(d.spec[+ar])+'</p>'
 let body=''
 if(d.paused&&!d.order){body=panel(t('Group under review','الحملة قيد المراجعة'))+(d.cap&&!d.lock?btn('undo:'+id,t('Withdraw','إلغاء الحجز'),'btn full'):'')}else if(!d.lock){
  body=(temp[d.id]?'<p>'+t('Creator link · no reward paid','رابط صانع محتوى · بدون مكافأة')+'</p>':'')+'<div class="panel">'+q.rows.map(r=>line(num(r.min)+t(' reservations',' حجز')+' · '+num(r.count)+t(' eligible',' مؤهل'),(q.hit===r?icon('check',17):'')+money(r.price))).join('')+'</div><p class="small">'+num(q.count)+' / '+num(d.stock)+t(' reserved · ',' حجز · ')+num(d.watch+Number(!!d.saved))+t(' following · Closes ',' متابع · الإغلاق ')+date(d.end)+'</p>'
  body+=form('reserve:'+id,input('cap',t('Your maximum including the fee (USD)','أقصى سعر شامل الرسوم بالدولار'),((d.cap??q.price)/100).toFixed(2),'number')+'<p class="small">'+t('Free to join or withdraw before close. If the price exceeds your limit, you get no offer. No automatic purchase.','الحجز والانسحاب مجانًا قبل الإغلاق. لو السعر عدى حدك مش هيجيلك عرض. الشراء اختياري.')+'</p>',!db.user?t('Sign in to reserve','سجّل الدخول للحجز'):d.cap?t('Update price limit','تحديث الحد الأقصى'):q.count>=d.stock?t('Join free waitlist','انضم لقائمة الانتظار'):t('Confirm free reservation','تأكيد الحجز المجاني'))
  if(d.cap)body+=btn('undo:'+id,t('Withdraw reservation','إلغاء الحجز'),'btn outline full')
  body+='<div class="row">'+btn('watch:'+id,icon('heart',18,d.saved)+t(d.saved?'Saved':'Save',d.saved?'محفوظ':'حفظ'),'btn outline')+btn('share:'+id,icon('share',18)+t('Share','مشاركة'),'btn outline')+'</div>'
 }else if(d.order){
  body=panel(line(t('Demo receipt','إيصال تجريبي'),'UQ-'+d.order.id.slice(-8))+line(t('Status','الحالة'),stage(d))+line(t('Total','الإجمالي'),money(d.order.total))+line(t('Refunded','المسترد'),money(d.order.refunded)))+(d.refund?'':btn('account',t('Track or report','التتبع أو الإبلاغ'),'btn outline full'))
 }else if(d.lock.eligible&&Date.now()<d.lock.until){
  const pay=d.lock.pay??q.price,waived=pay<q.price
  body=panel(line(t('Item × 1','قطعة واحدة'),money(q.price-fee))+(waived?line(t('Participation fee · waived with UNLOQ Plus','رسوم المشاركة · معفاة باشتراك UNLOQ Plus'),'<s>'+money(fee)+'</s> '+money(0)):line(t('Platform participation fee (once)','رسوم المشاركة عبر المنصة (مرة واحدة)'),money(fee)))+line(t('Commission from customer','عمولة على العميل'),money(0))+line(t('Shipping + simulated tax','الشحن والضريبة الافتراضية'),money(0))+line(t('Final demo total','الإجمالي التجريبي'),money(pay)))+'<p>'+t('Offer expires ','العرض ينتهي ')+date(d.lock.until)+'</p><p>'+policy(d)+'</p>'+evidence(d)+btn('pay:'+id+':'+pay,t('Simulate payment · ','محاكاة دفع · ')+money(pay),'btn primary full')
 }else body=panel(!d.lock.price?t('Minimum missed. No charge.','لم يكتمل العدد. لا توجد رسوم.'):!d.lock.eligible?t('No qualifying reservation for you. No charge.','ليس لديك حجز مؤهل. لا توجد رسوم.'):t('Offer expired. No charge.','انتهى العرض دون تحصيل.'))
 openBox(nameOf(d),top+'<p class="small">'+terms()+'</p>'+body+(!d.lock?'<p class="small">'+policy(d)+'</p>'+'':btn('studio',t('Workspace','مساحة العمل'),'btn outline full')))
}
const evidence=d=>d.terms?'<p class="small">'+t('Terms version ','نسخة الشروط ')+(d.evidence?.version||1)+' · <bdi dir="ltr">#'+d.terms.slice(0,10)+'</bdi> · '+t('Paying records your consent to these exact offer terms and to the UNLOQ terms and conditions.','الدفع يسجّل موافقتك على شروط هذا العرض وعلى الشروط والأحكام.')+'</p>':''
function success(d,prior){
 const q=groupState(d),drop=prior-q.price
 openBox(t('Reservation saved','تم تسجيل الحجز'),'<div class="panel good" role="status"><h3>'+nameOf(d)+'</h3><div class="big">'+money(q.price)+'</div>'+ (drop>0?'<b>'+t('Your reservation lowered the group estimate by ','حجزك خفّض السعر المتوقع لكل شخص بمقدار ')+money(drop)+'</b>':stage(d))+'<p>'+num(q.count)+t(' reserved · ',' حجز · ')+t('Your limit ','حدك الأقصى ')+money(d.cap)+'</p></div><p>'+(d.waiting?t('Waitlisted. This does not count toward a tier.','أنت على قائمة الانتظار ولا يضاف حجزك للعدد.'):q.eligible?t('You qualify at this estimate.','حجزك مؤهل بالسعر الحالي.'):t('Waiting for a qualifying tier.','في انتظار الوصول لشريحة تناسب حدك.'))+' '+t('No payment. You decide when the group closes.','لم تُحصّل رسوم. القرار ليك وقت إغلاق الحملة.')+'</p><p class="small">'+feeNote()+'</p>'+btn('share:'+d.id,icon('share')+t('Preview invitation','معاينة الدعوة'),'btn primary full')+btn('account',t('My reservations','حجوزاتي'),'btn full')+btn('undo:'+d.id,t('Undo reservation','تراجع عن الحجز'),'btn outline full'))
}
function share(d){
 const q=groupState(d),msg='UNLOQ · '+t('Demo only','تجربة فقط')+'\n'+nameOf(d)+' · '+(q.hit?t('Estimate','تقديري'):t('Conditional','مشروط'))+' '+fmt(q.price)+'\n'+feeNote()+'\n'+t('Closes ','الإغلاق ')+date(d.end)+'\n'+location.origin+location.pathname+'#'+d.id
 openBox(t('Invite preview','معاينة الدعوة'),'<textarea readonly rows="7" id="copy">'+msg+'</textarea><p class="small">'+t('Local link for testing. No invitations are sent.','رابط محلي للاختبار فقط. لن يتم إرسال دعوات.')+'</p>'+btn('copy',t('Copy text','نسخ النص'),'btn primary full')+btn('detail:'+d.id,t('Back to deal','الرجوع للعرض'),'btn outline full'))
}
function requests(){
 return '<section class="wrap section"><div class="spread"><h2>'+t('Product requests','طلبات المنتجات')+'</h2>'+btn('new',icon('plus')+t('Request a product','اطلب منتجًا'),'btn primary')+'</div><p>'+t('Support a request for free. If an offer is approved, you choose whether to reserve.','ادعم الطلب مجانًا. بعد اعتماد العرض، تقدر تختار إن كنت هتحجز.')+'</p><div class="list">'+db.requests.map(r=>'<article class="box spread"><div><h3>'+nameOf(r)+'</h3><p>'+'<span dir="auto">'+esc(r.spec)+'</span>'+' · VA · '+r.days+t(' days',' أيام')+'</p><span>'+(r.target?t('Target incl. fee ','المستهدف شامل الرسوم '):'')+(r.target?money(r.target)+' · ':'')+(r.votes+Number(!!r.voted))+t(' interested',' مهتم')+'</span></div><div class="row">'+(r.campaign?btn('detail:'+r.campaign,t('View deal','عرض الحملة')):btn('vote:'+r.id,icon(r.voted?'check':'plus',17)+t(r.voted?'Supported':'Support',r.voted?'إلغاء الدعم':'ادعم الطلب'),r.voted?'btn primary':'btn outline')+(r.mine?btn('edit:'+r.id,t('Edit','تعديل'),'under')+btn('remove:'+r.id,t('Delete','حذف'),'under warn'):''))+'</div></article>').join('')+'</div>'+btn('studio',t('Workspace','مساحة العمل'),'btn outline pad')+'</section>'
}
function newRequest(r){
 openBox(t('Product request','طلب منتج'),form('request:'+(r?.id||''),input('title',t('Brand & model','اسم المنتج والموديل'),r?.en||'')+input('spec',t('Exact specification','وصف المواصفات'),r?.spec||'')+input('target',t('Maximum incl. fee, USD','الحد الأقصى شامل الرسوم بالدولار'),r?r.target/100:'','number')+input('days',t('Delivery window in days','مدة التوصيل بالأيام'),r?.days||7,'number')+'<p class="small">'+t('Virginia pilot. Use fictional public product details only. Your limit stays private.','فرجينيا فقط. أدخل وصفًا تجريبيًا للعرض على المستخدمين. الحد الأقصى خاص.')+'</p><div id="matches" class="row"></div>',t('Save request','حفظ الطلب')))
 const f=$('dialog form');f.elements.title.oninput=e=>{let v=e.target.value.trim().toLowerCase();$('#matches').innerHTML=v?db.requests.filter(o=>o!==r&&(o.en+' '+o.ar).toLowerCase().includes(v)).map(o=>btn('requests',t('Similar · ','طلب مشابه · ')+nameOf(o),'under')).join(''):''}
}
function calc(){
 let fields=[['Item USD','سعر السلعة',120],['Commission %','العمولة ٪',5],['Buyer fee','رسوم المشتري',.99],['Full refunds %','الاسترداد ٪',8],['Acquisition / order','اكتساب العميل',3.25],['Other cost / order','تكاليف أخرى للطلب',1.2],['Monthly fixed','تكاليف شهرية ثابتة',2400],['Processing paid by us','معالجة على المنصة',0],['Profit target','الربح المستهدف',10000],['Orders / month','طلبات الشهر',1500]]
 openBox(t('Profit calculator','حاسبة الأرباح'),'<p class="small">'+t('Monthly USD forecast before tax. Costs apply to every paid order. Refunded orders earn no fees. This does not change deals.','توقع شهري بالدولار قبل الضرائب. التكاليف على كل طلب مدفوع، ولا إيراد للطلبات المستردة. لا يؤثر على العروض.')+'</p><div id="results" class="panel good" aria-live="polite"></div><div id="vars" class="twos">'+fields.map(([e,a,v],i)=>input('x'+i,t(e,a),db.calc?.[i]??v,'number').replace('min="0.01"','min="0"').replace('999999"',i===1||i===3?'100"':'99999999"')).join('')+'</div>')
 function refresh(){
  const nodes=[...modal.querySelectorAll('input')],vals=nodes.map(x=>+x.value)
  if(nodes.some(n=>!n.validity.valid)||!Number.isInteger(vals[9])){$('#results').innerText=t('Check amounts and order count.','راجع القيم وعدد الطلبات.');return}
  db.calc=vals
  const r=forecast(...vals)
  $('#results').innerHTML=line(t('Contribution per order','مساهمة الطلب'),'USD '+r.net.toFixed(4))+line(t('Monthly profit','ربح الشهر'),money(Math.round((vals[9]*r.net-vals[6])*100)))+(r.net>0?line(t('Orders to break even','طلبات التعادل'),num(r.breakEven))+line(t('Orders for target','طلبات لتحقيق الهدف'),num(r.target)):t('No break-even at these assumptions.','لا يمكن تحقيق التعادل بهذه القيم.'))
 }
 $('#vars').oninput=refresh;refresh()
}
const TERMS_VERSION='1.0',TERMS_DATE='2026-12-17'
const TERMS=[
 ['About UNLOQ','عن UNLOQ','UNLOQ is a platform that coordinates group purchases and product requests between buyers and independent sellers. Each seller is responsible for its product, description, stock, shipping, warranty and returns. UNLOQ does not hold your money as a balance.','UNLOQ منصة تنسّق الشراء الجماعي وطلبات المنتجات بين المشترين والبائعين المستقلين. كل بائع مسؤول عن منتجه ووصفه ومخزونه وشحنه وضمانه والإرجاع. لا تحتفظ UNLOQ بأموالك كرصيد.'],
 ['Free reservations','الحجز مجاني','Reserving is free and does not oblige you to buy. You set the maximum you are willing to pay for one unit and can edit or withdraw before the campaign closes. Saving, following or voting never counts as a reservation. Nothing is ever purchased automatically.','الحجز مجاني ولا يلزمك بالشراء. تحدد أقصى سعر تقبله لقطعة واحدة، ويمكنك التعديل أو الانسحاب قبل إغلاق الحملة. الحفظ أو المتابعة أو التصويت لا يُحتسب حجزًا. لا تتم أي عملية شراء تلقائيًا.'],
 ['Group price','سعر المجموعة','When a campaign closes, everyone eligible receives the lowest price tier that reached its minimum. That price is fixed at close and is never increased afterwards. If no tier qualifies, the campaign ends and nobody pays anything.','عند إغلاق الحملة يحصل كل المؤهلين على أقل شريحة سعر اكتمل حدها الأدنى. يُثبَّت هذا السعر عند الإغلاق ولا يُرفع بعد ذلك. إذا لم تكتمل أي شريحة تنتهي الحملة دون أن يدفع أحد شيئًا.'],
 ['Prices and fees','الأسعار والرسوم','The price shown includes the item, standard shipping and a platform participation fee of $0.99, charged once per completed order. No commission is charged to the customer. Sellers pay UNLOQ a separate commission under their seller agreement; it is never added to your price. Taxes, where applicable, are shown separately before you pay. There are no hidden charges.','السعر المعروض يشمل السلعة والشحن العادي ورسوم مشاركة عبر المنصة قدرها 0.99 دولار تُحصَّل مرة واحدة لكل طلب مكتمل. لا توجد عمولة على العميل. يدفع البائعون للمنصة عمولة منفصلة وفق اتفاقية البائع، ولا تُضاف أبدًا إلى سعرك. الضرائب إن وُجدت تظهر منفصلة قبل الدفع. لا توجد رسوم مخفية.'],
 ['UNLOQ Plus (optional)','اشتراك UNLOQ Plus (اختياري)','UNLOQ Plus is an optional monthly membership. While it is active, the participation fee is waived on your completed orders. It never changes group prices, tier counts, stock or eligibility, and non-members never pay more. Cancelling stops renewal; benefits continue until the end of the period already paid. Plus is not required to reserve or buy.','اشتراك UNLOQ Plus اشتراك شهري اختياري. طوال مدة تفعيله تُعفى طلباتك المكتملة من رسوم المشاركة. لا يغيّر أسعار المجموعة أو عدد الحجوزات أو المخزون أو الأهلية، ولا يدفع غير الأعضاء أكثر. الإلغاء يوقف التجديد وتستمر المزايا حتى نهاية الفترة المدفوعة. الاشتراك ليس شرطًا للحجز أو الشراء.'],
 ['Paying for an offer','الدفع','You pay only if you accept the final offer before it expires. Each buyer may place one order per campaign. When you pay, the exact offer terms you accepted are recorded with your order.','تدفع فقط إذا قبلت العرض النهائي قبل انتهاء مدته. لكل مشترٍ طلب واحد في كل حملة. عند الدفع تُسجَّل شروط العرض التي وافقت عليها مع طلبك.'],
 ['Shipping and delivery','الشحن والتوصيل','The seller ships within the delivery time stated on the offer and adds tracking where available. Please confirm delivery in your account when your order arrives.','يشحن البائع خلال مدة التوصيل المذكورة في العرض ويضيف رقم التتبع إن وُجد. يرجى تأكيد الاستلام من حسابك عند وصول الطلب.'],
 ['Returns, refunds and disputes','الإرجاع والاسترداد والشكاوى','You may return an item to the seller within 14 days of delivery. You can open a return, damage or non-delivery case from your order; the risk team reviews it. On a full refund, the participation fee is refunded too.','يمكنك إرجاع السلعة للبائع خلال 14 يومًا من الاستلام. يمكنك فتح شكوى إرجاع أو تلف أو عدم استلام من طلبك ويراجعها فريق المخاطر. عند الاسترداد الكامل تُرَد رسوم المشاركة أيضًا.'],
 ['Creators and referrals','صناع المحتوى والإحالات','Referral links are for attribution only. There are no rewards for recruiting, no chain referrals and no paid lotteries or draws.','روابط الإحالة للتتبع فقط. لا توجد مكافآت مقابل جذب أشخاص، ولا إحالات متسلسلة، ولا سحوبات أو يانصيب مدفوع.'],
 ['Accounts and security','الحساب والأمان','Use your own account and a verified email. Keep your password private. Staff accounts use two-step verification for sensitive actions.','استخدم حسابك الشخصي وبريدًا مؤكدًا. حافظ على سرية كلمة المرور. حسابات فريق العمل تستخدم التحقق بخطوتين للإجراءات الحساسة.'],
 ['Privacy and your data','الخصوصية وبياناتك','You can download a copy of your data or request deletion from your account. Order and payment records are kept as required for accounting. Sellers never see other buyers\' identities or price limits.','يمكنك تنزيل نسخة من بياناتك أو طلب حذف حسابك من صفحة حسابي. تُحفظ سجلات الطلبات والمدفوعات وفق متطلبات المحاسبة. لا يرى البائع هوية المشترين الآخرين ولا حدود أسعارهم.'],
 ['Fair use','الاستخدام العادل','Fake reservations, fraud and misuse are not allowed. After review, UNLOQ may pause a campaign or account to protect buyers and sellers.','لا يُسمح بالحجوزات الوهمية أو الاحتيال أو إساءة الاستخدام. بعد المراجعة يجوز لـ UNLOQ إيقاف حملة أو حساب لحماية المشترين والبائعين.'],
 ['Changes to these terms','تعديل الشروط','We may update these terms. The version and date are shown below. Changes never apply to an order you have already confirmed.','قد نحدّث هذه الشروط، ويظهر رقم النسخة وتاريخها أدناه. لا تسري التعديلات على أي طلب أكّدته بالفعل.']
]
function termsPage(){
 openBox(t('Terms and conditions','الشروط والأحكام'),'<p><b>'+t('These terms and conditions apply to every use of UNLOQ, including reservations, requests and orders.','تطبق هذه الشروط والأحكام على كل استخدام لمنصة UNLOQ، بما في ذلك الحجوزات والطلبات والمشتريات.')+'</b></p>'+
  TERMS.map(([e,a,txt,arab],i)=>'<details '+(i===0||i===3?'open':'')+'><summary class="help">'+t(e,a)+'</summary><p>'+t(txt,arab)+'</p></details>').join('')+
  '<p class="small">'+t('Version ','النسخة ')+TERMS_VERSION+' · '+t('Effective ','سارية من ')+'<bdi dir="ltr">'+TERMS_DATE+'</bdi></p>'+btn('explore',t('Explore group deals','تصفح العروض'),'btn primary full'))
}
function help(){
 let items=[['Reserve for free','احجز مجانًا','Set your maximum for one unit. A saved deal or vote never counts as a reservation. Withdraw or edit until the deadline.','حدد أقصى سعر لقطعة واحدة. الحفظ والتصويت لا يُحتسبان كحجز. يمكنك التعديل أو الانسحاب قبل انتهاء الحملة.'],['Unlock a group price','اخفض سعر المجموعة','Each tier counts reservations that cover its price. Everyone eligible gets the lowest tier that meets its minimum. If none qualifies, the group expires for free.','كل شريحة تُحسب بحسب الحجوزات التي تغطي سعرها. كل المؤهلين يحصلون على أقل سعر تحقق شرطه. إن لم تكتمل أي شريحة ينتهي العرض بلا رسوم.'],['Decide at checkout','قرّر وقت الشراء','You have 24 hours after closing to accept a qualifying offer. No one is charged automatically. All payments here are simulated.','أمامك 24 ساعة بعد إغلاق الحملة لقبول العرض المؤهل. لا خصم تلقائي وكل المدفوعات هنا افتراضية.']]
 openBox(t('How it works','طريقة الشراء'),items.map(([e,a,txt,arab],i)=>'<details '+(!i?'open':'')+'><summary class="help">'+t(e,a)+'</summary><p>'+t(txt,arab)+'</p></details>').join('')+'<p class="small">'+terms()+'</p>'+btn('explore',t('Explore group deals','تصفح العروض'),'btn primary full'))
}
function confirmBox(text,act){openBox(t('Confirm demo action','تأكيد الإجراء التجريبي'),'<p>'+text+'</p>'+btn(act,t('Confirm','تأكيد'),'btn primary full')+btn('x',t('Cancel','إلغاء'),'btn outline full'))}
const roles={
  buyer:['Customer','المشتري'],merchant:['Merchant','المورد'],admin:['Administration','الإدارة'],
  risk:['Risk & compliance','المخاطر والالتزام'],finance:['Finance','المالية'],creator:['Creator','صانع المحتوى']
}
const stateName=s=>({paid:t('Paid in demo','دفع تجريبي'),shipped:t('Shipped','تم الشحن'),delivered:t('Delivered','تم الاستلام'),refunded:t('Refunded','مسترد'),pending:t('Pending','قيد المراجعة'),approved:t('Approved','معتمد'),rejected:t('Rejected','مرفوض'),posted:t('Posted','مسجل'),open:t('Open','مفتوح'),closed:t('Closed','مغلق')})[s]||esc(s)
const deal=id=>db.deals.find(d=>d.id===id)
const section=(title,body)=>'<section class="wrap section"><div class="spread"><h2>'+title+'</h2><div class="row">'+btn('refresh',t('Refresh','تحديث'),'btn outline')+(db.user?btn('logout',t('Sign out','خروج'),'under'):'')+'</div></div>'+body+'</section>'
const group=(title,items)=>'<h3 class="pad">'+title+'</h3><div class="list">'+(items.join('')||'<p>'+t('Nothing here yet.','لا توجد عناصر حاليًا.')+'</p>')+'</div>'
const box=(title,desc,buttons='')=>'<div class="box spread"><div><strong>'+title+'</strong><p class="small">'+desc+'</p></div><div class="row">'+buttons+'</div></div>'
const role=()=>db?.user?.role
const workspaceTitle=()=>t(...roles[role()])+' · '+esc(db.user.name)
let pendingDeal=''
function auth(signup=false){
 const name=signup?input('name',t('Display name','اسم العرض')):''
 return '<div class="auth"><h3>'+t(signup?'Create local account':'Sign in',signup?'إنشاء حساب محلي':'تسجيل الدخول')+'</h3><p>'+t('Use fictional data only. Test roles and random passwords are in ','استخدم بيانات تجريبية فقط. حسابات الأدوار وكلمات المرور العشوائية موجودة في ')+'<bdi>data/local-accounts.txt</bdi></p>'+
 form(signup?'signup':'login',name+input('email',t('Email','البريد الإلكتروني'),signup?'':'buyer@unloq.test','email')+input('password',t('Password · 12+ characters','كلمة المرور · 12 حرفًا على الأقل'),'','password','minlength="12"'),t(signup?'Create account':'Sign in',signup?'إنشاء حساب':'دخول'))+btn(signup?'login':'signup',t(signup?'Use existing account':'Register as buyer',signup?'لدي حساب':'إنشاء حساب مشتري'),'under pad')+(signup?'':' '+btn('forgot',t('Forgot password','نسيت كلمة المرور'),'under pad'))+'</div>'+(signup?'<p class="small">'+t('By creating an account you agree to the terms and conditions.','بإنشاء حساب أنت توافق على الشروط والأحكام.')+' '+btn('terms',t('Read the terms','اقرأ الشروط والأحكام'),'under')+'</p>':'')
}
function orderRow(o){
 const d=deal(o.deal),r=role()
 let buttons=btn('detail:'+d.id,t('Details','التفاصيل'),'under')
 let info=stateName(o.state)+' · '+money(o.total-o.refunded)+(o.tracking?' · <span dir="ltr">'+esc(o.tracking)+'</span>'+(o.state==='shipped'&&o.carrier?' · '+({in_transit:t('In transit (test carrier)','في الطريق (ناقل تجريبي)'),unknown:t('Not found at test carrier','مش موجود عند الناقل التجريبي'),manual:t('Tracking entered by seller','رقم تتبع من البائع')})[o.carrier]:''):'')
 if(o.refunded)info+=' · '+t('Refund ','مسترد ')+money(o.refunded)
 if(r==='buyer'){
  if(o.state==='shipped')buttons+=btn('deliver:'+o.id,t('Confirm delivery','تأكيد الاستلام'))
  if(o.state!=='refunded')buttons+=btn('case:'+o.id,t('Return or report','إرجاع أو شكوى'),'btn outline')
 }else{
  info+=' · '+(o.balance<0?'<b class="warn">'+t('Seller owes ','مديونية على البائع ')+money(-o.balance)+'</b>':t('Seller balance ','رصيد البائع ')+money(o.balance))
  if(o.settlement)info+=' · '+stateName(o.settlement)
  if(r==='merchant'&&o.state==='paid')buttons+=btn('ship:'+o.id,t('Ship','شحن'))
  if(r==='finance'){
   buttons+=btn('reconcile:'+o.id,t('Match payment','مطابقة الدفع'),'btn outline')
   if(o.matched&&o.state==='delivered'&&!o.settlement)buttons+=btn('settle:'+o.id,t('Prepare payout','إعداد تسوية'))
  }
  if(r==='admin'&&o.settlement==='pending')buttons+=btn('release:'+o.id,t('Approve settlement','اعتماد التسوية'))
 }
 return box(nameOf(d)+' · <bdi>#'+o.id.slice(-8)+'</bdi>',info,buttons)
}
function cases(){
 return group(t('Cases and returns','الشكاوى والمرتجعات'),db.cases.map(c=>box('#'+c.oid.slice(-8)+' · '+stateName(c.status),esc(c.body)+(c.resolution?' · '+esc(c.resolution):''),role()==='risk'&&c.status==='open'?btn('resolve:'+c.id,t('Review','مراجعة')):'')))
}
function alerts(){return group(t('Notifications','الإشعارات'),db.notes.map(n=>box(nameOf(n),date(n.ts))))}
// Account controls shared by every signed-in role
function plusBox(){
 const p=db.plus;if(!p)return ''
 const price=money(p.price)
 if(p.active)return group('UNLOQ Plus',[box(t('Member','عضو'),(p.canceled?t('Cancelled · benefits until ','ملغي · المزايا سارية حتى '):t('Renews ','يتجدد ')+t('(simulated) ','(تجربة) '))+date(p.until)+' · '+t('Saved so far ','وفّرت لحد دلوقتي ')+money(p.saved),p.canceled?btn('plus:on',t('Keep Plus','استمرار الاشتراك')):btn('plusOff',t('Cancel','إلغاء'),'btn outline'))])
 return group('UNLOQ Plus',[box(price+t(' / month · optional',' شهريًا · اختياري'),t('No participation fee on your completed orders. Same group prices for everyone. Cancel anytime. Simulation: no card is charged.','بدون رسوم مشاركة على طلباتك المكتملة. نفس أسعار المجموعة للجميع. تقدر تلغي في أي وقت. تجربة: لا يتم خصم أي مبلغ.'),btn('plusInfo',t('Learn more','اعرف أكتر'),'btn outline'))])
}
function plusInfo(){
 const p=db.plus,rows=[
  [t('No participation fee','بدون رسوم مشاركة'),t('Members pay $0 instead of $0.99 on every completed order while the membership is active.','الأعضاء بيدفعوا 0 بدل 0.99 دولار على كل طلب مكتمل طول فترة الاشتراك.')],
  [t('Same price for everyone','نفس السعر للكل'),t('Plus never changes group prices, tier counts, stock or who qualifies. Non-members never pay more.','Plus مبيغيّرش أسعار المجموعة ولا عدد الحجوزات ولا المخزون ولا مين مؤهل. غير الأعضاء مش بيدفعوا أكتر.')],
  [t('Worth it if you buy often','مفيد لو بتشتري كتير'),t('At '+fmt(p.price)+' a month it pays for itself from the third completed order in a month.','بسعر '+fmt(p.price)+' في الشهر بيغطي نفسه من تالت طلب مكتمل في الشهر.')],
  [t('Cancel anytime','إلغاء في أي وقت'),t('Cancelling stops renewal. Benefits stay until the end of the paid month.','الإلغاء بيوقف التجديد، والمزايا بتفضل لحد آخر الشهر المدفوع.')]]
 openBox('UNLOQ Plus','<div class="panel">'+rows.map(([a,b])=>'<p><b>'+a+'</b><br>'+b+'</p>').join('')+'</div><p class="small">'+t('Simulation: joining records a membership but charges nothing. Terms and conditions apply.','تجربة: الاشتراك بيتسجل من غير خصم أي مبلغ. تطبق الشروط والأحكام.')+' '+btn('terms',t('Read the terms','اقرأ الشروط والأحكام'),'under')+'</p>'+btn('plus:on',t('Join UNLOQ Plus · ','اشترك في UNLOQ Plus · ')+money(p.price)+t(' / month',' شهريًا'),'btn primary full')+btn('x',t('Not now','مش دلوقتي'),'btn outline full'))
}
function selfService(){
 const u=db.user
 return plusBox()+group(t('Account and privacy','الحساب والخصوصية'),[
  box(t('Email','البريد'),'<bdi>'+esc(u.email)+'</bdi> · '+(u.verified?t('Confirmed','مؤكد'):'<b class="warn">'+t('Not confirmed','غير مؤكد')+'</b>'),u.verified?'':btn('verifyEmail',t('Confirm','تأكيد'))),
  ...(u.mfa?[box(t('Two-step sign-in','التحقق بخطوتين'),!u.mfa.enrolled?t('Required for staff actions','مطلوب لإجراءات فريق العمل'):u.mfa.until>Date.now()?t('Verified until ','مؤكد حتى ')+date(u.mfa.until):t('On · confirm before staff actions','مفعّل · أكّد قبل إجراءات فريق العمل'),btn(u.mfa.enrolled?'elevate':'mfaSetup',u.mfa.enrolled?t('Verify now','تأكيد الآن'):t('Set up','إعداد'),'btn outline'))]:[]),
  box(t('Email copies of notices','نسخة بريد من الإشعارات'),(u.prefs?.email?t('On','مفعّل'):t('Off','متوقف'))+' · '+t('Local outbox only','صندوق محلي فقط'),btn('prefs',u.prefs?.email?t('Turn off','إيقاف'):t('Turn on','تشغيل'),'btn outline')),
  box(t('Your data','بياناتك'),t('Download a copy or ask for deletion','تنزيل نسخة أو طلب حذف'),btn('export',t('Download','تنزيل'),'btn outline')+(['buyer','creator'].includes(u.role)?btn('erase',t('Delete account','حذف الحساب'),'under warn'):''))
 ])+group(t('Local mailbox · nothing is sent','صندوق الرسائل المحلي · مفيش إرسال'),(db.mailbox||[]).map(x=>box(esc(x.subject),date(x.ts)+(x.kind==='verify'&&!u.verified?' · '+t('Contains your confirmation code','فيه كود التأكيد'):''),x.kind==='verify'&&!u.verified?btn('verifyEmail',t('Use code','استخدم الكود'),'btn outline'):'')))
}
function account(){
 if(!db.user)return section('UNLOQ',auth())
 if(role()!=='buyer')return studio()
 const reservations=db.deals.filter(d=>d.cap&&!d.order).map(d=>box(nameOf(d),stage(d)+' · '+t('Max ','الحد ')+money(d.cap),btn('detail:'+d.id,t('Open','عرض'))))
 return section(workspaceTitle(),(db.user.verified?'':'<div class="panel warnbox" role="status">'+t('Confirm your email to reserve, pay or request products.','أكّد بريدك علشان تقدر تحجز أو تدفع أو تطلب منتجات.')+' '+btn('verifyEmail',t('Confirm email','تأكيد البريد'),'under')+'</div>')+'<p class="pad">'+esc(db.user.email)+' · Virginia · USD</p><div class="row pad">'+btn('explore',t('Explore','العروض'))+btn('saved',t('Saved','المحفوظات'),'btn outline')+btn('new',t('Request a product','اطلب منتجًا'),'btn outline')+(db.merchant?stateName(db.merchant.status):btn('apply',t('Apply as merchant','طلب حساب مورد'),'under'))+'</div>'+group(t('Reservations and offers','الحجوزات والعروض'),reservations)+group(t('Orders','الطلبات المدفوعة'),db.orders.map(orderRow))+cases()+alerts()+selfService())
}
function stats(items){
 return '<div class="panel spread">'+items.map(([a,b])=>'<div><span class="meta">'+a+'</span><h3>'+b+'</h3></div>').join('')+'</div>'
}
function studio(){
 const r=role()
 if(!r)return section('UNLOQ',auth())
 if(r==='buyer')return account()
 let body='<p class="pad">'+t('Local test market · All payments and shipping are simulated.','سوق اختبار محلي · المدفوعات والشحن محاكاة فقط.')+'</p>'
 if(r==='admin'||r==='finance'){
  const sum=k=>money(db.ledger.reduce((s,x)=>s+x[k],0))
  body+=stats([[t('Collected, net','صافي المحصل'),sum('customer')],[t('Platform revenue','إيراد المنصة'),sum('platform')],[t('Merchant net','صافي التجار'),sum('merchant')]])+
   (db.plusStats?stats([[t('Plus members','أعضاء Plus'),num(db.plusStats.members)],[t('Plus monthly (simulated)','دخل Plus الشهري (تجربة)'),money(db.plusStats.monthly)],[t('Fees waived','رسوم معفاة'),money(db.plusStats.waived)]]):'')+'<div class="row">'+btn('calc',t('Profit calculator','حاسبة الأرباح'),'btn primary')+btn('csv',t('Ledger CSV','تصدير القيود'),'btn outline')+btn('insights',t('Operations brief','ملخص التشغيل'),'btn outline')+'</div>'
 }
 if(r==='creator'){
  body+=group(t('Attribution links','روابط تتبع الإحالات'),db.deals.map(d=>{
    const l=db.links.find(x=>x.deal===d.id)
    return box(nameOf(d),l?l.clicks+t(' opens · ',' فتح · ')+l.conversions+t(' orders · ',' طلب · ')+money(l.gross):t('Local testing · No commission','اختبار محلي بدون عمولة'),l?btn('linkCopy:'+d.id,t('View link','عرض الرابط')):btn('link:'+d.id,t('Generate link','إنشاء رابط')))
  }))
 }
 if(['merchant','admin'].includes(r)){
  body+=group(t('Product requests','طلبات المنتجات'),db.requests.filter(x=>!x.campaign).map(x=>box(nameOf(x),'<span dir="auto">'+esc(x.spec)+'</span>'+' · '+x.votes+(r==='merchant'?'+':'')+t(' interested',' مهتم'),
   r==='admin'?(x.votes<10?btn('simulateInterest:'+x.id,t('Simulate 10 votes','محاكاة 10 أصوات'),'btn outline'):'')+btn('compare:'+x.id,t('Review bids','مراجعة العروض')+' ('+x.bids.length+')'):btn('bid:'+x.id,t(x.bids.length?'Update proposal':'Submit proposal',x.bids.length?'تحديث العرض':'تقديم عرض')))))
 }
 if(r!=='creator'){
  body+=group(t('Campaigns','الحملات'),db.deals.filter(d=>r!=='merchant'||d.mine).map(d=>box(nameOf(d),stage(d)+' · '+d.quote.count+' / '+d.stock,
   btn('detail:'+d.id,t('View','عرض'),'under')+(['risk','admin'].includes(r)?btn('pause:'+d.id,t(d.paused?'Resume':'Pause',d.paused?'استئناف':'إيقاف'),'btn outline'):'')+(r==='admin'&&!d.lock&&!d.paused?btn('close:'+d.id,t('Close now','إغلاق الآن')):''))))
  body+=group(t('Orders','المبيعات'),db.orders.map(orderRow))
 }
 if(r==='risk'){
  body+=group(t('Merchant checks · simulated','مراجعة الموردين التجريبية'),db.pending.map(x=>box(esc(x.company),esc(x.reference),btn('verify:'+x.uid+':yes',t('Approve','اعتماد'))+btn('verify:'+x.uid+':no',t('Reject','رفض'),'btn outline'))))+cases()+
   group(t('Seller activity · last 365 days','نشاط الموردين خلال 365 يومًا'),db.flags.map(x=>box(esc(x.merchant),x.sales+' · '+money(x.gross)+' · '+t('Refunds ','استردادات ')+money(x.refunds))))+
   group(t('Reconciliation exceptions · history','سجل فروق المطابقة'),db.exceptions.map(x=>box('#'+x.oid.slice(-8),money(x.expected)+' / '+money(x.reported))))+
   group(t('Account deletion requests','طلبات حذف الحسابات'),(db.privacy||[]).map(x=>box('#'+x.id.slice(-8)+' · '+date(x.ts),t('Orders and ledger stay. Open orders or cases block deletion.','الطلبات والقيود بتفضل. الطلبات أو الشكاوى المفتوحة بتمنع الحذف.'),btn('privacy:'+x.id+':yes',t('Delete','حذف'))+btn('privacy:'+x.id+':no',t('Decline','رفض'),'btn outline'))))
 }
 if(db.signals)body+=group(t('Fraud signals · for review, nothing is blocked automatically','مؤشرات احتيال · للمراجعة فقط دون حظر تلقائي'),db.signals.map(x=>box(esc(({velocity:t('Reservation velocity','سرعة حجز عالية'),referral:t('Referral concentration','تركيز إحالات'),refunds:t('High refund rate','نسبة استرداد عالية'),mismatch:t('Repeated reconciliation mismatch','فروق مطابقة متكررة'),cases:t('Many open cases','شكاوى مفتوحة كتير')})[x.kind]||x.kind),'<span dir="auto">'+esc(x.subject)+'</span> · '+esc(String(x.value))+(x.detail?' · <span dir="auto">'+esc(x.detail)+'</span>':''))))
 if(db.analytics){const a=db.analytics,f=a.funnel
  body+=group(t('Business analytics','تحليلات الأعمال'),[box(t('Funnel · test accounts only','مسار الشراء · حسابات الاختبار فقط'),[[t('Saved','محفوظ'),f.saved],[t('Reservations','حجوزات'),f.reservations],[t('Eligible','مؤهل'),f.eligible],[t('Orders','طلبات'),f.orders],[t('Refunded','مسترد'),f.refunded]].map(([k,v])=>k+' '+v).join(' · ')+' · '+t('Conversion ','التحويل ')+a.conversion+'%'),
   ...a.deals.map(d=>box(nameOf(d),(d.locked?t('Closed','مغلق'):t('Open','مفتوح'))+' · '+d.reserved+t(' reserved incl. demo · ',' حجز شامل التجريبي · ')+d.orders+t(' orders · ',' طلب · ')+money(d.net)))])}
 if(db.inventory)body+=group(t('Inventory remaining','المخزون المتبقي'),db.inventory.map(x=>box(nameOf(x),t('Stock ','المخزون ')+x.stock+' · '+t('Sold ','مباع ')+x.sold+' · '+t('Remaining ','متبقي ')+x.remaining+' · '+t('Reserved ','محجوز ')+x.reserved+' · '+t('Waitlist ','انتظار ')+'<span dir="ltr">'+esc(String(x.waitlist))+'</span>')))
 if(db.ledger)body+=group(t('Latest entries · USD','آخر القيود بالدولار'),db.ledger.slice(0,20).map(x=>box('#'+x.oid.slice(-8)+' · '+date(x.ts),money(x.customer)+' = '+money(x.merchant)+' + '+money(x.platform))))
 if(db.audit)body+=group(t('Audit log','سجل الإجراءات'),db.audit.map(x=>box(esc(x.action),date(x.ts)+' · '+esc(x.ref||'').slice(-8))))
 return section(workspaceTitle(),body+alerts()+selfService())
}
function bid(r){
 const prev=r.bids[0]
 const body=input('stock',t('Available stock','المخزون'),prev?.stock||100,'number')+input('days',t('Delivery days','أيام التسليم'),prev?.days||7,'number')+
 '<label>'+t('Tiers · minimum units, then total USD incl. $0.99 fee per unit','الشرائح · العدد ثم السعر بالدولار شامل 0.99 لكل وحدة')+'<textarea dir="ltr" rows="4" name="tiers" required>'+ (prev?prev.levels.map(([n,p])=>n+','+(p/100).toFixed(2)).join('\n'):'10,49.99\n20,44.99')+'</textarea></label><p class="small">'+t('One tier per line. Increase quantity and reduce price. Includes shipping and 14-day returns. Seller commission 5% on merchandise.','كل شريحة في سطر. زوّد العدد وقلل السعر. الشحن وإرجاع 14 يومًا مشمولان. العمولة 5٪ على السلعة.')+'</p>'
 openBox(nameOf(r),form('bid:'+r.id,body,t('Submit private proposal','تقديم عرض خاص')))
}
function compare(r){
 openBox(nameOf(r),line(t('Target','المستهدف'),money(r.target))+(r.bids.map(b=>panel('<b>'+esc(b.seller)+'</b>'+line(t('Stock / days','المخزون / الأيام'),b.stock+' / '+b.days)+b.levels.map(([n,v])=>line(n+t(' units',' وحدة'),money(v))).join('')+(b.days<=r.days&&b.levels[0][1]<=r.target?btn('approve:'+r.id+':'+b.id,t('Select offer','اختيار العرض'),'btn full'):'<p>'+t('Outside limits','خارج الحدود')+'</p>'))).join('')||t('No bids yet','لا عروض حاليًا')))
}
const messages={
 MODEL_UNAVAILABLE:['Local model not reachable. Use the numeric brief.','النموذج المحلي غير متاح. استخدم الملخص الرقمي.'],
 LOGIN:['Check email and password (12+ characters).','راجع البريد وكلمة المرور (12 حرفًا على الأقل).'],
 FORBIDDEN:['This action requires another role.','هذا الإجراء يحتاج حسابًا بصلاحية مختلفة.'],
 SESSION:['Account changed. Refresh this page.','الحساب اتغير. حدّث الصفحة.'],
 EXISTS:['Already registered or pending.','مسجّل بالفعل أو قيد المراجعة.'],
 IN_USE:['This request has active interest or proposals.','الطلب عليه دعم أو عروض بالفعل.'],
 HOLD:['Blocked until delivered, reviewed and reconciled.','التسوية معلقة لحين التسليم والمراجعة والمطابقة.'],
 REFUND:['Refund in full or leave a positive item balance.','استرد المبلغ بالكامل أو اترك رصيد سلعة موجبًا.'],
 CLOSED:['Group closed. Refresh.','الحملة مغلقة. حدّث الصفحة.'],
 MISMATCH:['Match the latest total first.','طابق آخر إجمالي أولًا.'],
 OFFER:['Price or eligibility changed. Refresh.','راجع السعر أو أهلية الحجز.'],
 LIMIT:['Try again in a minute.','أعد المحاولة بعد دقيقة.'],
 INVALID:['Check your inputs and tier order.','راجع البيانات وترتيب الشرائح.'],
 VERIFY:['Confirm your email first. Open the local mailbox in Account.','أكّد بريدك الأول. افتح صندوق الرسائل المحلي من حسابي.'],
 TOKEN:['Code invalid, used or expired. Request a new one.','الكود غلط أو اتستخدم أو انتهى. اطلب كود جديد.'],
 MFA_CODE:['Password or authenticator code is wrong.','كلمة المرور أو كود التطبيق غلط.'],
 TERMS:['Terms changed. Review the offer again.','الشروط اتغيرت. راجع العرض تاني.'],
 CONFLICT:['You cannot review your own request.','مينفعش تراجع طلبك بنفسك.']
}
async function api(action='state',payload={}){
 const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Unloq':'local'},body:JSON.stringify({...payload,action,as:db?.user?.email})})
 const data=await response.json()
 if(!response.ok){
  if(['REAUTH','MFA_SETUP'].includes(data.error))pending={action,payload}
  throw Error(data.error)
 }
 const old=db
 db=data
 if(old?.user?.email===db.user?.email)db.calc=old?.calc
 return data.result
}
let pending=null
function elevateBox(){
 const m=db.user.mfa
 if(!m?.enrolled)return openBox(t('Set up two-step sign-in','إعداد التحقق بخطوتين'),'<p>'+t('Staff actions need an authenticator app. Generate a secret, add it to your app, then enter the 6-digit code.','إجراءات فريق العمل محتاجة تطبيق مصادقة. اعمل مفتاح، ضيفه في التطبيق، وبعدين اكتب الكود المكوّن من 6 أرقام.')+'</p>'+btn('mfaSetup',t('Generate secret','إنشاء المفتاح'),'btn primary full'))
 openBox(t('Confirm it is you','تأكيد الهوية'),'<p>'+t('Staff actions need your password and a current authenticator code. Valid for 15 minutes.','إجراءات فريق العمل محتاجة كلمة المرور وكود التطبيق الحالي. التأكيد صالح 15 دقيقة.')+'</p>'+form('elevate',input('password',t('Password','كلمة المرور'),'','password','minlength="12" autocomplete="current-password"')+input('code',t('6-digit code','الكود من 6 أرقام'),'','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" dir="ltr"'),t('Verify','تأكيد')))
}
function verifyBox(){
 openBox(t('Confirm your email','تأكيد البريد'),'<p>'+t('This local sandbox sends nothing. Your code is in the local mailbox below.','التجربة المحلية مش بتبعت رسايل. الكود موجود في صندوق الرسائل المحلي تحت.')+'</p>'+form('confirm',input('token',t('Code from the local mailbox','الكود من صندوق الرسائل'),(db.mailbox||[]).find(x=>x.kind==='verify')?.body.match(/[0-9a-f]{48}/)?.[0]||'','text','dir="ltr" pattern="[0-9a-f]{48}"'),t('Confirm email','تأكيد البريد'))+btn('resend',t('Send a new code','إرسال كود جديد'),'under pad'))
}
function offline(){
 $('main').innerHTML='<section class="wrap section"><h2>'+t('You are offline','أنت غير متصل')+'</h2><p class="pad">'+t('UNLOQ needs a connection to show live prices, reservations and orders. Nothing was saved or paid while offline.','UNLOQ محتاج اتصال علشان يعرض الأسعار والحجوزات والطلبات. مفيش حاجة اتحفظت أو اتدفعت وانت أوفلاين.')+'</p>'+btn('reload',t('Try again','حاول تاني'),'btn primary pad')+'</section>'
}
function error(e){
 if(!db){document.documentElement.lang=ar?'ar':'en';document.documentElement.dir=ar?'rtl':'ltr';return offline()}
 if(e.message==='AUTH'){saveDraft();return openBox('UNLOQ',auth())}
 if(['REAUTH','MFA_SETUP'].includes(e.message))return elevateBox()
 if(e.message==='VERIFY')return verifyBox()
 const msg=messages[e.message]?t(...messages[e.message]):t('Check the server or refresh. ','راجع التشغيل أو حدّث الصفحة. ')+e.message
 if(!modal.open)return notice(msg)
 let p=modal.querySelector('.feedback')
 if(!p){p=document.createElement('p');p.className='feedback warn';p.role='alert';modal.querySelector('.inside').prepend(p)}
 p.textContent=msg;modal.scrollTop=0
}
function csv(){
 const lines=['entry,event,order,customer_cents,merchant_cents,platform_cents,utc',...db.ledger.map(x=>[x.id,x.event,x.oid,x.customer,x.merchant,x.platform,new Date(x.ts).toISOString()].join(','))]
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));a.download='UNLOQ-ledger.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function aiSummary(){
 return db.model?btn('summary',t('Ask local AI','تحليل بالنموذج المحلي'),'btn full'):'<p class="small">'+t('Local AI optional · disabled','التحليل بالذكاء الاصطناعي المحلي اختياري وغير مفعّل')+'</p>'
}
function brief(){
 const paid=db.orders.filter(x=>x.state==='paid').length
 const held=db.orders.filter(x=>!x.matched).length
 const queue=db.deals.filter(d=>d.paused).length
 openBox(t('Operations brief','ملخص التشغيل'),'<p>'+t('Calculated locally from current activity.','ملخص محسوب من البيانات الحالية على الجهاز.')+'</p>'+line(t('Awaiting shipment','بانتظار الشحن'),paid)+line(t('Need reconciliation','تحتاج مطابقة'),held)+line(t('Paused campaigns','حملات موقوفة'),queue)+panel(held?t('Review unmatched orders before settlement.','راجع الطلبات غير المطابقة قبل التسوية.'):paid?t('Follow up on dispatch with merchants.','تابع الشحن مع الموردين.'):t('Review new product demand.','راجع طلبات المنتجات الجديدة.'))+aiSummary())
}
async function refresh(a,p){
 const result=await api(a,p)
 modal.close();render();return result
}
async function click(e){
 const b=e.target.closest('[data-act]');if(!b)return
 const [a,id,z]=b.dataset.act.split(':'),d=db?.deals.find(d=>d.id===id),r=db?.requests.find(r=>r.id===id)
 if(a==='reload')return location.reload()
 if(!db.user&&['new','watch','vote'].includes(a))return openBox('UNLOQ',auth())
 if(['studio','account','requests','saved','home'].includes(a))await api()
 if(['home','feed','requests','saved','account','studio'].includes(a))return go(a)
 switch(a){
 case 'play':return document.querySelectorAll('video')[+id].onclick()
 case 'reel':return $('.reels').scrollTo({top:document.querySelectorAll('.reel')[+id].offsetTop-document.querySelector('.reel').offsetTop,behavior:'smooth'})
 case 'x':return modal.close()
 case 'lang':ar=!ar;save();return render()
 case 'menu':return openBox('UNLOQ', [['explore','Group deals','عروض الشراء الجماعي'],['new','Request a product','طلب منتج'],['how','How it works','طريقة الشراء'],['studio','Workspace','مساحة العمل'],['terms','Terms and conditions','الشروط والأحكام'],['privacy','About the demo','عن التجربة']].map(([k,en,arab])=>btn(k,t(en,arab),'btn outline full')).join(''))
 case 'prev':case 'next':case 'slide':slide=a==='slide'?Number(id):(slide+(a==='next'?1:2))%3;render();return
 case 'how':return help()
 case 'terms':return termsPage()
 case 'explore':go('home');$('#deals').scrollIntoView();return
 case 'clear':query='';return render()
 case 'filter':filter=id;return render()
 case 'detail':await api();return details(deal(id))
 case 'search':openBox(t('Find a product','البحث عن منتج'),form('search',input('term',t('Product or feature','اسم المنتج أو المواصفات'),query),t('Search','بحث')));$('dialog input').focus();return
 case 'share':return share(d)
 case 'copy':try{await navigator.clipboard.writeText($('#copy').value);b.textContent=t('Copied','تم النسخ')}catch{$('#copy').select();b.textContent=t('Select and copy text','حدّد النص وانسخه')}return
 case 'privacy':return openBox('UNLOQ',t('Local simulation. Fictional products, seeded reservations and offline settlement. Requests are visible to other test users. Do not enter personal or payment data.','تجربة محلية بمنتجات وحجوزات افتراضية. طلبات المنتجات تظهر للمستخدمين التجريبيين الآخرين. لا تستخدم بيانات شخصية أو مالية.'))
 case 'login':case 'signup':return openBox('UNLOQ',auth(a==='signup'))
 case 'forgot':return openBox(t('Forgot password','نسيت كلمة المرور'),form('recover',input('email',t('Email','البريد الإلكتروني'),'','email'),t('Get a reset code','اطلب كود'))+'<p class="small">'+t('The answer is the same whether or not the account exists.','الرد واحد سواء الحساب موجود أو لأ.')+'</p>')
 case 'verifyEmail':return verifyBox()
 case 'resend':await api('resend');return verifyBox()
 case 'elevate':return elevateBox()
 case 'mfaSetup':{const out=await api('mfaSetup');return openBox(t('Add to your authenticator','أضف المفتاح للتطبيق'),'<p>'+t('Shown once. Add this key as a time-based (TOTP) account, then enter the code.','بيظهر مرة واحدة بس. ضيف المفتاح كحساب TOTP في التطبيق وبعدين اكتب الكود.')+'</p><textarea readonly dir="ltr" rows="3">'+esc(out.secret)+'</textarea>'+form('mfaConfirm',input('code',t('6-digit code','الكود من 6 أرقام'),'','text','inputmode="numeric" pattern="[0-9]{6}" dir="ltr"'),t('Turn on','تفعيل')))}
 case 'prefs':return refresh('prefs',{email:!db.user.prefs.email})
 case 'plusInfo':return plusInfo()
 case 'plus':await refresh('plus',{on:true});return notice(t('UNLOQ Plus is active. Simulation: nothing was charged.','اشتراك UNLOQ Plus اتفعّل. تجربة: مفيش أي مبلغ اتخصم.'))
 case 'plusOff':return confirmBox(t('Cancel UNLOQ Plus? Benefits stay until the end of this month.','إلغاء UNLOQ Plus؟ المزايا هتفضل لحد آخر الشهر ده.'),'plusOffYes')
 case 'plusOffYes':return refresh('plus',{on:false})
 case 'export':{const out=await api('export');const a2=document.createElement('a');a2.href=URL.createObjectURL(new Blob([JSON.stringify(out.export,null,2)],{type:'application/json'}));a2.download='UNLOQ-my-data.json';a2.click();setTimeout(()=>URL.revokeObjectURL(a2.href),1500);return notice(t('Your data file is ready.','ملف بياناتك جاهز.'))}
 case 'erase':return confirmBox(t('Ask to delete your account? Risk reviews it. Order and payment records stay for accounting.','تطلب حذف حسابك؟ فريق المخاطر بيراجع الطلب. سجلات الطلبات والمدفوعات بتفضل للمحاسبة.'),'eraseYes')
 case 'eraseYes':await refresh('erase',{});return notice(t('Deletion request sent for review.','اتبعت طلب الحذف للمراجعة.'))
 case 'privacy':return refresh('privacy',{id,accept:z==='yes'})
 case 'logout':await api(a);pendingDeal='';temp.clear();return go('home')
 case 'refresh':return refresh('state')
 case 'watch':await api(a,{id,on:!d.saved});render();if(modal.open)details(deal(id));return
 case 'undo':return refresh(a,{id})
 case 'apply':return openBox(t('Merchant application','تسجيل مورد'),form(a,input('company',t('Fictional company','شركة افتراضية'))+input('reference',t('Test KYB reference only','مرجع تجريبي فقط للتحقق')),t('Apply','إرسال')))
 case 'new':return newRequest()
 case 'edit':return newRequest(r)
 case 'remove':return confirmBox(t('Delete your request?','حذف الطلب؟'),'delete:'+id)
 case 'delete':case 'simulateInterest':case 'link':case 'deliver':return refresh(a,{id})
 case 'vote':return refresh(a,{id,on:!r.voted})
 case 'bid':return bid(r)
 case 'compare':return compare(r)
 case 'approve':return openBox(t('Create a 72-hour campaign','إنشاء حملة لمدة 72 ساعة'),form(a+':'+id+':'+z,input('reason',t('Selection reason','سبب الاختيار')),t('Approve and open group','اعتماد وبدء الحملة')))
 case 'pause':return refresh(a,{id,on:!d.paused})
 case 'verify':return refresh(a,{id,accept:z==='yes'})
 case 'close':return confirmBox(t('End this test campaign now? This cannot be undone.','إنهاء الحملة التجريبية الآن؟ لا يمكن التراجع.'),'lock:'+id)
 case 'lock':return refresh('close',{id})
 case 'pay':await refresh('pay',{id,total:Number(z),currency:'USD',confirm:true,terms:d.terms});return details(deal(id))
 case 'case':return openBox(t('Order support','دعم الطلبات'),form(a+':'+id,'<label>'+t('Type','النوع')+'<select name="kind"><option value="return">'+t('Return','إرجاع')+'</option><option value="dispute">'+t('Dispute','نزاع')+'</option><option value="report">'+t('Report','بلاغ')+'</option></select></label>'+input('reason',t('Description','الوصف')),t('Submit','إرسال')))
 case 'resolve':{
  const c=db.cases.find(c=>c.id===id),o=db.orders.find(o=>o.id===c.oid)
  return openBox(t('Case decision','قرار المراجعة'),form(a+':'+id,line(t('Remaining','المتبقي'),money(o.total-o.refunded))+input('reason',t('Reason','السبب'))+input('amount',t('Refund USD · zero to decline','استرداد بالدولار · صفر للرفض'),0,'number').replace('min="0.01"','min="0"'),t('Record decision','تسجيل القرار')))
 }
 case 'ship':return openBox(t('Ship order','شحن الطلب'),form(a+':'+id,input('tracking',t('Test tracking ID','رقم تتبع افتراضي')),t('Confirm','تأكيد')))
 case 'reconcile':return openBox(t('Reconciliation','مطابقة'),form(a+':'+id,input('reported',t('Test provider net USD','صافي تقرير الدفع التجريبي بالدولار'),'','number').replace('min="0.01"','min="0"'),t('Compare','مطابقة')))
 case 'settle':case 'release':return confirmBox(t('Record this simulated settlement step? No funds move.','تسجيل خطوة التسوية التجريبية؟ لن يتم تحويل أموال.'),'record:'+id+':'+a)
 case 'record':return refresh(z,{id})
 case 'insights':return brief()
 case 'summary':{
  b.textContent=t('Analyzing…','جارٍ التحليل…')
  const result=await api('summary',{lang:ar?'ar':'en'})
  return openBox(t('AI draft · review required','مسودة آلية للمراجعة'),'<p style="white-space:pre-wrap">'+esc(result.text)+'</p>')
 }
 case 'calc':return calc()
 case 'csv':return csv()
 case 'linkCopy':{
  const link=db.links.find(l=>l.deal===id)
  return openBox(t('Creator referral','إحالة صانع محتوى'),'<p>'+t('Local attribution test only. No rewards.','لاختبار الإحالات محليًا دون مكافآت.')+'</p><textarea id="copy" readonly>'+location.origin+'/?via='+link.code+'#'+d.id+'</textarea>'+btn('copy',t('Copy','نسخ'),'btn full'))
 }
 }
}
async function submit(f){
 const [a,id,z]=f.dataset.form.split(':'),v=Object.fromEntries(new FormData(f)),cents=x=>Math.round(Number(x)*100)
 if(!['login','signup','elevate','reset','recover'].includes(a))lastForm={form:f.dataset.form,values:Object.fromEntries(Object.entries(v).filter(([k])=>k!=='password'))}
 if(a==='search'){go('home');query=v.term.trim();render();$('#deals').scrollIntoView();return}
 if(a==='signup'||a==='login'){
  await api(a,v);go('account')
  if(pendingDeal&&role()==='buyer')details(deal(pendingDeal))
  pendingDeal='';restoreDraft();return
 }
 if(a==='elevate'){
  await api(a,v);modal.close()
  if(pending){const p=pending;pending=null;await api(p.action,p.payload);render();notice(t('Verified. Action completed.','تم التأكيد وتنفيذ الإجراء.'))}
  else{render();notice(t('Verified for 15 minutes.','تم التأكيد لمدة 15 دقيقة.'))}
  return
 }
 if(a==='mfaConfirm'){await api(a,v);modal.close();render();notice(t('Two-step sign-in is on.','تم تفعيل التحقق بخطوتين.'));if(pending){const p=pending;pending=null;await api(p.action,p.payload);render()}return}
 if(a==='confirm'){await api(a,v);modal.close();render();notice(t('Email confirmed.','تم تأكيد البريد.'));return}
 if(a==='recover'){await api(a,v);return openBox(t('Reset password','تغيير كلمة المرور'),'<p>'+t('If the account exists, a single-use code (valid 1 hour) was written to the local outbox log on the computer running UNLOQ. Nothing was sent.','لو الحساب موجود، اتكتب كود صالح لمرة واحدة لمدة ساعة في سجل الرسائل المحلي على الجهاز اللي شغال عليه UNLOQ. مفيش رسايل اتبعتت.')+'</p>'+form('reset',input('token',t('Code','الكود'),'','text','dir="ltr" pattern="[0-9a-f]{48}"')+input('password',t('New password · 12+ characters','كلمة مرور جديدة · 12 حرف على الأقل'),'','password','minlength="12" autocomplete="new-password"'),t('Change password','تغيير كلمة المرور')))}
 if(a==='reset'){await api(a,v);openBox('UNLOQ',auth());notice(t('Password changed. All sessions were signed out.','اتغيرت كلمة المرور واتقفلت كل الجلسات.'));return
 }
 if(a==='reserve'){
  if(!db.user){pendingDeal=id;return openBox('UNLOQ',auth())}
  const prior=deal(id).quote.price
  await api('reserve',{id,cap:cents(v.cap),region:'VA',referral:temp[id]||null})
  render();success(deal(id),prior);return
 }
 if(a==='request'){
  await api(a,{id,title:v.title,spec:v.spec,target:cents(v.target),days:+v.days});go('requests');return
 }
 if(a==='approve'){
  const out=await refresh(a,{id,bid:z,reason:v.reason});details(deal(out.id));return
 }
 if(a==='bid'){
  const levels=v.tiers.trim().split(/\n/).map(s=>{
    if(!/^\s*\d+\s*,\s*\d+(\.\d{1,2})?\s*$/.test(s))throw Error('INVALID')
    const [n,x]=s.split(',');return [+n,cents(x)]
  })
  await refresh(a,{id,levels,days:+v.days,stock:+v.stock});notice(t('Proposal saved','تم حفظ العرض'));return
 }
 if(a==='resolve')v.amount=cents(v.amount)
 if(a==='reconcile')v.reported=cents(v.reported)
 await refresh(a,{...v,id})
 lastForm=null
 if(a==='reconcile')notice(db.orders.find(o=>o.id===id).matched?t('Matched','متطابق'):t('Mismatch flagged','تم تسجيل فرق'))
}
// Keep what the person typed if the session expired mid-form
let lastForm=null
function saveDraft(){if(lastForm)temp.draft=JSON.stringify(lastForm)}
function restoreDraft(){
 const d=temp.draft&&JSON.parse(temp.draft);delete temp.draft
 if(!d)return
 const [a,id]=d.form.split(':')
 if(a==='request')newRequest(db.requests.find(r=>r.id===id))
 else if(a==='reserve'&&deal(id))details(deal(id))
 else return
 const f=$('dialog form');if(!f)return
 for(const [k,v] of Object.entries(d.values))if(f.elements[k])f.elements[k].value=v
 notice(t('Your draft was restored.','رجّعنا اللي كنت كاتبه.'))
}
let busy=false
async function task(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){error(e)}finally{busy=false}
}
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&!modal.open&&db&&view!=='feed'&&!document.querySelector('main form'))task(async()=>{await api();render()})
})
// Lets an embedding test harness (the private browser preview) ask for a fresh state after it changes the session
document.addEventListener('unloq:refresh',()=>task(async()=>{await api();render()}))
document.addEventListener('click',e=>{if(e.target.closest('[data-act]'))task(()=>click(e))})
document.addEventListener('submit',e=>{e.preventDefault();task(()=>submit(e.target))})
task(async()=>{
 await api()
 render()
 if(location.hash==='#terms')termsPage()
 const deep=deal(location.hash.slice(1)),via=new URLSearchParams(location.search).get('via')
 if(deep){
  if(via&&/^[a-f0-9]{20}$/.test(via)){
   temp[deep.id]=via
   if(db.user)await api('visit',{id:via})
  }
  details(deep)
 }
})
if('serviceWorker' in navigator&&location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname))navigator.serviceWorker.register('/sw.js').catch(()=>{})
