// Optional integration check. Requires a locally installed Playwright and Chromium.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const {url,credentials,close}=await (await import('./helpers.js')).instance()
 let browser
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
  const errors=[]
  async function screen(id,width){
   const page=await browser.newPage({viewport:{width,height:850}})
   page.setDefaultTimeout(5000)
   page.on('pageerror',err=>{errors.push(String(err));console.log(err.message)})
   await page.goto(url)
   const click=action=>page.locator('[data-act="'+action+'"]:visible').first().click()
   await page.locator('h1').waitFor()
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await click('account')
   await page.fill('input[name=email]',credentials[id].email)
   await page.fill('input[name=password]',credentials[id].password)
   await page.locator('form[data-form=login] button').click()
   await page.locator('[data-act=logout]').waitFor()
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   console.log('OK',id,width)
   return {page,click}
  }
  const {page,click}=await screen('buyer',390)
  await click('home')
  await click('detail:desk')
  await page.locator('form[data-form="reserve:desk"] button').click()
  await page.locator('dialog').getByText('$5.00',{exact:true}).waitFor()
  await click('x')
  const admin=await screen('admin',1366)
  await admin.click('close:desk');await admin.click('lock:desk')
  await admin.page.locator('dialog').waitFor({state:'hidden'})
  await page.reload();await click('detail:desk');await click('pay:desk:12099')
  await page.locator('dialog [data-act=account]').waitFor()
  await click('x');await click('account');await page.locator('[data-act^="case:"]').waitFor()
  await click('lang')
  await page.getByText('Orders',{exact:true}).waitFor()
  await click('feed')
  await page.locator('video').first().waitFor()
  for(const [r,w] of [['finance',360],['merchant',768],['risk',1024],['creator',390]])await screen(r,w)
  assert.deepEqual(errors,[])
  console.log('UI test passed')
 }finally{await browser?.close();await close()}
})().catch(e=>{console.error(e);process.exitCode=1})
