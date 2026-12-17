// Optional browser check of the private, simulated mobile walkthrough in mobile/dist.
// Usage (after npm run mobile:build): node mobile/ui.cjs [screenshotDir]
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'dist'),shots=process.argv[2]||''
if(shots)fs.mkdirSync(shots,{recursive:true})
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.mp4':'video/mp4','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://x').pathname).replace(/^\/$/,'/index.html')
 const file=path.join(root,path.normalize(name))
 if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
})
const errors=[]
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const url='http://127.0.0.1:'+server.address().port+'/'
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 try{
  async function open(width,lang){
   const context=await browser.newContext({viewport:{width,height:width>700?1024:800},isMobile:width<700,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:shots?2:1})
   await context.addInitScript(l=>{if(!localStorage.lang)localStorage.lang=l},lang)
   const page=await context.newPage();page.setDefaultTimeout(6000)
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(url);await page.locator('h1').waitFor()
   const tap=act=>page.locator('[data-act="'+act+'"]:visible').first().tap()
   const as=async role=>{await tap('switcher');await tap('switch:'+role);await page.locator('dialog').waitFor({state:'hidden'})}
   const fill=async(name,value)=>{await page.fill('dialog [name='+name+']',value);await page.locator('dialog form button').tap();await page.locator('dialog').waitFor({state:'hidden'})}
   return {context,page,tap,as,fill}
  }
  async function verify(page,label,lang){
   assert.equal(await page.evaluate(()=>document.documentElement.dir),lang==='ar'?'rtl':'ltr',label)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow')
   assert.doesNotMatch(await page.locator('body').innerText(),/undefined|NaN|\[object/,label)
   if(shots)await page.screenshot({path:path.join(shots,'walkthrough-'+label+'.png')})
  }
  for(const width of [360,390,768])for(const lang of ['ar','en']){
   const s=await open(width,lang)
   for(const role of ['buyer','merchant','creator','admin','risk','finance']){await s.as(role);await verify(s.page,role+'-'+lang+'-'+width,lang)}
   await s.context.close()
  }
  // Complete walkthrough with taps on a 360px Arabic phone
  const s=await open(360,'ar'),{page,tap,as,fill}=s
  await as('buyer');await tap('home');await tap('detail:desk')
  await page.locator('form[data-form="reserve:desk"] button').tap()
  await page.locator('dialog[open]').getByText('$5.00',{exact:true}).waitFor()
  await tap('switch:admin');await tap('close:desk');await tap('lock:desk')
  await page.locator('dialog[open] [data-act="checkoffer:desk"]').waitFor() // guided hand-off back to the buyer
  await tap('checkoffer:desk');await tap('pay:desk:12099')
  await page.locator('dialog[open] [data-act="switch:merchant"]').waitFor()
  await tap('switch:merchant')
  const ship=await page.locator('[data-act^="ship:"]:visible').first().getAttribute('data-act'),oid=ship.split(':')[1]
  await tap(ship);await fill('tracking','TEST-1')
  await as('buyer');await tap('account');await tap('deliver:'+oid)
  await as('finance');await tap('reconcile:'+oid);await fill('reported','120.99')
  await tap('settle:'+oid);await tap('record:'+oid+':settle')
  await as('admin');await tap('release:'+oid);await tap('record:'+oid+':release')
  await as('buyer');await tap('account');await tap('case:'+oid);await fill('reason','Synthetic return')
  await as('risk');await tap(await page.locator('[data-act^="resolve:"]:visible').first().getAttribute('data-act'))
  await page.fill('dialog [name=amount]','120.99');await fill('reason','Synthetic approval')
  await as('admin');await page.getByText(/مديونية على البائع/).first().waitFor()
  if(shots)await page.screenshot({path:path.join(shots,'walkthrough-flow-admin-debt-ar.png')})
  // Reset clears the simulation
  await tap('switcher');await tap('reset');await tap('restart')
  await as('buyer');await tap('account');await page.getByText('لا توجد عناصر حاليًا.').first().waitFor()
  // Sandboxed viewers may block storage entirely: the walkthrough must still boot and work in memory
  const blockedCtx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true})
  await blockedCtx.addInitScript(()=>{for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw new DOMException('blocked','SecurityError')}})})
  const bp=await blockedCtx.newPage();bp.on('pageerror',e=>errors.push('blocked storage: '+e.message))
  await bp.goto(url);await bp.locator('h1').waitFor()
  await bp.locator('[data-act="detail:desk"]:visible').first().tap()
  await bp.locator('form[data-form="reserve:desk"] button').tap()
  await bp.locator('dialog[open]').getByText('$5.00',{exact:true}).waitFor()
  await blockedCtx.close()
  assert.deepEqual(errors,[])
  console.log('PASS mobile walkthrough: 6 roles x AR/EN x 360/390/768 and full tap flow to seller debt and reset, storage blocked')
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1;server.close()})
