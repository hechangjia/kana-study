import './media-packs.mjs';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const files=(await readdir('dist',{recursive:true,withFileTypes:true})).filter(f=>f.isFile()&&f.name!=='sw.js').map(f=>(f.parentPath+'/'+f.name).replaceAll('\\','/').split('dist/').at(-1)).sort();
const h=createHash('sha256');for(const f of files)h.update(await readFile('dist/'+f));const tag=h.digest('hex').slice(0,16);
await writeFile('dist/sw.js',`const prefix='learning-space:'+self.registration.scope+':', name=prefix+'${tag}', paths=${JSON.stringify(files.map(f=>'./'+f))};
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(paths))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.open(name).then(async c=>{const hit=await c.match(e.request.mode==='navigate'?new URL(new URL(e.request.url).pathname===new URL('kana.html',self.registration.scope).pathname?'kana.html':'index.html',self.registration.scope):e.request);return hit||fetch(e.request)}))});`+'\n'+await readFile(new URL('./media-sw.js',import.meta.url),'utf8'));
