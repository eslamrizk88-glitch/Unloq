// node:sqlite DatabaseSync surface used by src/store.js, backed by sql.js (SQLite compiled to JS).
const norm=v=>v.map(x=>x===undefined?null:typeof x==='boolean'?+x:x)
export class DatabaseSync{
  constructor(){this.db=new globalThis.__unloqSQL.Database(globalThis.__unloqBytes||undefined)}
  exec(q){this.db.exec(q)}
  prepare(q){
    const db=this.db
    const rows=(v,limit)=>{const st=db.prepare(q);try{st.bind(norm(v));const out=[];while((limit===undefined||out.length<limit)&&st.step())out.push(st.getAsObject());return out}finally{st.free()}}
    return {
      all:(...v)=>rows(v),
      get:(...v)=>rows(v,1)[0],
      run:(...v)=>{db.run(q,norm(v));return {changes:db.getRowsModified()}}
    }
  }
  close(){}
}
