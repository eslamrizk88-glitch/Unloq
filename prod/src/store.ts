// Typed PostgreSQL storage adapter for the UNLOQ production track.
// Same business rules as the local sandbox: pricing and fee math come from ../../src/rules.js.
import pg from 'pg'
import {createHash,randomBytes} from 'node:crypto'
import {allocation,check,DAY} from '../../src/rules.js'

export type Role='buyer'|'merchant'|'creator'|'admin'|'finance'|'risk'|'system'
export interface Actor {id:string, role:Role, verified?:boolean}
/** Integer US cents. */
export type Cents=number
export interface Terms {levels:[number,Cents][], stock:number, n?:number, [k:string]:unknown}
type Tx=pg.PoolClient

const RETRYABLE=new Set(['40001','40P01']) // serialization failure, deadlock
export const id=()=>randomBytes(10).toString('hex')
export const hashTerms=(t:Terms)=>createHash('sha256').update(JSON.stringify(t)).digest('hex')

/** Creates the application pool. The error listener evicts connections broken by a database restart. */
export function createPool(connectionString:string,onError:(e:Error)=>void=()=>{}){
  const pool=new pg.Pool({connectionString,max:10,idleTimeoutMillis:30000})
  pool.on('error',onError)
  return pool
}
/**
 * Runs fn in a SERIALIZABLE transaction scoped to the actor (row security reads unloq.uid / unloq.role).
 * Retries serialization failures and deadlocks with jittered backoff. Never retries business errors.
 */
export async function withTx<T>(pool:pg.Pool,actor:Actor,fn:(tx:Tx)=>Promise<T>,retries=8):Promise<T>{
  for(let attempt=0;;attempt++){
    const tx=await pool.connect()
    try{
      await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
      await tx.query("SELECT set_config('search_path','unloq',true),set_config('unloq.uid',$1,true),set_config('unloq.role',$2,true)",[actor.id,actor.role])
      const out=await fn(tx)
      await tx.query('COMMIT')
      return out
    }catch(e){
      await tx.query('ROLLBACK').catch(()=>{})
      const code=(e as {code?:string}).code
      if(code&&RETRYABLE.has(code)&&attempt<retries){await new Promise(r=>setTimeout(r,5+Math.random()*20*(attempt+1)));continue}
      throw e
    }finally{tx.release()}
  }
}

async function quote(tx:Tx,deal:string,terms:Terms){
  const rows=[]
  for(const [min,price] of terms.levels){
    const {rows:[r]}=await tx.query<{n:number}>('SELECT tier_count($1,$2) n',[deal,price])
    rows.push({min,price,count:(terms.n??0)+r.n})
  }
  const hit=rows.filter(r=>r.count>=r.min).at(-1)
  return {rows,hit,price:(hit??rows[0]).price}
}

export function market(pool:pg.Pool,clock:()=>number=Date.now){
  const audit=(tx:Tx,who:string|null,action:string,ref:string|null)=>tx.query('INSERT INTO audit(uid,action,ref) VALUES($1,$2,$3)',[who,action,ref])
  return {
    async createDeal(merchant:Actor,approver:Actor,dealId:string,terms:Terms,deadline:number,reason:string){
      check(approver.role==='admin'&&approver.id!==merchant.id,'FORBIDDEN',403)
      return withTx(pool,approver,async tx=>{
        const hash=hashTerms(terms)
        await tx.query('INSERT INTO deals(id,merchant,terms,terms_hash,stock,deadline) VALUES($1,$2,$3,$4,$5,to_timestamp($6/1000.0))',[dealId,merchant.id,terms,hash,terms.stock,deadline])
        await tx.query("INSERT INTO offer_versions(deal,version,terms,hash,disclosure,approved_by,reason) VALUES($1,1,$2,$3,'fee-99c-v1|commission-5pct-merchandise|before-tax|VA-only',$4,$5)",[dealId,terms,hash,approver.id,reason])
        await audit(tx,approver.id,'approve',dealId)
        return hash
      })
    },
    async reserve(buyer:Actor,deal:string,cap:Cents,region:string){
      check(buyer.role==='buyer','FORBIDDEN',403);check(buyer.verified,'VERIFY',403);check(region==='VA','REGION')
      check(Number.isSafeInteger(cap)&&cap>0,'INVALID')
      return withTx(pool,buyer,async tx=>{
        // Lock order everywhere: deals row first, then reservations/orders
        const {rows:[d]}=await tx.query('SELECT * FROM deals WHERE id=$1 FOR UPDATE',[deal])
        check(d&&d.state==='open'&&!d.paused&&new Date(d.deadline).getTime()>clock(),'CLOSED')
        const {rows:[c]}=await tx.query<{n:number}>('SELECT reservation_count($1) n',[deal])
        const state=(d.terms.n??0)+c.n>=d.stock?'waiting':'active'
        await tx.query('INSERT INTO reservations(deal,uid,cap,state) VALUES($1,$2,$3,$4) ON CONFLICT(deal,uid) DO UPDATE SET cap=excluded.cap',[deal,buyer.id,cap,state])
        await audit(tx,buyer.id,'reserve',deal)
        return quote(tx,deal,d.terms)
      })
    },
    /** Closes a group atomically: freezes the lowest qualifying tier and marks eligibility. Safe to repeat. */
    async close(deal:string){
      return withTx(pool,{id:'scheduler',role:'system'},async tx=>{
        const {rows:[d]}=await tx.query('SELECT * FROM deals WHERE id=$1 FOR UPDATE',[deal])
        check(d,'MISSING')
        if(d.state==='closed')return d.locked as Cents|null
        const q=await quote(tx,deal,d.terms)
        const locked=q.hit?.price??null
        await tx.query("UPDATE deals SET state='closed',locked=$2 WHERE id=$1",[deal,locked])
        await tx.query(`UPDATE reservations SET state=CASE WHEN state='active' AND $2::integer IS NOT NULL AND cap>=$2 THEN 'eligible' WHEN state='waiting' THEN 'waiting' ELSE 'missed' END WHERE deal=$1`,[deal,locked])
        await tx.query("INSERT INTO outbox(uid,kind,body) SELECT uid,'offer',jsonb_build_object('deal',deal,'state',state) FROM reservations WHERE deal=$1",[deal])
        await audit(tx,null,'lock',deal)
        return locked as Cents|null
      })
    },
    /** One order per buyer per group; never sells past stock, even under concurrent processes. */
    async pay(buyer:Actor,deal:string,total:Cents,terms:string){
      check(buyer.role==='buyer'&&buyer.verified,'FORBIDDEN',403)
      return withTx(pool,buyer,async tx=>{
        const {rows:[d]}=await tx.query('SELECT * FROM deals WHERE id=$1 FOR UPDATE',[deal])
        check(d&&d.state==='closed'&&d.locked===total,'OFFER')
        check(terms===d.terms_hash,'TERMS')
        check(!d.paused&&new Date(d.deadline).getTime()+DAY>clock(),'EXPIRED')
        const {rows:[r]}=await tx.query("SELECT 1 FROM reservations WHERE deal=$1 AND uid=$2 AND state='eligible'",[deal,buyer.id])
        check(r,'OFFER')
        const {rows:[prior]}=await tx.query<{id:string}>('SELECT id FROM orders WHERE deal=$1 AND buyer=$2',[deal,buyer.id])
        if(prior)return prior.id
        check(d.sold<d.stock,'STOCK')
        const oid=id()
        await tx.query('UPDATE deals SET sold=sold+1 WHERE id=$1',[deal])
        await tx.query("INSERT INTO orders(id,deal,buyer,merchant,total,state,terms_hash,consent) VALUES($1,$2,$3,$4,$5,'paid',$6,now())",[oid,deal,buyer.id,d.merchant,total,terms])
        const a=allocation(total)
        await tx.query('INSERT INTO postings(event,oid,customer,merchant,platform) VALUES($1,$2,$3,$4,$5)',['capture:'+oid,oid,a.customer,a.merchant,a.platform])
        await audit(tx,buyer.id,'pay',oid)
        return oid
      })
    },
    /** Applies an external or scheduled event exactly once, keyed by its unique id. */
    async once<T>(key:string,kind:string,fn:(tx:Tx)=>Promise<T>):Promise<{applied:boolean,result:T|null}>{
      return withTx(pool,{id:'worker',role:'system'},async tx=>{
        const {rowCount}=await tx.query('INSERT INTO events(key,kind) VALUES($1,$2) ON CONFLICT DO NOTHING',[key,kind])
        if(!rowCount){
          const {rows:[e]}=await tx.query('SELECT result FROM events WHERE key=$1',[key])
          return {applied:false,result:e.result as T}
        }
        const result=await fn(tx)
        await tx.query('UPDATE events SET result=$2 WHERE key=$1',[key,JSON.stringify(result??null)])
        return {applied:true,result}
      })
    },
    async ordersFor(actor:Actor){
      return withTx(pool,actor,async tx=>(await tx.query('SELECT id,deal,buyer,merchant,total,state FROM orders ORDER BY created')).rows)
    }
  }
}
