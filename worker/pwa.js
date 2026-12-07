const manifest = {
  id:'/',name:'Sisyphus',short_name:'Sisyphus',lang:'zh-CN',
  start_url:'/',scope:'/',display:'standalone',
  background_color:'#edf0f3',theme_color:'#234e6b',
  icons:[192,512].map(size=>({src:'/stone-icon-'+size+'.png',sizes:size+'x'+size,type:'image/png',purpose:'any'}))
};
const pwaIcons = /* ICONS */ null;
const capturePage = /* CAPTURE_PAGE */ null;
const serviceWorker = `
const shell='sisyphus-shell-v10';
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(shell);
  const page=await fetch('/capture',{cache:'reload',credentials:'same-origin'});
  if(!page.ok)throw Error('Offline shell unavailable');
  await cache.put('/capture',page);
  const root=await fetch('/',{cache:'reload',credentials:'omit'});
  if(root.ok&&((await root.clone().text()).includes('data-email-login="on"')))await cache.put('/',root);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{await caches.delete('sisyphus-capture-v1');await caches.delete('sisyphus-capture-v2');await caches.delete('sisyphus-shell-v3');await caches.delete('sisyphus-shell-v4');await caches.delete('sisyphus-shell-v5');await caches.delete('sisyphus-shell-v6');await caches.delete('sisyphus-shell-v7');await caches.delete('sisyphus-shell-v8');await caches.delete('sisyphus-shell-v9');await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.mode!=='navigate'||url.origin!==self.location.origin||!['/','/capture'].includes(url.pathname))return;
  event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(shell);return await cache.match(url.pathname)||await cache.match('/capture')||Response.error();}));
});
`;
function pwaResponse(path,env) {
  if(path==='/capture')return new Response(capturePage.replace('data-capture-email="off"','data-capture-email="'+(env.STUDY_EMAIL_LOGIN?'on':'off')+'"'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'"}});
  if(path==='/manifest.webmanifest')return new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/manifest+json','Cache-Control':'no-cache'}});
  if(path==='/sw.js')return new Response(serviceWorker,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','Service-Worker-Allowed':'/'}});
  const match=/^\/(?:stone|pill)-icon-(192|512)\.png$/.exec(path);
  if(match)return new Response(Uint8Array.from(atob(pwaIcons[match[1]]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}});
  return null;
}
