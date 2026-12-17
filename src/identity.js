// M1 identity: verified email via a local outbox, single-use hashed tokens, recovery,
// staff TOTP enrollment and a short fresh-re-authentication window for privileged actions.
// Nothing here sends mail. The outbox is a database table plus a private local log file.
import {appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {uid,digest,hash,matches,token,STAFF} from './store.js'
import {check,string} from './rules.js'
import {checkTotp,newSecret,otpauth,rawToken,tokenDigest,ELEVATION} from './security.js'
const HOUR=3600000
export const TOKEN_LIFE={verify:24*HOUR,recover:HOUR}
// Staff actions that never need fresh re-authentication
const OPEN=new Set(['state','logout','elevate','mfaSetup','mfaConfirm','prefs','export','resend','visit'])
export const needsElevation=(role,action)=>STAFF.includes(role)&&!OPEN.has(action)
export function identity({one,run,all},dir,clock=Date.now){
  function mail(user,kind,subject,body){
    run('INSERT INTO outbox(uid,kind,subject,body,ts) VALUES(?,?,?,?,?)',user,kind,subject,body,clock())
    if(dir)appendFileSync(join(dir,'outbox.log'),new Date(clock()).toISOString()+' '+kind+' '+user+' '+subject+'\n'+body+'\n\n',{mode:0o600})
  }
  function issue(user,purpose){
    // A new token invalidates any earlier unused token for the same purpose
    run('UPDATE tokens SET used=? WHERE uid=? AND purpose=? AND used IS NULL',clock(),user,purpose)
    const raw=rawToken()
    run('INSERT INTO tokens VALUES(?,?,?,?,NULL,?)',tokenDigest(raw),user,purpose,clock()+TOKEN_LIFE[purpose],clock())
    return raw
  }
  function redeem(raw,purpose){
    check(typeof raw==='string'&&/^[0-9a-f]{48}$/.test(raw),'TOKEN')
    const row=one('SELECT * FROM tokens WHERE digest=? AND purpose=?',tokenDigest(raw),purpose)
    check(row&&!row.used&&row.expires>clock(),'TOKEN')
    check(run('UPDATE tokens SET used=? WHERE digest=? AND used IS NULL',clock(),row.digest).changes,'TOKEN')
    return row.uid
  }
  function sendVerify(u){
    const raw=issue(u.id,'verify')
    mail(u.id,'verify','Confirm your UNLOQ local email · تأكيد البريد','Local sandbox code (valid 24 hours, single use):\n'+raw)
  }
  function credentials(p){
    const email=string(p.email,150).toLowerCase(),pass=string(p.password,180)
    check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&pass.length>=12,'LOGIN')
    return {email,pass}
  }
  function startSession(res,user,old){
    run('DELETE FROM sessions WHERE digest=?',old)
    const raw=token()
    run('INSERT INTO sessions(digest,uid,expires,elevated,created) VALUES(?,?,?,0,?)',digest(raw),user.id,clock()+8*HOUR,clock())
    res.setHeader('Set-Cookie','uq='+raw+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800')
  }
  // Anonymous or session-management actions. Returns {user,result} or null when not handled.
  function anonymous(a,p,res,session,current){
    if(a==='logout'){
      run('DELETE FROM sessions WHERE digest=?',session)
      res.setHeader('Set-Cookie','uq=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
      return {user:null}
    }
    if(a==='signup'||a==='login'){
      const {email,pass}=credentials(p)
      let user=one('SELECT * FROM users WHERE email=?',email)
      if(a==='signup'){
        check(!user,'EXISTS')
        const id=uid()
        run("INSERT INTO users(id,email,pass,role,name,blocked,created,verified) VALUES(?,?,?,'buyer',?,0,?,0)",id,email,hash(pass),string(p.name,60),clock())
        user=one('SELECT * FROM users WHERE id=?',id)
        sendVerify(user)
      }else check(user&&!user.blocked&&matches(pass,user.pass),'LOGIN',401)
      startSession(res,user,session)
      return {user}
    }
    if(a==='recover'){
      // Same answer whether or not the address exists, to avoid account discovery
      const email=string(p.email,150).toLowerCase()
      const user=one('SELECT * FROM users WHERE email=? AND blocked=0',email)
      if(user)mail(user.id,'recover','Reset your UNLOQ local password · استعادة كلمة المرور','Local sandbox code (valid 1 hour, single use):\n'+issue(user.id,'recover'))
      return {user:current,result:{sent:true}}
    }
    if(a==='reset'){
      const pass=string(p.password,180);check(pass.length>=12,'LOGIN')
      const id=redeem(p.token,'recover')
      run('UPDATE users SET pass=? WHERE id=?',hash(pass),id)
      run('DELETE FROM sessions WHERE uid=?',id) // revoke every session, including stolen ones
      mail(id,'security','Your UNLOQ local password changed · تم تغيير كلمة المرور','All sessions were signed out.')
      return {user:null,result:{reset:true}}
    }
    if(a==='confirm'){
      const id=redeem(p.token,'verify')
      check(!current||current.id===id,'TOKEN')
      run('UPDATE users SET verified=1 WHERE id=?',id)
      return {user:current&&one('SELECT * FROM users WHERE id=?',id),result:{verified:true}}
    }
    return null
  }
  // Signed-in identity actions
  function signedIn(u,a,p,session){
    switch(a){
      case 'resend':check(!u.verified,'EXISTS');sendVerify(u);return {}
      case 'mfaSetup':{
        check(STAFF.includes(u.role)&&!u.mfa,'FORBIDDEN',403)
        // The secret is shown once and stays pending until a valid code confirms it
        const secret=newSecret()
        run('UPDATE users SET mfa_pending=? WHERE id=?',secret,u.id)
        return {secret,uri:otpauth(secret,u.email)}
      }
      case 'mfaConfirm':{
        check(STAFF.includes(u.role)&&!u.mfa,'FORBIDDEN',403)
        const step=checkTotp(u.mfa_pending,p.code,clock())
        check(step!==null,'MFA_CODE')
        run('UPDATE users SET mfa=mfa_pending,mfa_pending=NULL,mfa_step=? WHERE id=?',step,u.id)
        run('UPDATE sessions SET elevated=? WHERE digest=?',clock()+ELEVATION,session)
        mail(u.id,'security','Two-step sign-in enabled · تم تفعيل التحقق بخطوتين','Authenticator enrolled for staff actions.')
        return {enabled:true}
      }
      case 'elevate':{
        check(STAFF.includes(u.role),'FORBIDDEN',403)
        check(u.mfa,'MFA_SETUP',403)
        // Password and current code are both required: fresh re-authentication
        check(typeof p.password==='string'&&matches(p.password,u.pass),'MFA_CODE')
        const step=checkTotp(u.mfa,p.code,clock(),u.mfa_step)
        check(step!==null,'MFA_CODE')
        run('UPDATE users SET mfa_step=? WHERE id=?',step,u.id)
        run('UPDATE sessions SET elevated=? WHERE digest=?',clock()+ELEVATION,session)
        return {until:clock()+ELEVATION}
      }
    }
    return null
  }
  function guard(u,a,session){
    if(!needsElevation(u.role,a))return
    check(u.mfa,'MFA_SETUP',403)
    const s=one('SELECT elevated FROM sessions WHERE digest=?',session)
    check(s&&s.elevated>clock(),'REAUTH',403)
  }
  const mailbox=u=>all('SELECT kind,subject,body,ts FROM outbox WHERE uid=? ORDER BY id DESC LIMIT 10',u.id)
  return {anonymous,signedIn,guard,mail,mailbox}
}
