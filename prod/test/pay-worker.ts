// Separate OS process that tries to buy, used by the final-unit race test.
import pg from 'pg'
import {market} from '../src/store.ts'
const [url,buyer,deal,total,terms]=process.argv.slice(2)
const pool=new pg.Pool({connectionString:url,max:1})
try{
  const id=await market(pool).pay({id:buyer,role:'buyer',verified:true},deal,Number(total),terms)
  console.log('OK',id)
}catch(e){console.log('ERR',(e as Error).message)}
finally{await pool.end()}
