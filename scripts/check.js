import {spawnSync} from 'node:child_process'
import {readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
const version=process.versions.node.split('.').map(Number)
assert(version[0]>24||version[0]===24&&version[1]>=14,'Install Node 24.14+')
for(const dir of ['.','public','tests','scripts','src']){
 for(const f of readdirSync(dir).filter(x=>/\.c?js$/.test(x))){
  const run=spawnSync(process.execPath,['--check',join(dir,f)],{stdio:'inherit'})
  assert.equal(run.status,0)
 }
}
for(const p of ['src/schema.sql','public/index.html','public/style.css','public/fonts/DMSans_700Bold.ttf','public/fonts/NotoSansArabic-Regular.ttf','CLAUDE.md','START_HERE_AR.md','docs/ORIGINAL_BRIEF.md','docs/BUILD_PLAN.md'])assert(existsSync(p),p)
console.log('Package and syntax checks passed')
