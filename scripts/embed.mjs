import { icon } from './app-icon.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const client = ['chemistry-bank.js','review-bank.js','chemistry-domain.js','error-review.js','app.js','session-client.js','capture-queue.js','ai-client.js','study-client.js','personal-client.js','weekly-client.js','shelf-client.js','next-stage-client.js','chemistry-client.js','library-client.js','editorial-client.js','mountain-client.js','errata-client.js','queue-client.js']
  .map(file => readFileSync('worker/' + file, 'utf8')).join('\n');
const html = readFileSync('worker/page.html', 'utf8')
  .replace('/* CHEMISTRY_STYLE */', () => readFileSync('worker/chemistry.css','utf8'))
  .replace('</style></head>', () => readFileSync('worker/editorial.css','utf8')
    .replace('WEEKLY_FOLDER_COVER',readFileSync('worker/weekly-folder-cover.webp').toString('base64'))+'</style></head>')
  .replace('/* APP */', () => '(() => {\n' + client + '\n})();');
const server = ['chemistry-bank.js','review-bank.js','chemistry-domain.js','error-review.js','study-domain.js','common.js','queue.js','extension.js','ai-server.js','pwa.js','personal-domain.js','capture-server.js','index.js']
  .map(file => readFileSync('worker/' + file, 'utf8')).join('\n');
const capture=readFileSync('worker/capture.html','utf8').replace('/* CAPTURE_JS */',()=>['capture-queue.js','capture-client.js'].map(file=>readFileSync('worker/'+file,'utf8')).join('\n'));
writeFileSync('dist/server/index.js', server.replace('/* PAGE */ null', () => JSON.stringify(html)).replace('/* CAPTURE_PAGE */ null', () => JSON.stringify(capture)).replace('/* ICONS */ null', () => JSON.stringify({192:icon(192),512:icon(512)})));
