import {createHash, randomUUID} from 'node:crypto';
import {createReadStream, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {storage} from './storage.mjs';

const [root, manifest, sources]=process.argv.slice(2);
if(!root||!manifest||!sources)throw Error('Usage: node standalone/import-shelf.mjs DATA_DIR MANIFEST_GZ FILE_DIR');
const batch=JSON.parse(gunzipSync(readFileSync(manifest)));
const {sql,transaction}=storage(resolve(root));
const folder=join(root,'library');
mkdirSync(folder,{recursive:true,mode:0o700});
const lookup=sql.prepare('SELECT * FROM study_library WHERE id=?');
const lookupRecord=sql.prepare('SELECT value FROM study_records WHERE kind=? AND id=?');
const addRecord=sql.prepare('INSERT INTO study_records(kind,id,value,revision) VALUES (?,?,?,?)');
const addFile=sql.prepare('INSERT INTO study_library(id,name,extension,category,subject,year,size,ready) VALUES (?,?,?,?,?,?,?,1)');
const kinds=new Set(['books','weeklyArchives','weeklyQuestions']);
const validHash=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const sameBook=(a,b)=>a.title.normalize('NFKC').replaceAll(/\s+/g,'')===b.title.normalize('NFKC').replaceAll(/\s+/g,'')
  &&a.subject===b.subject&&(a.edition||'')===(b.edition||'');
const recordKey=(kind,id)=>kind+':'+id;
const requestedFiles=new Set();
for(const {kind,id,value} of batch.records){
  if(!kinds.has(kind)||!/^[a-z0-9-]{1,64}$/.test(id)||typeof value?.title!=='string')throw Error('Invalid shelf record');
  for(const file of value.files||[]){
    if(!validHash(file.id))throw Error('Invalid shelf attachment');
    requestedFiles.add(file.id);
  }
}
const assets=new Map(batch.assets.map(file=>[file.id,file]));
for(const [id,file] of assets){
  if(!requestedFiles.has(id)||file.extension!=='png'||!Number.isSafeInteger(file.size)||file.size<=0)throw Error('Invalid shelf asset');
}
const incoming=[];
const fileSize=file=>lstatSync(file,{throwIfNoEntry:false});
async function verify(file,id,size){
  const stat=fileSize(file);
  if(!stat?.isFile()||stat.size!==size)throw Error('Attachment missing or wrong size: '+id);
  const digest=createHash('sha256');
  for await(const chunk of createReadStream(file))digest.update(chunk);
  if(digest.digest('hex')!==id)throw Error('Attachment checksum differs: '+id);
}
for(const id of requestedFiles){
  const active=lookup.get(id);
  const final=join(folder,id);
  if(active?.ready){
    await verify(final,id,active.size);
    continue;
  }
  const asset=assets.get(id);
  if(!asset)throw Error('Source document unavailable: '+id);
  if(active&&active.size!==asset.size)throw Error('Catalog conflict: '+id);
  const from=join(sources,id);
  if(fileSize(final))await verify(final,id,asset.size);
  else await verify(from,id,asset.size);
  incoming.push({id,asset,active,final,from});
}

const summary={files:[],records:{books:0,weeklyArchives:0,weeklyQuestions:0},reusedFiles:requestedFiles.size-incoming.length,conflicts:[]};
transaction(()=>{
  const bookRows=sql.prepare("SELECT value FROM study_records WHERE kind='books'").all().map(row=>JSON.parse(row.value));
  for(const {kind,id,value} of batch.records){
    const current=lookupRecord.get(kind,id);
    if(current){
      if(current.value!==JSON.stringify(value))summary.conflicts.push(recordKey(kind,id));
      continue;
    }
    if(kind==='books'&&bookRows.some(book=>sameBook(book,value))){
      summary.conflicts.push(recordKey(kind,id));
      continue;
    }
    addRecord.run(kind,id,JSON.stringify(value),randomUUID());
    if(kind==='books')bookRows.push(value);
    summary.records[kind]++;
  }
  for(const {id,asset,active,final,from} of incoming){
    if(lookup.get(id)?.ready)continue;
    if(!fileSize(final)){
      const temporary=join(folder,'.import-'+randomUUID());
      try{
        const data=readFileSync(from);
        if(data.length!==asset.size||createHash('sha256').update(data).digest('hex')!==id)throw Error('Staged attachment changed: '+id);
        writeFileSync(temporary,data,{mode:0o600,flag:'wx'});
        renameSync(temporary,final);
      }finally{
        if(fileSize(temporary))unlinkSync(temporary);
      }
    }
    if(active)sql.prepare('UPDATE study_library SET ready=1 WHERE id=?').run(id);
    else addFile.run(id,asset.name,'png','周疑惑总结','',null,asset.size);
    summary.files.push(asset.name);
  }
});
console.log(JSON.stringify(summary));
