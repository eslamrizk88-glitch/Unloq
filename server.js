import {summarize} from './src/insights.js'
import {createServer} from 'node:http'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {connect,digest,STAFF} from './src/store.js'
import {identity} from './src/identity.js'
import {market} from './src/market.js'
import {check,Fault,string} from './src/rules.js'

const base=fileURLToPath(new URL('.',import.meta.url))
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.mp4':'video/mp4','.ttf':'font/ttf','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain'}
export function createApp(dir=join(base,'data')){
  if((process.env.UNLOQ_MODE||'local')!=='local'||process.env.NODE_ENV==='production')throw Error('Only local sandbox is implemented')
  const store=connect(dir),{one}=store,m=market(store,undefined,(...x)=>id.mail(...x))
  const attempts=new Map(),writes=new Map()
  const id=identity(store,dir)
  const server=createServer(async(req,res)=>{
    const json=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'")
    try{
      const host=req.headers.host
      check(['127.0.0.1:','localhost:'].some(h=>host===h+server.address().port),'HOST',403)
      const url=new URL(req.url,'http://'+host)
      if(url.pathname==='/api'){
        check(req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers.origin==='http://'+host&&req.headers['x-unloq']==='local','ORIGIN',403)
        let data=''
        req.setEncoding('utf8')
        for await (const chunk of req){data+=chunk;check(data.length<=12000,'SIZE',413)}
        let p
        try{p=JSON.parse(data)}catch{throw new Fault('INVALID')}
        check(p&&typeof p==='object'&&!Array.isArray(p))
        const a=string(p.action,40),session=digest(req.headers.cookie?.match(/(?:^|; *)uq=([0-9a-f]{48})(?:;|$)/)?.[1]||'')
        m.tick()
        let u=one('SELECT u.* FROM users u JOIN sessions s ON s.uid=u.id WHERE s.digest=? AND s.expires>? AND u.blocked=0',session,Date.now()),result
        if(['login','signup','logout','recover','reset','confirm'].includes(a)){
          const slot=Math.floor(Date.now()/60000)
          if(!attempts.has(slot))attempts.clear()
          attempts.set(slot,(attempts.get(slot)||0)+1)
          check(attempts.get(slot)<=60,'LIMIT',429)
          const out=store.transaction(()=>id.anonymous(a,p,res,session,u))
          u=out.user;result=out.result
          if(u&&['login','signup'].includes(a))m.log(u.id,a,null)
        }else if(a!=='state'){
          check(u,'AUTH',401)
          check(p.as===u.email,'SESSION',409)
          // Per-account write throttle (fixed one-minute window)
          const wslot='w'+Math.floor(Date.now()/60000)+u.id
          writes.set(wslot,(writes.get(wslot)||0)+1)
          if(writes.size>5000)writes.clear()
          check(writes.get(wslot)<=Number(process.env.UNLOQ_WRITES_PER_MINUTE||120),'LIMIT',429)
          if(a==='elevate'){
            const slot='e'+Math.floor(Date.now()/60000)+u.id
            attempts.set(slot,(attempts.get(slot)||0)+1)
            check(attempts.get(slot)<=5,'LIMIT',429)
          }
          result=store.transaction(()=>id.signedIn(u,a,p,session))
          if(result)m.log(u.id,a,null)
          else{
            id.guard(u,a,session)
            if(a==='summary'){
              check(['finance','admin'].includes(u.role),'FORBIDDEN',403)
              result={text:await summarize(m.snapshot(u),p.lang)}
            }else result=m.act(u,a,p)
          }
          u=one('SELECT * FROM users WHERE id=? AND blocked=0',u.id)
        }
        const view=m.snapshot(u)
        if(u){
          const s=one('SELECT elevated FROM sessions WHERE uid=? AND digest=?',u.id,session)
          view.user.verified=!!u.verified
          view.user.prefs=JSON.parse(u.prefs)
          if(STAFF.includes(u.role))view.user.mfa={enrolled:!!u.mfa,until:Math.max(0,s?.elevated||0)}
          view.mailbox=id.mailbox(u)
        }
        return json(200,{...view,model:!!process.env.UNLOQ_LOCAL_MODEL,result})
      }
      check(req.method==='GET'||req.method==='HEAD','METHOD',405)
      const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
      check(/^(fonts\/)?[\w.-]+$/.test(file)&&types[extname(file)],'MISSING',404)
      const path=join(base,'public',file)
      check(existsSync(path)&&statSync(path).isFile(),'MISSING',404)
      let body=readFileSync(path)
      res.setHeader('Content-Type',types[extname(file)])
      res.setHeader('Cache-Control','no-cache')
      if(extname(file)==='.mp4'){
        res.setHeader('Accept-Ranges','bytes')
        const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
        if(range){
          const start=+range[1],end=Math.min(range[2]?+range[2]:body.length-1,body.length-1)
          check(start<=end,'RANGE',416)
          res.statusCode=206
          res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+body.length)
          body=body.subarray(start,end+1)
        }
      }
      res.setHeader('Content-Length',body.length)
      res.end(req.method==='GET'?body:undefined)
    }catch(e){
      if(!(e instanceof Fault))console.error(e)
      json(e.status||500,{error:e instanceof Fault?e.message:'SERVER'})
    }
  })
  const timer=setInterval(()=>m.tick(),30000);timer.unref()
  server.on('close',()=>{clearInterval(timer);store.db.close()})
  return server
}
if(import.meta.main){
  const port=Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||4174)
  createApp().listen(port,'127.0.0.1',()=>console.log('UNLOQ local sandbox  http://127.0.0.1:'+port+'\nPrivate demo sign-ins are in data/local-accounts.txt'))
}
