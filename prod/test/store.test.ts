// M2 exit tests against a real, disposable PostgreSQL 16 cluster.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import pg from 'pg'
import {cluster} from './pg.ts'
import {migrate} from '../src/migrate.ts'
import {market,hashTerms,type Actor,type Terms} from '../src/store.ts'

const here=fileURLToPath(new URL('.',import.meta.url))
const skip=!!process.env.SKIP_PG

test('PostgreSQL production track',{skip},async t=>{
  const db=await cluster()
  const owner=new pg.Client({connectionString:db.owner});await owner.connect()
  owner.on('error',()=>{}) // the restart test kills this connection on purpose
  t.after(async()=>{await owner.end().catch(()=>{});db.stop()})

  await t.test('migrations apply, roll back and re-apply',async()=>{
    assert.deepEqual(await migrate(owner,'up'),['001_core'])
    assert.deepEqual(await migrate(owner,'up'),[])
    assert.deepEqual(await migrate(owner,'down'),['001_core'])
    assert.equal((await owner.query("SELECT count(*)::int n FROM pg_namespace WHERE nspname='unloq'")).rows[0].n,0)
    assert.deepEqual(await migrate(owner,'up'),['001_core'])
    // A login role for the application with only the app grants
    await owner.query("CREATE ROLE unloq_web LOGIN PASSWORD '"+db.appPass+"' IN ROLE unloq_app")
  })

  const pool=new pg.Pool({connectionString:db.appUrl,max:12})
  pool.on('error',()=>{}) // required: idle clients die on a server restart and are evicted
  t.after(()=>pool.end())
  const m=market(pool)
  const users:Record<string,Actor>={}
  const seed=async(idv:string,role:Actor['role'])=>{
    await owner.query("INSERT INTO unloq.users(id,email,pass,role,name,verified) VALUES($1,$2,'x',$3,$1,true)",[idv,idv+'@unloq.test',role])
    users[idv]={id:idv,role,verified:true}
  }
  for(const [k,r] of [['admin','admin'],['merchant','merchant'],['finance','finance']] as const)await seed(k,r)
  for(let i=0;i<8;i++)await seed('b'+i,'buyer')
  const terms:Terms={levels:[[2,1099]],stock:1,n:0}
  const future=Date.now()+60000

  await t.test('approval writes immutable evidence; app role cannot rewrite history',async()=>{
    const h=await m.createDeal(users.merchant,users.admin,'last',terms,future,'test fixture')
    assert.equal(h,hashTerms(terms))
    await assert.rejects(m.createDeal(users.admin,users.admin,'self',terms,future,'x'),/FORBIDDEN/)
    const app=await pool.connect()
    try{
      await assert.rejects(app.query("UPDATE unloq.offer_versions SET reason='edited'"),/permission denied|append only/)
      await assert.rejects(app.query("UPDATE unloq.deals SET terms='{}' WHERE id='last'"),/immutable terms/)
      await assert.rejects(app.query('DELETE FROM unloq.postings'),/permission denied/)
      await assert.rejects(app.query('SELECT * FROM unloq.daily_totals'),/permission denied/)
    }finally{app.release()}
  })

  await t.test('final unit: concurrent payments from separate processes sell exactly one',async()=>{
    for(let i=0;i<8;i++)await m.reserve(users['b'+i],'last',1099,'VA')
    // stock=1: the first reservation is active, the rest are waitlisted and never count toward tiers
    await owner.query("UPDATE unloq.reservations SET state='active' WHERE deal='last'") // simulate promotions for the race
    assert.equal(await m.close('last'),1099)
    const workers=Array.from({length:8},(_,i)=>new Promise<string>((res,rej)=>{
      const child=spawn(process.execPath,[join(here,'pay-worker.ts'),db.appUrl,'b'+i,'last','1099',hashTerms(terms)],{stdio:['ignore','pipe','pipe']})
      let out='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>out+=d)
      child.on('exit',()=>res(out.trim()));child.on('error',rej)
    }))
    const results=await Promise.all(workers)
    assert.equal(results.filter(r=>r.startsWith('OK')).length,1,results.join('\n'))
    assert.ok(results.filter(r=>!r.startsWith('OK')).every(r=>/STOCK/.test(r)),results.join('\n'))
    const {rows:[d]}=await owner.query("SELECT sold,stock FROM unloq.deals WHERE id='last'")
    assert.deepEqual(d,{sold:1,stock:1})
    assert.equal((await owner.query('SELECT count(*)::int n FROM unloq.orders')).rows[0].n,1)
  })

  await t.test('row security: buyers see only their own orders and reservations',async()=>{
    const all=await owner.query('SELECT buyer FROM unloq.orders')
    const winner=all.rows[0].buyer
    const loser=Object.keys(users).find(k=>k.startsWith('b')&&k!==winner)!
    assert.equal((await m.ordersFor(users[winner])).length,1)
    assert.equal((await m.ordersFor(users[loser])).length,0)
    assert.equal((await m.ordersFor(users.finance)).length,1)
    assert.equal((await m.ordersFor(users.merchant)).length,1)
  })

  await t.test('repeated events apply once',async()=>{
    let calls=0
    const fn=async()=>{calls++;return {ok:true}}
    const [a,b,c]=await Promise.all([m.once('evt_1','provider',fn),m.once('evt_1','provider',fn),m.once('evt_1','provider',fn)])
    assert.equal([a,b,c].filter(x=>x.applied).length,1);assert.equal(calls,1)
    assert.deepEqual((await m.once('evt_1','provider',fn)).result,{ok:true})
  })

  await t.test('database restart during close leaves the group fully open or fully closed',async()=>{
    await m.createDeal(users.merchant,users.admin,'crash',{levels:[[1,2099]],stock:5,n:0},future,'crash test')
    await m.reserve(users.b0,'crash',2099,'VA')
    const c=new pg.Client({connectionString:db.owner});await c.connect()
    c.on('error',()=>{})
    await c.query('BEGIN')
    await c.query("UPDATE unloq.deals SET state='closed',locked=2099 WHERE id='crash'")
    db.restart('immediate') // crash before COMMIT
    await c.end().catch(()=>{})
    const fresh=new pg.Client({connectionString:db.owner});await fresh.connect()
    try{
      assert.equal((await fresh.query("SELECT state FROM unloq.deals WHERE id='crash'")).rows[0].state,'open')
      assert.equal(await m.close('crash'),2099)
      assert.equal(await m.close('crash'),2099,'close is idempotent')
      assert.equal((await fresh.query("SELECT state FROM unloq.reservations WHERE deal='crash'")).rows[0].state,'eligible')
    }finally{await fresh.end()}
  })

  await t.test('backup restores into an isolated database with identical ledger totals',async()=>{
    const file=join(db.dir,'backup.dump')
    const o=new pg.Client({connectionString:db.owner});await o.connect()
    try{
      db.dump('unloq_test',file)
      await o.query('CREATE DATABASE unloq_restore')
      db.restore('unloq_restore',file)
      const r=new pg.Client({connectionString:db.ownerFor('unloq_restore')});await r.connect()
      try{
        const q='SELECT count(*)::int n,sum(customer)::int c,sum(platform)::int p FROM unloq.postings'
        assert.deepEqual((await r.query(q)).rows,(await o.query(q)).rows)
        await assert.rejects(r.query('DELETE FROM unloq.postings'),/append only/)
      }finally{await r.end()}
    }finally{await o.end()}
  })
})
