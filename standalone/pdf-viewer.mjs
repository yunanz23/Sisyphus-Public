import { createReadStream, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const viewerRoot=new URL('./pdf/',import.meta.url);
const pdfjsRoot=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',
  mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8',wasm:'application/wasm'};
const policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; "+
  "connect-src 'self'; font-src 'self' blob: data:; img-src 'self' blob: data:; base-uri 'none'; frame-ancestors 'none'";

export async function servePdfViewer(req,res,url) {
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
  const asset=url.pathname.slice('/pdf/'.length);
  let resource;
  if(url.pathname==='/pdf')resource=new URL('viewer.html',viewerRoot);
  else if(['viewer.mjs','viewer.css'].includes(asset))resource=new URL(asset,viewerRoot);
  else if(/^vendor\/pdf(?:\.worker)?\.min\.mjs$/.test(asset))
    resource=new URL('legacy/build/'+asset.slice('vendor/'.length),pdfjsRoot);
  else if(/^vendor\/(?:cmaps|standard_fonts|iccs|wasm)\/[\w.-]+\.(?:bcmap|pfb|ttf|icc|wasm|js)$/.test(asset))
    resource=new URL(asset.slice('vendor/'.length),pdfjsRoot);
  const file=resource&&fileURLToPath(resource);
  const info=file&&statSync(file,{throwIfNoEntry:false});
  if(!info?.isFile()){res.writeHead(404,{'Cache-Control':'no-store'}).end();return;}
  res.writeHead(200,{
    'Content-Type':types[file.split('.').at(-1)]||'application/octet-stream',
    'Content-Length':info.size,'Content-Security-Policy':policy,
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  });
  if(req.method==='HEAD'){res.end();return;}
  await pipeline(createReadStream(file),res);
}
