// Ordered, recorded migrations with explicit rollback files. Usage: node src/migrate.ts up|down
import pg from 'pg'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('../migrations/',import.meta.url))
export const migrations=()=>readdirSync(dir).filter(f=>f.endsWith('.up.sql')).sort().map(f=>f.replace('.up.sql',''))
export async function migrate(client:pg.Client|pg.PoolClient,direction:'up'|'down'='up'):Promise<string[]>{
  await client.query('CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY, applied timestamptz NOT NULL DEFAULT now())')
  const done=new Set((await client.query<{name:string}>('SELECT name FROM public.schema_migrations')).rows.map(r=>r.name))
  const list=direction==='up'?migrations().filter(m=>!done.has(m)):migrations().filter(m=>done.has(m)).reverse()
  for(const name of list){
    await client.query('BEGIN')
    try{
      await client.query(readFileSync(dir+name+'.'+direction+'.sql','utf8'))
      await client.query(direction==='up'?'INSERT INTO public.schema_migrations(name) VALUES($1)':'DELETE FROM public.schema_migrations WHERE name=$1',[name])
      await client.query('COMMIT')
    }catch(e){await client.query('ROLLBACK');throw e}
  }
  return list
}
if(import.meta.main){
  const url=process.env.DATABASE_URL
  if(!url)throw Error('Set DATABASE_URL to an isolated database. Production credentials stay outside source control.')
  const client=new pg.Client({connectionString:url});await client.connect()
  try{console.log(await migrate(client,process.argv[2]==='down'?'down':'up'))}finally{await client.end()}
}
