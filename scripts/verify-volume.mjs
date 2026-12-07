import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const db=new DatabaseSync('file:/data/study.sqlite?immutable=1',{readOnly:true});
assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
const rows=db.prepare("SELECT id,value,revision FROM study_records WHERE kind='inbox'").all();
assert(rows.some(row=>JSON.parse(row.value).title.startsWith('desktop-offline-qa-')));
console.log(createHash('sha256').update(JSON.stringify(rows.sort((a,b)=>a.id.localeCompare(b.id)))).digest('hex'));
db.close();
