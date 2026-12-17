// Optional: installable shell works offline read-only, and private API responses are never cached.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const {url,credentials,close}=await (await import('./helpers.js')).instance()
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 try{
  const context=await browser.newContext({viewport:{width:390,height:800},isMobile:true,hasTouch:true})
  const page=await context.newPage();page.setDefaultTimeout(8000)
  await page.goto(url);await page.locator('h1').waitFor()
  await page.evaluate(()=>navigator.serviceWorker.ready)
  await page.reload();await page.locator('h1').waitFor()
  // Sign in so a private response exists, then make sure it was not cached
  await page.locator('[data-act=account]:visible').first().tap()
  await page.fill('input[name=email]',credentials.buyer.email);await page.fill('input[name=password]',credentials.buyer.password)
  await page.locator('form[data-form=login] button').tap();await page.locator('main [data-act=logout]').waitFor()
  const cached=await page.evaluate(async()=>{const out=[];for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())out.push(new URL(r.url).pathname);return out})
  assert.ok(cached.includes('/app.js')&&cached.includes('/style.css'),cached.join(','))
  assert.ok(!cached.some(p=>p.startsWith('/api')),'API never cached')
  await context.setOffline(true)
  await page.reload();await page.getByText(/You are offline|أنت غير متصل/).waitFor()
  assert.equal(await page.locator('[data-act^="pay:"]').count(),0)
  await context.setOffline(false)
  await page.locator('[data-act=reload]').tap();await page.locator('h1').waitFor()
  console.log('PASS offline shell: static cache only, no /api cache, read-only offline view, recovers online')
 }finally{await browser.close();await close()}
})().catch(e=>{console.error(e);process.exitCode=1})
