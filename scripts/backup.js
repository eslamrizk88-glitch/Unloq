import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync,mkdirSync,chmodSync} from 'node:fs'
import assert from 'node:assert/strict'
const file='data/market.sqlite'
assert(existsSync(file),'Start the local app once before backing up.')
mkdirSync('backups',{recursive:true,mode:0o700})
const dest='backups/market-'+Date.now()+'.sqlite'
const db=new DatabaseSync(file,{readOnly:true})
try{await backup(db,dest)}finally{db.close()}
chmodSync(dest,0o600)
const copy=new DatabaseSync(dest)
try{
 copy.exec('DELETE FROM sessions')
 assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
 assert.deepEqual(copy.prepare('PRAGMA foreign_key_check').all(),[])
 console.log('Verified backup:',dest)
}finally{copy.close()}
