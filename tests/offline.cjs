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
  // Installability prerequisites for Android (Chrome / TWA) and iOS home screen: manifest, PNG icons incl. maskable, apple-touch-icon
  const install=await page.evaluate(async()=>{
   const href=document.querySelector('link[rel=manifest]').href,m=await (await fetch(href)).json()
   const size=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth+'x'+i.naturalHeight);i.onerror=()=>r('broken');i.src=new URL(src,href)})
   const icons=await Promise.all(m.icons.filter(i=>i.type==='image/png').map(async i=>i.purpose+':'+await size(i.src)))
   return {display:m.display,start:!!m.start_url,name:!!m.name&&!!m.short_name,icons,apple:await size(document.querySelector('link[rel=apple-touch-icon]').href),sw:!!navigator.serviceWorker.controller}
  })
  assert.deepEqual(install,{display:'standalone',start:true,name:true,icons:['any:192x192','any:512x512','maskable:512x512'],apple:'180x180',sw:true})
  console.log('PASS offline shell: installable manifest + PNG/maskable icons, static cache only, no /api cache, read-only offline view, recovers online')
 }finally{await browser.close();await close()}
})().catch(e=>{console.error(e);process.exitCode=1})
