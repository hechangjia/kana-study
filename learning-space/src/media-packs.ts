import {sha256} from './util-hash';
type Pack={version:string;bytes:number;files:{path:string;bytes:number;hash:string}[]};
const prefix='ls-media:'+new URL('./',document.baseURI).href+':';
let busy=false;
export function renderPacks(root:HTMLElement){
 const d=document.createElement('details');d.dataset.noI18n='';d.innerHTML='<summary>离线练习素材</summary><p>按需下载发音和笔顺，供学习空间内的假名练习使用。不会预下载外部教材。</p>';const holder=document.createElement('div');d.append(holder);root.append(d);
 d.ontoggle=async()=>{if(!d.open)return;try{if(!navigator.serviceWorker?.controller)throw Error('请先在线加载正式版，完成缓存后刷新。');const res=await fetch('./offline-packs.json');if(!res.ok)throw Error('无法读取素材清单');const packs=await res.json() as Record<string,Pack>;holder.replaceChildren();for(const [key,p] of Object.entries(packs)){const row=document.createElement('p'),b=document.createElement('button'),out=document.createElement('span');const name=prefix+key+':'+p.version,marker=new URL('./__pack_ready__',document.baseURI).href;
 let ready=await caches.has(name)&&!!await(await caches.open(name)).match(marker);
 const draw=()=>{b.textContent=(ready?'移除':'下载')+(key==='audio'?'发音':'笔顺')+`（${(p.bytes/1048576).toFixed(1)} MiB）`};draw();row.append(b,out);holder.append(row);
 b.onclick=async()=>{if(busy){out.textContent='请等待当前下载完成';return}busy=true;b.disabled=true;try{if(ready){await caches.delete(name);ready=false;out.textContent='已移除'}else{const cache=await caches.open(name);let count=0;
 for(const f of p.files){const url=new URL(f.path,document.baseURI).href;if(!await cache.match(url)){const r=await fetch(url,{cache:'no-cache',headers:{'X-LS-Pack-Download':'1'}});if(!r.ok)throw Error('素材下载失败');const body=await r.arrayBuffer();if(body.byteLength!==f.bytes||await sha256(body)!==f.hash)throw Error('素材校验失败');await cache.put(url,new Response(body,{headers:{'Content-Type':r.headers.get('Content-Type')||'application/octet-stream'}}))}out.textContent=` ${++count}/${p.files.length}`}
 await cache.put(marker,new Response('ready'));ready=true;out.textContent=' 离线可用';for(const k of await caches.keys())if(k.startsWith(prefix+key+':')&&k!==name)await caches.delete(k)}draw()}catch(e){out.textContent=String(e)+'；可重新下载以续传。'}finally{busy=false;b.disabled=false}};
 }}catch(e){holder.textContent=String(e)}};
}
