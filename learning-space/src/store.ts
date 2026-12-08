import {initial,dayKey,seedDay,type State} from './model';
const dbName='learning-space.v1', signal='learning-space.change';
let opening:Promise<IDBDatabase>|undefined;
function open(){if(!opening)opening=new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=undefined};resolve(db)};r.onerror=()=>{opening=undefined;reject(r.error)};r.onblocked=()=>reject(Error('请关闭其他学习空间标签页后刷新'))});return opening}
export class Store {
 private channel:BroadcastChannel|null=typeof BroadcastChannel==='function'?new BroadcastChannel(signal):null;
 private rev=-1;
 constructor(privateUpdate:(s:State)=>void,privateError:(e:unknown)=>void){this.apply=privateUpdate;const refresh=()=>{void this.refresh().catch(privateError)};if(this.channel)this.channel.onmessage=refresh;window.addEventListener('storage',e=>{if(e.key===signal)refresh()});window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})}
 private apply:(s:State)=>void;
 private accept(record:{rev:number;value:State}|undefined){if(record&&record.rev>this.rev){this.rev=record.rev;this.apply(record.value)}}
 async refresh(){const db=await open();await new Promise<void>((res,rej)=>{const req=db.transaction('data').objectStore('data').get('state');req.onsuccess=()=>{this.accept(req.result);res()};req.onerror=()=>rej(req.error)})}
 async change(fn:(s:State)=>void){const db=await open();await new Promise<void>((res,rej)=>{const tx=db.transaction('data','readwrite'),os=tx.objectStore('data'),r=os.get('state');let record:{rev:number;value:State};let failure:unknown;r.onsuccess=()=>{try{const old=r.result;const s:State=old?.value??initial();fn(s);seedDay(s,dayKey(Date.now()));record={rev:(old?.rev??0)+1,value:s};os.put(record,'state')}catch(e){failure=e;tx.abort()}};tx.onabort=()=>rej(failure??tx.error??Error('保存失败'));tx.oncomplete=()=>{this.accept(record);try{if(this.channel)this.channel.postMessage(record.rev);else localStorage.setItem(signal,crypto.randomUUID())}catch{/* visibilitychange also refreshes */}res()}})}
}
