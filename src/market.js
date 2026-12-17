import {uid,termsHash,DISCLOSURE,hash,token} from './store.js'
import {operations} from './operations.js'
import {trackStatus} from './providers.js'
import {check,integer,string,allocation,calculate,offer,DAY,FEE,PLUS} from './rules.js'
export function market({one,all,run,transaction},clock=Date.now,mail=()=>{}){
  const log=(who,act,ref)=>run('INSERT INTO audit(uid,action,ref,ts) VALUES(?,?,?,?)',who,act,ref,clock())
  const note=(who,en,ar)=>run('INSERT INTO notes(uid,en,ar,ts) VALUES(?,?,?,?)',who,en,ar,clock())
  // Optional email copy in the local outbox, only when the person kept email notices on
  const notify=(who,en,ar)=>{
    note(who,en,ar)
    const u=one('SELECT prefs FROM users WHERE id=? AND blocked=0',who)
    if(u&&JSON.parse(u.prefs).email!==false)mail(who,'notice',en+' · '+ar,'In-app notice copy. Local outbox only; nothing is sent.')
  }
  const ops=operations({one,all},clock)
  const plus=uid=>one('SELECT * FROM subscriptions WHERE uid=? AND until>? ORDER BY until DESC LIMIT 1',uid,clock())
  const active=id=>one("SELECT * FROM merchants WHERE uid=? AND status='approved'",id)
  function price(d){
    const terms=JSON.parse(d.terms)
    const caps=all("SELECT cap FROM reservations WHERE deal=? AND state!='waiting'",d.id)
    return calculate(terms.levels,caps.map(x=>x.cap),terms.n)
  }
  function close(d,end){
    const locked=price(d).hit?.price??null
    run("UPDATE deals SET state='closed',deadline=?,locked=? WHERE id=?",end,locked,d.id)
    for(const r of all('SELECT * FROM reservations WHERE deal=?',d.id)){
      const ok=locked&&r.state==='active'&&r.cap>=locked
      run('UPDATE reservations SET state=? WHERE deal=? AND uid=?',ok?'eligible':r.state==='waiting'?'waiting':'missed',d.id,r.uid)
      notify(r.uid,ok?'Offer available for 24 hours':'Group closed without an offer for you',ok?'عرض متاح لمدة 24 ساعة':'انتهت الحملة بدون عرض مؤهل لك')
    }
    log(null,'lock',d.id)
  }
  function tick(){
    transaction(()=>{
      for(const d of all("SELECT * FROM deals WHERE state='open' AND deadline<=?",clock()))close(d,d.deadline)
      run('DELETE FROM sessions WHERE expires<=?',clock())
    })
  }
  function post(id,before,after,event){
    run('INSERT INTO postings(event,oid,customer,merchant,platform,ts) VALUES(?,?,?,?,?,?)',
      event,id,after.customer-before.customer,after.merchant-before.merchant,after.platform-before.platform,clock())
  }
  function refund(o,amount){
    const n=o.refunded+integer(amount)
    const before=allocation(o.total,o.refunded,o.fee),after=allocation(o.total,n,o.fee)
    post(o.id,before,after,'refund:'+o.id+':'+n)
    run("UPDATE orders SET refunded=?,state=? WHERE id=?",n,n===o.total?'refunded':o.state,o.id)
    run("DELETE FROM settlements WHERE oid=? AND state='pending'",o.id)
    notify(o.buyer,'Refund posted to test ledger','تم تسجيل الاسترداد في دفتر التجربة')
  }
  function processAction(u,a,p){
    const me=u.id, now=clock()
    const role=(...allowed)=>check(allowed.includes(u.role),'FORBIDDEN',403)
    const id=typeof p.id==='string'?string(p.id,40):''
    const getDeal=()=>{const row=one('SELECT * FROM deals WHERE id=?',id);check(row,'MISSING');return row}
    const getOrder=()=>{const row=one('SELECT * FROM orders WHERE id=?',id);check(row,'MISSING');return row}
    const request=()=>{const row=one('SELECT * FROM requests WHERE id=? AND campaign IS NULL',id);check(row,'MISSING');return row}
    const summary=r=>JSON.parse(r.details).votes+one('SELECT COUNT(*) n FROM votes WHERE request=?',r.id).n
    // M1: new reservations, payments, requests and seller applications need a verified email
    if(['reserve','pay','request','apply','plus'].includes(a))check(u.verified,'VERIFY',403)
    switch(a){
      case 'watch': case 'vote':{
        role('buyer')
        const vote=a==='vote'
        if(vote)request();else getDeal()
        const table=vote?'votes':'saved',key=vote?'request':'deal'
        if(p.on===true)run('INSERT OR IGNORE INTO '+table+' VALUES(?,?)',id,me)
        else run('DELETE FROM '+table+' WHERE '+key+'=? AND uid=?',id,me)
        break
      }
      case 'request': case 'delete':{
        role('buyer')
        if(id){
          const r=request()
          check(r.owner===me,'FORBIDDEN',403)
          check(summary(r)<=1&&!one('SELECT id FROM proposals WHERE request=?',id),'IN_USE')
          run('DELETE FROM requests WHERE id=?',id)
        }
        if(a==='delete')break
        const key=id||uid()
        const en=string(p.title,80)
        const data={en,ar:en,spec:string(p.spec),target:integer(p.target,100),days:integer(p.days,1,90),votes:0}
        run('INSERT INTO requests(id,owner,details) VALUES(?,?,?)',key,me,JSON.stringify(data))
        run('INSERT INTO votes VALUES(?,?)',key,me)
        return {id:key}
      }
      case 'simulateInterest':{
        role('admin')
        const r=request(),data=JSON.parse(r.details)
        data.votes+=10
        run('UPDATE requests SET details=? WHERE id=?',JSON.stringify(data),id);break
      }
      case 'apply':{
        role('buyer')
        check(!one('SELECT uid FROM merchants WHERE uid=?',me),'EXISTS')
        run("INSERT INTO merchants VALUES(?,?,?,'pending',NULL)",me,string(p.company,70),string(p.reference,80))
        note('risk','Check merchant application','راجع طلب المورد');break
      }
      case 'verify':{
        role('risk')
        const state=p.accept===true?'approved':'rejected'
        check(run("UPDATE merchants SET status=?,reviewer=? WHERE uid=? AND status='pending'",state,me,id).changes,'MISSING')
        if(state==='approved')run("UPDATE users SET role='merchant' WHERE id=?",id)
        notify(id,'Merchant review completed','اكتملت مراجعة طلب المورد');break
      }
      case 'bid':{
        role('merchant')
        const r=request()
        check(active(me)&&summary(r)>=10&&r.owner!==me,'FORBIDDEN',403)
        const terms=offer(p)
        run('INSERT INTO proposals VALUES(?,?,?,?) ON CONFLICT(request,merchant) DO UPDATE SET offer=excluded.offer',uid(),id,me,JSON.stringify(terms))
        note('admin','New proposal ready for review','عرض مورد للمراجعة');break
      }
      case 'approve':{
        role('admin')
        const r=request(),details=JSON.parse(r.details)
        const b=one('SELECT * FROM proposals WHERE request=? AND id=?',id,string(p.bid))
        check(b&&active(b.merchant)&&summary(r)>=10,'MISSING')
        const terms=offer(JSON.parse(b.offer))
        check(terms.days<=details.days&&terms.levels[0][1]<=details.target,'OUTSIDE')
        const key=uid(), end=now+3*DAY
        const newDeal={id:key,custom:true,en:details.en,ar:details.ar,spec:[details.spec,details.spec],
          n:0,watch:0,delivery:terms.days,levels:terms.levels,stock:terms.stock,seller:active(b.merchant).company}
        run('INSERT INTO deals(id,merchant,terms,deadline) VALUES(?,?,?,?)',key,b.merchant,JSON.stringify(newDeal),end)
        // Immutable evidence of exactly what was approved, by whom, against which disclosures
        run("INSERT INTO offer_versions(deal,version,merchant,seller,terms,hash,disclosure,region,approved_by,reason,ts) VALUES(?,1,?,?,?,?,?,'VA',?,?,?)",
          key,b.merchant,newDeal.seller,JSON.stringify(newDeal),termsHash(JSON.stringify(newDeal)),DISCLOSURE,me,string(p.reason),now)
        run('UPDATE requests SET campaign=?,reason=? WHERE id=?',key,string(p.reason),id)
        for(const v of all('SELECT * FROM votes WHERE request=?',id))note(v.uid,'Requested product available. Reserve separately.','منتج طلبته متاح للحجز الاختياري')
        return {id:key}
      }
      case 'link':{
        role('creator');getDeal()
        run('INSERT OR IGNORE INTO creators(code,uid,deal) VALUES(?,?,?)',uid(),me,id);break
      }
      case 'visit':{
        check(run('UPDATE creators SET clicks=clicks+1 WHERE code=?',id).changes,'MISSING');break
      }
      case 'reserve': case 'undo':{
        role('buyer')
        const d=getDeal(),terms=JSON.parse(d.terms)
        check(d.state==='open'&&d.deadline>now,'CLOSED')
        const current=one('SELECT * FROM reservations WHERE deal=? AND uid=?',id,me)
        if(a==='undo'){
          run('DELETE FROM reservations WHERE deal=? AND uid=?',id,me)
          if(current?.state==='active'){
            const next=one("SELECT uid FROM reservations WHERE deal=? AND state='waiting' ORDER BY ts,rowid LIMIT 1",id)
            if(next){
              run("UPDATE reservations SET state='active' WHERE deal=? AND uid=?",id,next.uid)
              note(next.uid,'You left the waitlist and joined the group','انتقلت من الانتظار إلى الحجز')
            }
          }
          break
        }
        check(!d.paused&&active(d.merchant),'PAUSED')
        check(p.region==='VA','REGION')
        const state=current?.state??(price(d).count>=terms.stock?'waiting':'active')
        const code=p.referral?one('SELECT code FROM creators WHERE deal=? AND code=?',id,string(p.referral))?.code:null
        run('INSERT INTO reservations VALUES(?,?,?,?,?,?) ON CONFLICT(deal,uid) DO UPDATE SET cap=excluded.cap',id,me,integer(p.cap),now,code??null,state)
        note(me,state==='waiting'?'Waitlisted free':'Reservation saved. No charge.',state==='waiting'?'على قائمة الانتظار':'حجز مجاني دون تحصيل')
        break
      }
      case 'close':{
        role('admin')
        const d=getDeal();check(d.state==='open'&&!d.paused,'CLOSED');close(d,now);break
      }
      case 'pause':{
        role('risk','admin');getDeal()
        run('UPDATE deals SET paused=? WHERE id=?',p.on===true?1:0,id);break
      }
      case 'pay':{
        role('buyer')
        const d=getDeal()
        const r=one("SELECT * FROM reservations WHERE uid=? AND deal=? AND state='eligible'",me,id)
        // Plus status is checked here, on the server, at payment time and frozen on the order
        const fee=plus(me)?0:FEE,total=d.locked-FEE+fee
        check(r&&total===p.total&&p.currency==='USD'&&p.confirm===true,'OFFER')
        // The buyer must confirm the exact terms version shown to them
        check(p.terms===termsHash(d.terms),'TERMS')
        const prior=one('SELECT id FROM orders WHERE buyer=? AND deal=?',me,id)
        if(prior)return {id:prior.id}
        check(!d.paused&&active(d.merchant)&&d.deadline+DAY>now,'EXPIRED')
        check(one('SELECT COUNT(*) n FROM orders WHERE deal=?',id).n<JSON.parse(d.terms).stock,'STOCK')
        const oid=uid()
        run("INSERT INTO orders(id,deal,buyer,merchant,referral,total,state,created,terms,consent,fee) VALUES(?,?,?,?,?,?,'paid',?,?,?,?)",oid,id,me,d.merchant,r.referral,total,now,p.terms,now,fee)
        post(oid,{customer:0,merchant:0,platform:0},allocation(total,0,fee),'capture:'+oid)
        note(d.merchant,'New demo order','طلب تجريبي جديد');note(me,'Demo payment recorded','تم تسجيل الدفع التجريبي')
        return {id:oid}
      }
      case 'ship': case 'deliver':{
        const o=getOrder()
        if(a==='ship'){
          role('merchant')
          check(o.merchant===me&&o.state==='paid'&&!one('SELECT paused FROM deals WHERE id=?',o.deal).paused,'FORBIDDEN',403)
          run("UPDATE orders SET state='shipped',tracking=? WHERE id=?",string(p.tracking,60),id)
          notify(o.buyer,'Test shipment dispatched','شُحن الطلب التجريبي')
        }else{
          role('buyer')
          check(o.buyer===me&&o.state==='shipped','FORBIDDEN',403)
          run("UPDATE orders SET state='delivered' WHERE id=?",id)
        }
        break
      }
      case 'case':{
        role('buyer')
        const o=getOrder();check(o.buyer===me&&o.state!=='refunded','FORBIDDEN',403)
        check(!one("SELECT id FROM cases WHERE oid=? AND status='open'",id),'EXISTS')
        check(['return','dispute','report'].includes(p.kind))
        run('INSERT INTO cases(id,oid,uid,kind,body,ts) VALUES(?,?,?,?,?,?)',uid(),id,me,p.kind,string(p.reason,300),now)
        note('risk','Open order case','بلاغ جديد على طلب');break
      }
      case 'resolve':{
        role('risk')
        const c=one("SELECT * FROM cases WHERE id=? AND status='open'",id)
        check(c,'MISSING')
        if(p.amount)refund(one('SELECT * FROM orders WHERE id=?',c.oid),p.amount)
        run("UPDATE cases SET status='closed',resolution=? WHERE id=?",string(p.reason),id)
        notify(c.uid,'Case closed. Check order history.','أغلق البلاغ. راجع تاريخ الطلب');break
      }
      case 'reconcile':{
        role('finance')
        const o=getOrder()
        run('INSERT INTO reconciliation VALUES(?,?,?,?,?)',uid(),id,o.total-o.refunded,integer(p.reported,0),now)
        break
      }
      case 'settle':case 'release':{
        const o=getOrder()
        check(o.state==='delivered'&&!o.paidout&&!one("SELECT id FROM cases WHERE oid=? AND status='open'",id),'HOLD')
        const match=one('SELECT * FROM reconciliation WHERE oid=? ORDER BY rowid DESC LIMIT 1',id)
        check(match&&match.reported===o.total-o.refunded&&match.expected===match.reported,'MISMATCH')
        const amount=allocation(o.total,o.refunded,o.fee).merchant
        if(a==='settle'){
          role('finance')
          check(!one('SELECT id FROM settlements WHERE oid=?',id),'EXISTS')
          run('INSERT INTO settlements(id,oid,maker,amount) VALUES(?,?,?,?)',uid(),id,me,amount)
        }else{
          role('admin')
          check(run("UPDATE settlements SET checker=?,state='posted' WHERE oid=? AND maker<>? AND state='pending' AND amount=?",me,id,me,amount).changes,'HOLD')
          run('UPDATE orders SET paidout=? WHERE id=?',amount,id)
        }
        break
      }
      case 'plus':{
        // Optional membership. Simulated: no card is charged. It never changes prices, tiers or anyone's eligibility.
        role('buyer');check(typeof p.on==='boolean')
        const current=plus(me)
        if(p.on){
          if(current?.canceled)run('UPDATE subscriptions SET canceled=NULL WHERE id=?',current.id)
          else if(!current)run("INSERT INTO subscriptions(id,uid,plan,price,started,until,mode) VALUES(?,?,'plus-monthly',?,?,?,'simulated')",uid(),me,PLUS.price,now,now+PLUS.days*DAY)
          notify(me,'UNLOQ Plus is active (simulation)','اشتراك UNLOQ Plus مفعّل (تجربة)')
        }else{
          check(current,'MISSING')
          // Cancelling stops renewal; benefits stay until the end of the period already covered
          if(!current.canceled)run('UPDATE subscriptions SET canceled=? WHERE id=?',now,current.id)
        }
        break
      }
      case 'prefs':{
        check(typeof p.email==='boolean')
        run('UPDATE users SET prefs=? WHERE id=?',JSON.stringify({email:p.email}),me);break
      }
      case 'export':{
        // Self-service copy of the caller's own records. Never includes other people.
        run("INSERT INTO privacy(id,uid,kind,status,ts,decided) VALUES(?,?,'export','done',?,?)",uid(),me,now,now)
        return {export:{
          generated:new Date(now).toISOString(),
          account:one('SELECT id,email,role,name,created,verified,prefs FROM users WHERE id=?',me),
          reservations:all('SELECT deal,cap,ts,state FROM reservations WHERE uid=?',me),
          saved:all('SELECT deal FROM saved WHERE uid=?',me),
          votes:all('SELECT request FROM votes WHERE uid=?',me),
          requests:all('SELECT id,details,campaign FROM requests WHERE owner=?',me),
          orders:all('SELECT id,deal,total,refunded,state,tracking,created,terms,consent FROM orders WHERE buyer=?',me),
          cases:all('SELECT id,oid,kind,body,status,resolution,ts FROM cases WHERE uid=?',me),
          notifications:all('SELECT en,ar,ts FROM notes WHERE uid=?',me),
          privacy:all('SELECT kind,status,ts,decided FROM privacy WHERE uid=?',me)
        }}
      }
      case 'erase':{
        role('buyer','creator')
        check(!one("SELECT id FROM privacy WHERE uid=? AND kind='erase' AND status='open'",me),'EXISTS')
        run("INSERT INTO privacy(id,uid,kind,ts) VALUES(?,?,'erase',?)",uid(),me,now)
        note('risk','Privacy deletion request to review','طلب حذف بيانات للمراجعة');break
      }
      case 'privacy':{
        role('risk')
        const q=one("SELECT * FROM privacy WHERE id=? AND kind='erase' AND status='open'",id)
        check(q,'MISSING')
        check(q.uid!==me,'CONFLICT',403) // no self-review
        if(p.accept===true){
          // Financial records stay for accounting; open obligations block erasure
          check(!one("SELECT id FROM orders WHERE buyer=? AND state IN('paid','shipped')",q.uid),'HOLD')
          check(!one("SELECT id FROM cases WHERE uid=? AND status='open'",q.uid),'HOLD')
          run('DELETE FROM sessions WHERE uid=?',q.uid)
          run('DELETE FROM saved WHERE uid=?',q.uid);run('DELETE FROM votes WHERE uid=?',q.uid)
          run("DELETE FROM reservations WHERE uid=? AND deal IN (SELECT id FROM deals WHERE state='open')",q.uid)
          run("UPDATE users SET email=?,name='Erased',pass=?,blocked=1,mfa=NULL,mfa_pending=NULL,prefs='{\"email\":false}' WHERE id=?",'erased-'+q.uid+'@invalid',hash(token()),q.uid)
          run("DELETE FROM notes WHERE uid=?",q.uid)
        }
        run("UPDATE privacy SET status=?,reviewer=?,decided=? WHERE id=?",p.accept===true?'erased':'declined',me,now,id)
        break
      }
      default:check(false,'UNKNOWN',404)
    }
    return {}
  }
  function act(u,a,p){
    return transaction(()=>{
      const out=processAction(u,a,p)
      log(u.id,a,out.id||p.id||null)
      return out
    })
  }
  function snapshot(u){
    const me=u?.id??'',role=u?.role??'guest'
    const member=role==='buyer'?plus(me):null
    const deals=all('SELECT * FROM deals ORDER BY rowid').map(d=>{
      const terms=JSON.parse(d.terms)
      const r=one('SELECT * FROM reservations WHERE uid=? AND deal=?',me,d.id)
      const saved=!!one('SELECT 1 FROM saved WHERE deal=? AND uid=?',d.id,me)
      const order=one('SELECT id,total,refunded,state,tracking FROM orders WHERE deal=? AND buyer=?',d.id,me)
      const lock=d.state==='closed'?{price:d.locked,pay:d.locked&&member?d.locked-FEE:d.locked,eligible:r?.state==='eligible',until:d.deadline+DAY}:null
      const quote=price(d)
      const evidence=one('SELECT version,hash,disclosure,region,ts FROM offer_versions WHERE deal=? ORDER BY version DESC LIMIT 1',d.id)
      return {...terms,terms:termsHash(d.terms),evidence,end:d.deadline,quote,paused:d.paused,stock:terms.stock,cap:r?.cap??null,waiting:r?.state==='waiting',
        watch:terms.watch+one('SELECT count(*) n FROM saved WHERE deal=? AND uid<>?',d.id,me).n,
        saved,lock,order,refund:order?.state==='refunded',mine:d.merchant===me}
    })
    const requests=[]
    for(const r of all('SELECT * FROM requests ORDER BY rowid DESC')){
      const data=JSON.parse(r.details),mine=r.owner===me
      const voted=!!one('SELECT 1 FROM votes WHERE request=? AND uid=?',r.id,me)
      const total=data.votes+one('SELECT count(*) n FROM votes WHERE request=?',r.id).n
      if(role==='merchant'&&(total<10||r.campaign||mine))continue
      if(role==='merchant')data.votes=Math.floor(total/10)*10
      else data.votes=total-Number(voted)
      if(!mine&&role!=='admin')delete data.target
      const bids=['admin','merchant'].includes(role)?all('SELECT * FROM proposals WHERE request=? AND (merchant=? OR ?=1)',r.id,me,Number(role==='admin')).map(b=>({
        id:b.id,...JSON.parse(b.offer),seller:active(b.merchant)?.company
      })):[]
      requests.push({...data,id:r.id,mine,voted,bids,campaign:r.campaign})
    }
    const output={user:u?{role,name:u.name,email:u.email}:null,deals,requests}
    if(role==='buyer'){
      const last=one('SELECT * FROM subscriptions WHERE uid=? ORDER BY until DESC LIMIT 1',me)
      const waived=one('SELECT COUNT(*) n FROM orders WHERE buyer=? AND fee=0 AND refunded<total',me).n
      output.plus={price:PLUS.price,days:PLUS.days,active:!!member,until:member?.until??null,canceled:!!member?.canceled,saved:waived*FEE,ever:!!last}
    }
    if(['admin','finance'].includes(role)){
      const n=one('SELECT COUNT(DISTINCT uid) n FROM subscriptions WHERE until>?',clock()).n
      output.plusStats={members:n,monthly:n*PLUS.price,waived:one('SELECT COUNT(*) n FROM orders WHERE fee=0 AND refunded<total').n*FEE}
    }
    if(!u)return output
    output.notes=all('SELECT en,ar,ts FROM notes WHERE uid=? ORDER BY id DESC LIMIT 20',me)
    output.merchant=one('SELECT company,status FROM merchants WHERE uid=?',me)
    if(['risk','buyer'].includes(role))output.cases=all('SELECT id,oid,kind,body,status,resolution FROM cases WHERE uid=? OR ?=1 ORDER BY rowid DESC',me,Number(role==='risk'))
    if(role==='risk'){
      output.pending=all("SELECT uid,company,reference FROM merchants WHERE status='pending'")
      output.flags=all("SELECT merchant,COUNT(*) sales,SUM(total) gross,SUM(refunded) refunds FROM orders WHERE created>=? GROUP BY merchant",clock()-365*DAY)
      output.exceptions=all('SELECT * FROM reconciliation WHERE expected!=reported ORDER BY rowid DESC LIMIT 40')
      output.signals=ops.fraudSignals()
      output.privacy=all("SELECT id,kind,status,ts FROM privacy WHERE kind='erase' AND status='open' ORDER BY ts")
    }
    if(['risk','admin'].includes(role))output.audit=all('SELECT action,ref,ts FROM audit ORDER BY id DESC LIMIT 30')
    if(['merchant','admin','finance','buyer','risk'].includes(role)){
      const where=role==='merchant'?'merchant=?':role==='buyer'?'buyer=?':'1=?'
      output.orders=all('SELECT id,deal,merchant,total,refunded,state,tracking,created,paidout,fee FROM orders WHERE '+where+' ORDER BY created DESC',where==='1=?'?1:me).map(o=>{
        o.carrier=trackStatus(o.tracking)?.status||null
        if(role==='buyer')return {id:o.id,deal:o.deal,total:o.total,refunded:o.refunded,state:o.state,tracking:o.tracking,carrier:o.carrier}
        const net=allocation(o.total,o.refunded,o.fee)
        const rec=one('SELECT * FROM reconciliation WHERE oid=? ORDER BY rowid DESC LIMIT 1',o.id)
        return {...o,net,balance:net.merchant-o.paidout,settlement:one('SELECT state FROM settlements WHERE oid=?',o.id)?.state,
          matched:!!rec&&rec.expected===net.customer&&rec.reported===net.customer}
      })
    }
    if(role==='admin')output.analytics=ops.analytics()
    if(role==='merchant')output.inventory=ops.inventory(me)
    if(['finance','admin'].includes(role))output.ledger=all('SELECT * FROM postings ORDER BY id DESC')
    if(role==='creator')output.links=all('SELECT * FROM creators WHERE uid=?',me).map(l=>{
      const m=one('SELECT COUNT(*) conversions,COALESCE(SUM(total-refunded),0) gross FROM orders WHERE referral=? AND total>refunded',l.code)
      return {...l,...m}
    })
    return output
  }
  return {act,snapshot,tick,log}
}
