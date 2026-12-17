// M1 security primitives: RFC 6238 TOTP (no dependencies) and single-use hashed tokens.
import {createHmac,randomBytes,createHash,timingSafeEqual} from 'node:crypto'
const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const STEP=30000
export const ELEVATION=15*60000
export function base32(buf){
  let bits=0,value=0,out=''
  for(const byte of buf){value=value<<8|byte;bits+=8;while(bits>=5){out+=ALPHABET[value>>>bits-5&31];bits-=5}}
  if(bits)out+=ALPHABET[value<<5-bits&31]
  return out
}
export function unbase32(s){
  let bits=0,value=0;const out=[]
  for(const c of s.replace(/=+$/,'').toUpperCase()){
    const i=ALPHABET.indexOf(c);if(i<0)throw Error('base32')
    value=value<<5|i;bits+=5
    if(bits>=8){out.push(value>>>bits-8&255);bits-=8}
  }
  return Buffer.from(out)
}
export const newSecret=()=>base32(randomBytes(20))
export function hotp(secret,counter){
  const msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(counter))
  const h=createHmac('sha1',unbase32(secret)).update(msg).digest()
  const o=h[19]&15
  return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0')
}
export const totp=(secret,time=Date.now())=>hotp(secret,Math.floor(time/STEP))
// Returns the matched time step (allowing one step of clock skew each way) or null.
// Callers persist the step and reject codes at or below it to stop replay.
export function checkTotp(secret,code,time=Date.now(),lastStep=-1){
  if(typeof code!=='string'||!/^\d{6}$/.test(code)||!secret)return null
  const now=Math.floor(time/STEP)
  for(const step of [now-1,now,now+1]){
    if(step<=lastStep)continue
    const a=Buffer.from(hotp(secret,step)),b=Buffer.from(code)
    if(timingSafeEqual(a,b))return step
  }
  return null
}
export const otpauth=(secret,email)=>'otpauth://totp/UNLOQ%20local:'+encodeURIComponent(email)+'?secret='+secret+'&issuer=UNLOQ%20local'
export const rawToken=()=>randomBytes(24).toString('hex')
export const tokenDigest=t=>createHash('sha256').update('unloq-token:'+t).digest('hex')
