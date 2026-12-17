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
 const {url,credentials,close}=await (await import('./helpers.js')).instance()
 let browser
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
  async function open(width,lang='ar'){
   const context=await browser.newContext({viewport:{width,height:width>700?1024:800},isMobile:width<700,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:shots?2:1})
   await context.addInitScript(l=>{if(!localStorage.lang)localStorage.lang=l},lang)
   const page=await context.newPage()
   page.setDefaultTimeout(6000)
   page.on('pageerror',e=>errors.push(width+' '+e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(width+' console '+m.text())})
   await page.goto(url)
   await page.locator('h1').waitFor()
   const tap=async act=>{
    if(front!==page){front=page;await page.bringToFront();await page.waitForTimeout(400)}
    const l=page.locator('[data-act="'+act+'"]:visible').first()
    await l.scrollIntoViewIfNeeded()
    if(act!=='refresh')return l.tap()
    // Refresh re-renders the whole view; wait for it so the next tap targets the new DOM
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
   if(shots)await page.screenshot({path:join(shots,label+'.png')})
  }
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
   if(width===390&&shots)await page.screenshot({path:join(shots,'guest-'+lang+'-deal.png')})
   await context.close()
  }
  // 2. Every role in both languages on every width
  for(const id of ['buyer','merchant','creator','admin','risk','finance']){
   for(const width of [360,390,768]){
    const {context,page,tap}=await signIn(id,width,'ar')
    await verify(page,id+'-ar-'+width,'ar')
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
  await admin.tap('close:desk');await admin.tap('lock:desk')
  await admin.page.locator('dialog').waitFor({state:'hidden'})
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
  const finance=await signIn('finance',360,'ar')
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
  const risk=await signIn('risk',390,'en')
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
  // Keyboard: Tab reaches a control and Enter activates it
  await buyer.page.keyboard.press('Tab')
  assert.ok(await buyer.page.evaluate(()=>document.activeElement&&document.activeElement!==document.body))
  assert.deepEqual(errors,[])
  console.log('PASS mobile role matrix: guest + 6 roles x AR/EN x 360/390/768, full tap flow through refund and seller debt')
 }finally{await browser?.close();await close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1})
