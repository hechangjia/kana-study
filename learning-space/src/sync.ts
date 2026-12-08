import type {Context} from './model';
import {validState} from './validate';
import {direction} from './sync-policy';
const key='learning-space.private-sync.v1';
type Connection={endpoint:string;token:string};
let ctx:Context,connection:Connection|null=null,notice='',busy=false,conflict:{rev:number;local:string;remote:string}|null=null;
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const rememberKey=(c:Connection)=>key+'.base.'+c.endpoint;
function endpoint(raw:string){const u=new URL(raw);if(u.username||u.password||u.search||u.hash||!(['https:'].includes(u.protocol)||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))throw Error('请输入自己的 HTTPS Worker 地址');return new URL('/v1/workspace',u.origin).href}
export function updateSync(c:Context){ctx=c}
function status(s:string){notice=s;const el=document.querySelector('[data-sync-status]');if(el)el.textContent=s;const b=document.querySelector<HTMLButtonElement>('[data-sync-resolve]');if(b)b.hidden=!conflict;const other=document.querySelector<HTMLButtonElement>('[data-sync-keep]');if(other)other.hidden=!conflict}
async function run(resolve:'cloud'|'local'|null=null){
 const c=connection;if(!c||busy||!ctx)return;
 busy=true;try{
 if(!navigator.onLine)throw Error('离线：未发送，联网后重试');
 if(ctx.state.active)throw Error('等待本机计时结束后再同步');
 const expected=JSON.stringify(ctx.state),local=await hash(expected);
 const request=async(method:string,rev?:number,body?:string)=>{const r=await fetch(c.endpoint,{method,body,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+c.token,...(rev===undefined?{}:{'If-Match':String(rev),'Content-Type':'application/json'})}});if(!r.ok)throw Error(r.status===409?'云端刚刚更新，正在等待重新比较':'同步服务返回 '+r.status);return r.json()};
 const row=await request('GET');if(!Number.isSafeInteger(row.rev)||row.rev<0||(row.rev===0?row.body!==null:typeof row.body!=='string'))throw Error('云端响应格式不正确');
 const remote=row.body===null?null:JSON.parse(row.body);if(remote!==null&&(!validState(remote)||remote.active!==null))throw Error('云端数据校验失败');
 const rh=remote===null?null:await hash(JSON.stringify(remote));const op=direction(localStorage.getItem(rememberKey(c)),local,rh);
 if(connection!==c)return;
 if(op==='conflict'&&!(resolve&&conflict&&conflict.rev===row.rev&&conflict.local===local&&conflict.remote===rh&&rh)){
 conflict=rh?{rev:row.rev,local,remote:rh}:null;status(rh?'两端内容不同：已停写。可导出本机 JSON，再选择要保留的版本。':'已配对的云端数据缺失，已停止同步。');return}
 if(op==='pull'||(op==='conflict'&&resolve==='cloud')){
 await ctx.mutate(s=>{if(connection!==c||JSON.stringify(s)!==expected)throw Error('本机刚刚改变，取消替换');Object.assign(s,remote)},'restore');
 }else if(op==='push'||(op==='conflict'&&resolve==='local')){if(resolve==='local'&&remote){const u=URL.createObjectURL(new Blob([row.body],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=`learning-space-cloud-before-replace-${row.rev}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}if(new TextEncoder().encode(expected).length>1500000)throw Error('本机数据超过同步容量（1.5 MB），请使用 JSON 备份');if(JSON.stringify(ctx.state)!==expected)throw Error('本机刚刚改变，稍后重新同步');await request('PUT',row.rev,expected)}
 if(connection!==c)return;localStorage.setItem(rememberKey(c),(op==='pull'||(op==='conflict'&&resolve==='cloud')?rh:local)!);conflict=null;status('上次同步：'+new Date().toLocaleTimeString());
 }catch(e){status(String(e))}finally{busy=false}
}
export function renderSync(root:HTMLElement){
 const area=document.createElement('details');area.dataset.noI18n='';area.innerHTML=`<summary>跨设备同步（可选）</summary><p>使用你自己的私有 Worker。连接后会向该地址发送已保存的任务、日志及历史；正在计时时暂缓。每 30 秒检查一次。本标签页关闭后需重新连接，不保存口令。</p><form><label>服务地址 <input name="endpoint" type="url" required placeholder="https://…workers.dev"></label> <label>私人口令 <input name="token" type="password" required minlength="32" autocomplete="off"></label> <button>连接并启用同步</button></form><button type="button" data-sync-now>立即同步</button> <button type="button" data-sync-stop>断开</button> <button type="button" data-sync-resolve hidden>采用云端，保留本机恢复点</button> <button type="button" data-sync-keep hidden>采用本机，下载云端旧版</button><p role="status" data-sync-status></p>`;
 root.append(area);const form=area.querySelector('form')!,now=area.querySelector<HTMLButtonElement>('[data-sync-now]')!,stop=area.querySelector<HTMLButtonElement>('[data-sync-stop]')!;
 const paint=()=>{form.hidden=!!connection;now.hidden=stop.hidden=!connection;status(notice||'未启用，不发送数据。')};paint();form.onsubmit=e=>{e.preventDefault();try{const data=new FormData(form);const url=endpoint(String(data.get('endpoint')));if(!confirm('允许将本机学习数据同步到 '+new URL(url).origin+'？'))return;connection={endpoint:url,token:String(data.get('token'))};form.reset();conflict=null;paint();void run()}catch(err){status(String(err))}};now.onclick=()=>void run();stop.onclick=()=>{connection=null;conflict=null;notice='已断开。';paint()};area.querySelector<HTMLButtonElement>('[data-sync-resolve]')!.onclick=()=>{if(confirm('用云端版本替换本机学习数据？当前本机版本将保留为恢复点。'))void run('cloud')};area.querySelector<HTMLButtonElement>('[data-sync-keep]')!.onclick=()=>{if(confirm('下载云端旧版并用本机版本替换云端？'))void run('local')};
}
window.setInterval(()=>{if(!document.hidden&&connection)void run()},30000);window.addEventListener('online',()=>void run());
