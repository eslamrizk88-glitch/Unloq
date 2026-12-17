// In-memory files for the preview: schema.sql is bundled, written files live in this map.
import schema from '../../src/schema.sql'
export const files=new Map()
export const readFileSync=(f)=>String(f).endsWith('schema.sql')?schema:files.get(String(f))
export const writeFileSync=(f,data,o={})=>{if(o.flag==='wx'&&files.has(f))throw Error('EEXIST');files.set(f,String(data))}
export const appendFileSync=(f,data)=>files.set(f,(files.get(f)||'')+data)
export const existsSync=f=>files.has(f)
export const mkdirSync=()=>{}
