import { createReadStream, statSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const types={pdf:'application/pdf',mp4:'video/mp4',webm:'video/webm',mkv:'video/x-matroska',mp3:'audio/mpeg',m4a:'audio/mp4',png:'image/png',
  doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const paperCategory='试卷与真题';
const errorCategory='错题资料';
const libraryScopes={
  papers:{clause:' WHERE category = ?',values:[paperCategory]},
  errors:{clause:' WHERE category = ?',values:[errorCategory]},
  materials:{clause:' WHERE category NOT IN (?, ?)',values:[paperCategory,errorCategory]}
};
const paperTypes={
  analysis:['解析','试题分析','月考分析','考试分析'],
  answers:['答案','参考解答','评分细则','评分标准'],
  practice:['模拟','联考','月考','诊断','周测','练习','组卷','期中','期末','学习包'],
  extra:['补充','真题分析','听力音频'],
  paper:['试题','原卷','真题','试卷','卷','自主命题']
};
const paperTypeSql='CASE '+Object.entries(paperTypes).map(([type,markers])=>
  'WHEN '+markers.map(text=>"instr(name,'"+text+"')>0").join(' OR ')+" THEN '"+type+"'").join(' ')+" ELSE 'other' END";

function libraryList(sql,url,scope){
  const {clause:scopeClause,values:scopeValues}=libraryScopes[scope]||{clause:'',values:[]};
  const catalog=scope==='papers'?'(SELECT *, '+paperTypeSql+' AS paperType FROM study_library)':'study_library';
  const groupKey=scope==='papers'?'paperType':'category';
  const filters=[],values=[];
  for(const field of ['category','subject','year',...(scope==='papers'?['paperType']:[])]){
    const value=url.searchParams.get(field);
    if(value){filters.push(field+'=?');values.push(scope==='errors'&&field==='subject'&&value==='unclassified'?'':value);}
  }
  const query=url.searchParams.get('q')?.trim().slice(0,100);
  if(query){for(const token of query.split(/[+＋\s]+/).filter(Boolean)){filters.push('instr(lower(name), lower(?)) > 0');values.push(token);}}
  const clause=scopeClause+(filters.length?(scopeClause?' AND ':' WHERE ')+filters.join(' AND '):'');
  const parameters=[...scopeValues,...values];
  const total=sql.prepare('SELECT COUNT(*) AS count FROM '+catalog+clause).get(...parameters).count;
  const pageSize=30;
  const parsedPage=Number(url.searchParams.get('page'));
  const page=Math.min(Number.isSafeInteger(parsedPage)?Math.max(1,parsedPage):1,Math.max(1,Math.ceil(total/pageSize)));
  const orderBy={materials:'category',errors:'subject = \'\', subject'};
  const order=(orderBy[scope]?orderBy[scope]+', ':'')+'year DESC, name, id';
  const rows=sql.prepare('SELECT * FROM '+catalog+clause+' ORDER BY '+order+' LIMIT ? OFFSET ?')
    .all(...parameters,pageSize,(page-1)*pageSize);
  if(scope==='papers'){
    const linked=sql.prepare("SELECT audio.id FROM paper_listening JOIN study_library audio ON audio.id=audio_id WHERE paper_id=? AND audio.year=? AND audio.subject='英语' AND audio.ready=1");
    for(const row of rows)if(row.subject==='英语'&&!['mp3','m4a'].includes(row.extension))row.listeningId=linked.get(row.id,row.year)?.id??null;
  }
  const choices={};
  for(const field of ['category','subject','year']){
    choices[field]=sql.prepare('SELECT DISTINCT '+field+' AS value FROM study_library'+scopeClause+' ORDER BY '+field+(field==='year'?' DESC':''))
      .all(...scopeValues).map(row=>scope==='errors'&&field==='subject'&&row.value===''?'unclassified':row.value).filter(Boolean);
  }
  const counts=sql.prepare('SELECT COUNT(*) AS total,COALESCE(SUM(ready),0) AS ready FROM study_library'+scopeClause).get(...scopeValues);
  const groups=sql.prepare('SELECT '+groupKey+' AS key,COUNT(*) AS total FROM '+catalog+scopeClause+' GROUP BY '+groupKey)
    .all(...scopeValues);
  return {page,pageSize,total,rows,choices,counts,groups};
}

function fileRange(header,size){
  if(!header)return [0,size-1];
  const match=/^bytes=(\d*)-(\d*)$/.exec(header);
  if(!match||(!match[1]&&!match[2]))return null;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<=end&&start<size?[start,end]:null;
}

export async function serveLibrary(req,res,url,sql,root){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,privateHeaders).end();return;}
  if(url.pathname==='/api/library'){
    const scope=url.searchParams.get('scope');
    if(scope!==null&&!Object.hasOwn(libraryScopes,scope)){res.writeHead(400,privateHeaders).end();return;}
    res.writeHead(200,{...privateHeaders,'Content-Type':'application/json; charset=utf-8'});
    res.end(req.method==='HEAD'?undefined:JSON.stringify(libraryList(sql,url,scope)));
    return;
  }
  const id=url.searchParams.get('id')||'';
  if(!/^[a-f0-9]{64}$/.test(id)){res.writeHead(404,privateHeaders).end();return;}
  const item=sql.prepare('SELECT * FROM study_library WHERE id=? AND ready=1').get(id);
  if(!item||!Object.hasOwn(types,item.extension)){res.writeHead(404,privateHeaders).end();return;}
  const path=join(root,'library',id);
  if(statSync(path,{throwIfNoEntry:false})?.size!==item.size){res.writeHead(404,privateHeaders).end();return;}
  const range=fileRange(req.headers.range,item.size);
  if(!range){res.writeHead(416,{...privateHeaders,'Content-Range':'bytes */'+item.size}).end();return;}
  const [start,end]=range;
  const attachment=url.searchParams.has('download')||/^(doc|ppt)/.test(item.extension);
  const headers={...privateHeaders,'Content-Type':types[item.extension],'Accept-Ranges':'bytes','Content-Length':end-start+1,
    'Content-Disposition':(attachment?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(item.name).replaceAll("'","%27")};
  if(req.headers.range)headers['Content-Range']='bytes '+start+'-'+end+'/'+item.size;
  res.writeHead(req.headers.range?206:200,headers);
  if(req.method==='HEAD'){res.end();return;}
  await pipeline(createReadStream(path,{start,end}),res);
}
