// Transport-independent API handler. server.js (Node HTTP) and the private browser
// preview both call this, so the preview runs exactly the same rules and checks.
import {summarize} from './insights.js'
import {digest,STAFF} from './store.js'
import {identity} from './identity.js'
import {market} from './market.js'
import {check,Fault,string} from './rules.js'

export function createApi(store,dir,env={}){
  const {one}=store,m=market(store,undefined,(...x)=>id.mail(...x))
  const attempts=new Map(),writes=new Map()
  const id=identity(store,dir)
  // payload: parsed JSON object. cookie: raw session token or ''. res: {setHeader(name,value)} for Set-Cookie.
  async function handle(payload,cookie,res){
    try{
      const p=payload
      check(p&&typeof p==='object'&&!Array.isArray(p))
      const a=string(p.action,40),session=digest(cookie||'')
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
        check(writes.get(wslot)<=Number(env.UNLOQ_WRITES_PER_MINUTE||120),'LIMIT',429)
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
      return {status:200,body:{...view,model:!!env.UNLOQ_LOCAL_MODEL,result}}
    }catch(e){
      if(!(e instanceof Fault))console.error(e)
      return {status:e.status||500,body:{error:e instanceof Fault?e.message:'SERVER'}}
    }
  }
  return {handle,tick:()=>m.tick(),market:m,identity:id}
}
