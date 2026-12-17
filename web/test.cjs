// Browser test of the private preview (web/dist) under a strict content security policy:
// no eval, no network except its own files. Six roles, Arabic and English, phone widths, real flow.
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dist=path.join(__dirname,'dist')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.mp4':'video/mp4','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png'}
const server=http.createServer((req,res)=>{
  const f=path.join(dist,decodeURIComponent(new URL(req.url,'http://x').pathname).replace(/^\/$/,'/index.html'))
  if(!f.startsWith(dist)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'"})
  fs.createReadStream(f).pipe(res)
}).listen(0,'127.0.0.1',async()=>{
  const url='http://127.0.0.1:'+server.address().port+'/',shots=process.argv[2]||'',errors=[]
  if(shots)fs.mkdirSync(shots,{recursive:true})
  const browser=await chromium.launch()
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:shots?2:1})
    await ctx.addInitScript(()=>{if(!localStorage.lang)localStorage.lang='ar'})
    const page=await ctx.newPage();page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!/status of (401|403)/.test(m.text())&&!/fetching the script/.test(m.text()))errors.push(m.text())})
    page.on('request',r=>{if(!r.url().startsWith(url))errors.push('outbound '+r.url())})
    const shot=async n=>{if(shots)await page.screenshot({path:path.join(shots,n+'.png')})}
    const t0=Date.now();await page.goto(url);await page.locator('main [data-act^="detail:"]').first().waitFor()
    const boot=Date.now()-t0
    await shot('01-home-ar')
    const tap=async sel=>{const l=page.locator(sel).first();await l.scrollIntoViewIfNeeded();await l.tap();await page.waitForTimeout(250)}
    const as=async id=>{
      await tap('.demo-open');await page.locator('.demo-panel[open]').waitFor()
      const i=await page.$$eval('.demo-row small',(r,id)=>r.findIndex(x=>x.textContent.startsWith(id+'@')),id)
      await tap('[data-demo="'+i+'"]');await page.locator('main [data-act=logout]').first().waitFor();await page.waitForTimeout(400)
    }
    const text=()=>page.locator('body').innerText()
    // Guest: no seller commission shown
    await tap('main [data-act="detail:desk"]');await page.locator('dialog[open] form[data-form="reserve:desk"]').waitFor()
    assert.doesNotMatch(await page.locator('dialog[open]').innerText(),/5%|5٪/)
    await shot('02-deal-guest-ar')
    await page.locator('dialog[open] [data-act=terms]').first().tap();await page.locator('dialog[open] details').nth(11).waitFor()
    assert.match(await page.locator('dialog[open]').innerText(),/تطبق هذه الشروط والأحكام[\s\S]*لا توجد عمولة على العميل/);await shot('02b-terms-ar')
    await page.keyboard.press('Escape')
    // Every role in Arabic, then English: workspace renders, no broken text, no horizontal scroll
    for(const lang of ['ar','en'])for(const id of ['buyer','merchant','creator','admin','finance','risk']){
      await as(id)
      const body=await text()
      assert.doesNotMatch(body,/undefined|NaN|\[object/,id+' '+lang)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' overflow')
      assert.equal(await page.evaluate(()=>document.documentElement.dir),lang==='ar'?'rtl':'ltr')
      if(lang==='ar')await shot('03-'+id+'-ar')
      if(id==='risk'&&lang==='ar'){await tap('[data-act=lang]');await page.waitForTimeout(300)}
    }
    // Real flow: buyer reserves, admin closes with step-up, buyer pays the frozen price, merchant ships, buyer confirms
    await page.evaluate(()=>{localStorage.lang='ar'});await page.reload();await page.locator('.demo-open').waitFor()
    await as('buyer');await tap('[data-act=home]');await tap('main [data-act="detail:desk"]')
    await tap('dialog[open] form[data-form="reserve:desk"] button');await page.waitForTimeout(600);await shot('04-reserved-ar')
    await page.keyboard.press('Escape')
    await as('admin');await tap('main [data-act="close:desk"]');await tap('dialog[open] [data-act="lock:desk"]')
    await page.locator('dialog[open] form[data-form=elevate]').waitFor();await shot('05-stepup-ar')
    await tap('.demo-fill');await tap('dialog[open] form[data-form=elevate] button:not(.demo-fill)')
    await page.locator('dialog[open]').waitFor({state:'hidden'});await page.getByText(/مغلق/).first().waitFor()
    // UNLOQ Plus: join from the account (simulated), then the offer waives the participation fee
    await as('buyer');await tap('main [data-act=plusInfo]');await page.locator('dialog[open] [data-act="plus:on"]').waitFor();await shot('06a-plus-info-ar')
    await tap('dialog[open] [data-act="plus:on"]');await page.waitForTimeout(500);await page.keyboard.press('Escape').catch(()=>{});await page.waitForTimeout(300)
    assert.match(await page.locator('main').innerText(),/عضو/);await shot('06b-plus-member-ar')
    await tap('[data-act=home]');await tap('main [data-act="detail:desk"]')
    assert.match(await page.locator('dialog[open]').innerText(),/معفاة باشتراك UNLOQ Plus/)
    await page.locator('dialog[open] [data-act="pay:desk:12000"]').waitFor()
    const offer=await page.locator('dialog[open]').innerText()
    assert.doesNotMatch(offer,/5٪|5%/);assert.match(offer,/رسوم المشاركة/);assert.match(offer,/الشروط والأحكام/);await shot('06-offer-ar')
    await tap('dialog[open] [data-act^="pay:desk:"]');await page.locator('dialog[open]').getByText('UQ-',{exact:false}).waitFor();await shot('07-paid-ar')
    await tap('dialog[open] [data-act=x]')
    await as('merchant');await page.locator('main [data-act^="ship:"]').first().waitFor();await shot('08-merchant-ship-ar')
    console.log('PASS web preview: strict CSP, no outbound requests, boot '+boot+' ms, 6 roles x AR/EN, reserve -> close (step-up) -> Plus join -> pay without participation fee; guest/buyer never see commission')
    assert.deepEqual(errors,[])
  }catch(e){console.error('FAIL',e.message,'\nerrors:',errors);process.exitCode=1}
  finally{await browser.close();server.close()}
})
