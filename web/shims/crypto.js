// Browser stand-in for node:crypto used only by the private preview build.
import {Buffer} from 'buffer'
import {sha256} from '@noble/hashes/sha2'
import {sha1} from '@noble/hashes/legacy'
import {hmac} from '@noble/hashes/hmac'
import {scrypt} from '@noble/hashes/scrypt'
const algs={sha256,sha1}
const bytes=(d,enc)=>typeof d==='string'?Buffer.from(d,enc||'utf8'):d
class Hash{
  constructor(alg,key){this.h=key?hmac.create(algs[alg],bytes(key)):algs[alg].create()}
  update(d,enc){this.h.update(bytes(d,enc));return this}
  digest(enc){const b=Buffer.from(this.h.digest());return enc?b.toString(enc):b}
}
export const createHash=a=>new Hash(a)
export const createHmac=(a,k)=>new Hash(a,k)
export const randomBytes=n=>{const b=Buffer.alloc(n);globalThis.crypto.getRandomValues(b);return b}
// Preview only: lower scrypt cost so a phone signs in quickly. The Node server keeps N=32768.
export const scryptSync=(p,salt,len)=>Buffer.from(scrypt(bytes(p),bytes(salt),{N:1024,r:8,p:1,dkLen:len}))
export function timingSafeEqual(a,b){
  if(a.length!==b.length)throw new RangeError('Input buffers must have the same byte length')
  let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0
}
