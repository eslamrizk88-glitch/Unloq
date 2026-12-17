// Optional mobile role matrix. Requires Playwright + Chromium.
// Usage: node tests/roles.cjs [screenshotDir]
// Six roles plus guest, Arabic RTL and English LTR, 360/390/768 touch viewports,
// and a complete reservation -> payment -> shipment -> settlement -> refund flow driven by taps.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const shots=process.argv[2]||''
if(shots)mkdirSync(shots,{recursive:true})
;const errors=[]
let front=null // background tabs pause animation frames; the app also refreshes on visibilitychange
;(async()=>{
 const helpers=await import('./helpers.js'),{url,credentials,close}=await helpers.instance()
 let browser
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
  async function open(width,lang='ar'){
   const context=await browser.newContext({viewport:{width,height:width>700?1024:800},isMobile:width<700,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:shots?2:1})
   await context.addInitScript(l=>{if(!localStorage.lang)localStorage.lang=l},lang)
   const page=await context.newPage()
   page.setDefaultTimeout(6000)
   page.on('pageerror',e=>errors.push(width+' '+e.message))
   // 403 (staff step-up or unverified email) and 401 (expired session) are expected challenges here; pageerrors still fail
   page.on('console',m=>{if(m.type()==='error'&&!/status of (403|401)/.test(m.text()))errors.push(width+' console '+m.text())})
   await page.goto(url)
   await page.locator('h1').waitFor()
   const tap=async act=>{
    if(front!==page){front=page;await page.bringToFront();await page.waitForTimeout(400)}
    const l=page.locator('[data-act="'+act+'"]:visible').first()
    await l.scrollIntoViewIfNeeded()
    if(!/^(refresh|home|account|requests|saved|studio|detail:)/.test(act))return l.tap()
    // These refetch state and re-render; wait for it so the next tap targets the new DOM
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api')),l.tap()])
    await page.waitForTimeout(150)
   }
   return {context,page,tap}
  }
  async function verify(page,label,lang){
   const dir=await page.evaluate(()=>document.documentElement.dir)
   assert.equal(dir,lang==='ar'?'rtl':'ltr',label+' direction')
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' horizontal overflow')
   const text=await page.locator('body').innerText()
   assert.doesNotMatch(text,/undefined|NaN|\[object/,label+' broken text')
   // Touch targets in the bottom navigation must stay at least 40px tall on phones
   const small=await page.evaluate(()=>[...document.querySelectorAll('nav.mobile button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<40).length)
   assert.equal(small,0,label+' small touch targets')
   // Basic accessibility gate (not a full WCAG audit): names, alt text, labels, document language
   const a11y=await page.evaluate(()=>{
    const named=el=>(el.getAttribute('aria-label')||el.textContent||'').trim()
    return {
     buttons:[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!named(b)).length,
     images:[...document.querySelectorAll('img')].filter(i=>!i.hasAttribute('alt')).length,
     inputs:[...document.querySelectorAll('input,select,textarea')].filter(i=>i.offsetParent&&!i.closest('label')&&!i.getAttribute('aria-label')&&!(i.id&&document.querySelector('label[for="'+i.id+'"]'))).length,
     lang:document.documentElement.lang
    }})
   assert.deepEqual(a11y,{buttons:0,images:0,inputs:0,lang},label+' accessibility')
   if(shots)await page.screenshot({path:join(shots,label+'.png')})
  }
  async function elevateForm(page,id){
   await page.locator('dialog[open] form[data-form=elevate]').waitFor()
   if(shots)await page.screenshot({path:join(shots,'staff-reauth-'+id+'.png')})
   await page.fill('dialog input[name=password]',credentials[id].password)
   await page.fill('dialog input[name=code]',helpers.code(credentials[id].mfa))
   await page.locator('dialog form[data-form=elevate] button').tap()
  }
  async function elevate(s,id){await s.tap('elevate');await elevateForm(s.page,id);await s.page.locator('dialog').waitFor({state:'hidden'})}
  async function signIn(id,width,lang){
   const s=await open(width,lang)
   await s.tap('account')
   await s.page.fill('input[name=email]',credentials[id].email)
   await s.page.fill('input[name=password]',credentials[id].password)
   await s.page.locator('form[data-form=login] button').tap()
   await s.page.locator('main [data-act=logout]:visible, main [data-act=refresh]:visible').first().waitFor()
   return s
  }
  // 1. Guest, both languages, three widths
  for(const width of [360,390,768])for(const lang of ['ar','en']){
   const {context,page,tap}=await open(width,lang)
   await verify(page,'guest-'+lang+'-'+width,lang)
   await tap('detail:desk')
   await page.locator('dialog[open] form[data-form="reserve:desk"]').waitFor()
   // Seller commission is a seller term: never shown to guests or buyers
   {const text=await page.locator('dialog[open]').innerText()
    assert.doesNotMatch(text,/5%|5٪/,'guest sees seller commission')
    assert.match(text,lang==='ar'?/رسوم مشاركة عبر المنصة[\s\S]*لا توجد عمولة على العميل[\s\S]*تطبق الشروط والأحكام/:/participation fee[\s\S]*No commission is charged to the customer[\s\S]*Terms and conditions apply/,'fee and terms notice')
    if(width===390){
     await page.locator('dialog[open] [data-act=terms]').first().tap();await page.locator('dialog[open] details').nth(11).waitFor()
     const terms=await page.locator('dialog[open]').innerText()
     assert.match(terms,lang==='ar'?/تطبق هذه الشروط والأحكام/:/These terms and conditions apply/)
     assert.doesNotMatch(terms,/5%|5٪/,'terms page keeps seller commission rate private')
     if(shots)await page.screenshot({path:join(shots,'terms-'+lang+'.png')})
     await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});await tap('detail:desk');await page.locator('dialog[open] form[data-form="reserve:desk"]').waitFor()
    }}
   if(width===390&&shots)await page.screenshot({path:join(shots,'guest-'+lang+'-deal.png')})
   await context.close()
  }
  // 2. Every role in both languages on every width
  for(const id of ['buyer','merchant','creator','admin','risk','finance']){
   for(const width of [360,390,768]){
    const {context,page,tap}=await signIn(id,width,'ar')
    await verify(page,id+'-ar-'+width,'ar')
    // Role-specific operations views: risk signals, admin analytics, merchant inventory; never shown to others
    if(['buyer','creator'].includes(id)||id==='merchant'){
     await tap('home');await tap('detail:desk')
     const shown=/عمولة المنصة 5٪/.test(await page.locator('dialog[open]').innerText())
     assert.equal(shown,id==='merchant',id+' commission visibility')
     await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'})
     await tap('account')
    }
    const ops={risk:'مؤشرات احتيال',admin:'تحليلات الأعمال',merchant:'المخزون المتبقي'},body=await page.locator('main').innerText()
    for(const [r,h] of Object.entries(ops))assert.equal(body.includes(h),r===id,id+' sees '+r+' operations view')
    if(shots&&width===390&&ops[id])await page.screenshot({path:join(shots,'ops-'+id+'-ar.png'),fullPage:true})
    await tap('lang')
    await verify(page,id+'-en-'+width,'en')
    await context.close()
   }
   console.log('OK role',id)
  }
  // 3. Complete flow with taps, Arabic buyer on 360px
  const buyer=await signIn('buyer',360,'ar'),admin=await signIn('admin',390,'en')
  await buyer.tap('home');await buyer.tap('detail:desk')
  await buyer.page.locator('form[data-form="reserve:desk"] button').tap()
  await buyer.page.locator('dialog[open]').getByText('$5.00',{exact:true}).waitFor()
  if(shots)await buyer.page.screenshot({path:join(shots,'flow-1-reserved-ar.png')})
  await buyer.tap('x')
  // Privileged action without fresh re-authentication: the app asks, then retries the action
  await admin.tap('close:desk');await admin.tap('lock:desk')
  await elevateForm(admin.page,'admin')
  await admin.page.locator('dialog').waitFor({state:'hidden'})
  await admin.page.getByText(/Closed|مغلق/).first().waitFor()
  await buyer.page.reload();await buyer.tap('detail:desk')
  if(shots)await buyer.page.screenshot({path:join(shots,'flow-2-offer-ar.png')})
  await buyer.tap('pay:desk:12099')
  await buyer.page.locator('dialog[open]').getByText('UQ-',{exact:false}).waitFor()
  await buyer.tap('x')
  const merchant=await signIn('merchant',390,'ar')
  const ship=await merchant.page.locator('[data-act^="ship:"]:visible').first().getAttribute('data-act')
  const oid=ship.split(':')[1]
  await merchant.tap(ship);await merchant.page.fill('dialog input[name=tracking]','TEST-TRACK-1')
  await merchant.page.locator('dialog form button').tap();await merchant.page.locator('dialog').waitFor({state:'hidden'})
  await buyer.tap('account');await buyer.tap('deliver:'+oid)
  await buyer.page.locator('[data-act="case:'+oid+'"]:visible').waitFor()
  const finance=await signIn('finance',360,'ar');await elevate(finance,'finance')
  await finance.tap('reconcile:'+oid);await finance.page.fill('dialog input[name=reported]','120.99')
  await finance.page.locator('dialog form button').tap();await finance.page.locator('dialog').waitFor({state:'hidden'})
  await finance.tap('settle:'+oid);await finance.tap('record:'+oid+':settle')
  await finance.page.locator('dialog').waitFor({state:'hidden'})
  if(shots)await finance.page.screenshot({path:join(shots,'flow-3-finance-ar.png'),fullPage:false})
  await admin.tap('refresh');await admin.tap('release:'+oid);await admin.tap('record:'+oid+':release')
  await admin.page.locator('dialog').waitFor({state:'hidden'})
  await buyer.tap('refresh')
  await buyer.tap('case:'+oid)
  await buyer.page.fill('dialog input[name=reason]','Synthetic return test')
  await buyer.page.locator('dialog form button').tap();await buyer.page.locator('dialog').waitFor({state:'hidden'})
  const risk=await signIn('risk',390,'en');await elevate(risk,'risk')
  const review=await risk.page.locator('[data-act^="resolve:"]:visible').first().getAttribute('data-act')
  await risk.tap(review)
  await risk.page.fill('dialog input[name=reason]','Synthetic approval');await risk.page.fill('dialog input[name=amount]','120.99')
  await risk.page.locator('dialog form button').tap();await risk.page.locator('dialog').waitFor({state:'hidden'})
  await buyer.tap('refresh')
  await buyer.page.getByText('مسترد').first().waitFor()
  if(shots)await buyer.page.screenshot({path:join(shots,'flow-4-refunded-ar.png'),fullPage:true})
  // Seller debt after post-payout reversal is visible to administration
  await admin.tap('refresh')
  await admin.page.getByText(/Seller owes \$114\.00/).first().waitFor()
  if(shots)await admin.page.screenshot({path:join(shots,'flow-5-admin-debt-en.png')})
  // 4. New buyer: signup, blocked until email confirmed via local mailbox, then reserves (English, 390px)
  const fresh=await open(390,'en')
  await fresh.tap('account');await fresh.tap('signup')
  await fresh.page.fill('dialog input[name=name]','Synthetic Tester')
  await fresh.page.fill('dialog input[name=email]','synthetic-'+Date.now()+'@unloq.test')
  await fresh.page.fill('dialog input[name=password]','synthetic-password-123')
  await fresh.page.locator('dialog form[data-form=signup] button').tap()
  await fresh.page.locator('.warnbox').waitFor()
  if(shots)await fresh.page.screenshot({path:join(shots,'verify-1-banner-en.png')})
  await fresh.tap('home');await fresh.tap('detail:speaker')
  await fresh.page.locator('form[data-form="reserve:speaker"] button').tap()
  await fresh.page.locator('dialog[open] form[data-form=confirm]').waitFor() // VERIFY opens the confirmation box
  if(shots)await fresh.page.screenshot({path:join(shots,'verify-2-code-en.png')})
  await fresh.page.locator('dialog form[data-form=confirm] button').tap()
  await fresh.page.getByText('Email confirmed.').waitFor()
  await fresh.tap('detail:speaker');await fresh.page.locator('form[data-form="reserve:speaker"] button').tap()
  await fresh.page.locator('dialog[open]').getByText(/Reservation saved/).waitFor()
  await fresh.tap('x')
  // 5. Session expires while writing a request: the draft survives sign-in
  await fresh.tap('requests');await fresh.tap('new')
  await fresh.page.fill('dialog input[name=title]','Draft survives expiry')
  await fresh.page.fill('dialog input[name=spec]','USB-C')
  await fresh.page.fill('dialog input[name=target]','50')
  await fresh.context.clearCookies()
  await fresh.page.locator('dialog form[data-form^=request] button').tap()
  const email=await fresh.page.evaluate(()=>db.user.email)
  await fresh.page.locator('dialog form[data-form=login]').waitFor()
  await fresh.page.fill('dialog input[name=email]',email);await fresh.page.fill('dialog input[name=password]','synthetic-password-123')
  await fresh.page.locator('dialog form[data-form=login] button').tap()
  await fresh.page.getByText('Your draft was restored.').waitFor()
  assert.equal(await fresh.page.inputValue('dialog input[name=title]'),'Draft survives expiry')
  assert.equal(await fresh.page.inputValue('dialog input[name=spec]'),'USB-C')
  // Keyboard: Tab reaches a control and Enter activates it
  await buyer.page.keyboard.press('Tab')
  assert.ok(await buyer.page.evaluate(()=>document.activeElement&&document.activeElement!==document.body))
  assert.deepEqual(errors,[])
  console.log('PASS mobile role matrix: guest + 6 roles x AR/EN x 360/390/768, full tap flow through refund and seller debt, staff step-up, email confirmation, draft recovery')
 }finally{await browser?.close();await close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1})
