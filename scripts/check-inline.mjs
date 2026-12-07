import vm from 'node:vm';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
for(const path of ['/','/capture','/sw.js']){
  const reply=await app.fetch(new Request('http://127.0.0.1'+path),{STUDY_EMAIL_LOGIN:true});
  assert.equal(reply.status,200);
  const text=await reply.text();
  if(path==='/sw.js')new vm.Script(text,{filename:path});
  else for(const match of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    if(!match[1].includes('application/json'))new vm.Script(match[2],{filename:path});
  }
}
