import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import app from '../dist/server/index.js';
const output=resolve(process.argv[2]||'android/src/assets/next');
await mkdir(output,{recursive:true});
for(const [path,name] of [['/','home.html'],['/capture','capture.html']]){
  const res=await app.fetch(new Request('http://127.0.0.1:18089'+path),{STUDY_EMAIL_LOGIN:true});
  if(!res.ok)throw Error('Failed to generate '+name);
  await writeFile(resolve(output,name),await res.text());
}
