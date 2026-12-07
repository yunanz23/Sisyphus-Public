import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync, createReadStream } from 'node:fs';
import { unlink, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';

export function storage(root) {
  mkdirSync(join(root,'papers'),{recursive:true,mode:0o700});
  const sql=new DatabaseSync(join(root,'study.sqlite'));
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS applied_migrations(name TEXT PRIMARY KEY)');
  const transaction=fn=>{
    sql.exec('BEGIN IMMEDIATE');
    try {const result=fn();sql.exec('COMMIT');return result;}
    catch(error){sql.exec('ROLLBACK');throw error;}
  };
  for(const name of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort()) {
    transaction(()=>{
      if(sql.prepare('SELECT 1 FROM applied_migrations WHERE name=?').get(name))return;
      sql.exec(readFileSync(join('drizzle',name),'utf8'));
      sql.prepare('INSERT INTO applied_migrations VALUES (?)').run(name);
    });
  }
  const wrap=(stmt,args=[])=>({
    bind:(...values)=>wrap(stmt,values),
    first:()=>stmt.get(...args)??null,
    all:()=>({results:stmt.all(...args)}),
    run:()=>({meta:{changes:Number(stmt.run(...args).changes)}})
  });
  const path=key=>{
    if(!/^papers\/[\w-]{1,64}$/.test(key))throw new Error('Invalid internal object key');
    return join(root,key);
  };
  const DB={prepare:query=>wrap(sql.prepare(query)),batch:items=>transaction(()=>items.map(x=>x.run()))};
  const BUCKET={
    async get(key) {
      const file=path(key);
      try {await stat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}
      return {body:Readable.toWeb(createReadStream(file))};
    },
    put:(key,value)=>writeFile(path(key),value,{flag:'wx',mode:0o600}),
    delete:key=>unlink(path(key))
  };
  return {sql,DB,BUCKET,transaction};
}
