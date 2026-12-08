import './base.css';
import {renderPacks} from './media-packs';
import {updateSync,renderSync} from './sync';
import {receivePractice} from './practice-link';
import {renderReturn} from './rhythm-ui';
import {dayKey,splitDays,elapsed,duration,type Context,type State} from './model';
import {Store} from './store';
import {renderAnalytics,renderHistory} from './analytics';
import {renderTasks,renderPlans} from './tasks';
import {renderTimer,tickTimer,startTask} from './timer';
import {renderSettings} from './settings';
import {renderJournal,disposeJournal} from './journal';
import {renderLibrary} from './library';
import {renderLayoutSettings,applyLayout} from './layout';
import {renderSnapshots} from './snapshots-ui';
import {localize} from './i18n';
const main=document.querySelector('main')!, msg=document.querySelector<HTMLElement>('#message')!;
const q=(s:string)=>document.querySelector<HTMLElement>(s)!;
let ctx:Context,view='',day='',streak=0,todayMs=0,alertTimeout=0;
const route=()=>{const hash=location.hash.slice(1);return ['today','plans','history','settings','journal','library'].includes(hash)?hash:!hash?(ctx?.state.layout.home??'today'):'today'};
function error(e:unknown){console.error(e);msg.hidden=false;msg.textContent='未能保存或读取数据：'+(e instanceof Error?e.message:String(e));clearTimeout(alertTimeout);alertTimeout=window.setTimeout(()=>msg.hidden=true,12000)}
const store=new Store(accept,error);const mutate:Context['mutate']=async(fn,reason)=>{try{await store.change(fn,reason)}catch(e){error(e);throw e}};
const themeMedia=matchMedia('(prefers-color-scheme: dark)');function theme(){if(ctx)document.documentElement.dataset.theme=ctx.state.prefs.theme==='system'?(themeMedia.matches?'dark':'light'):ctx.state.prefs.theme}themeMedia.addEventListener('change',theme);
function accept(state:State){day=dayKey(Date.now());ctx={state,day,mutate,startTask:(id,short)=>startTask(ctx,id,short)};updateSync(ctx);render()}
const names:Record<string,string>={plans:'学习计划',history:'学习记录',settings:'设置',library:'资源库',journal:'学习日志'};
function render(){if(!ctx)return;const next=route();if(view==='journal'&&next!==view&&q('#content'))void disposeJournal(q('#content')).catch(error);view=next;theme();document.documentElement.lang={zh:'zh-CN',en:'en',ja:'ja'}[ctx.state.prefs.lang];document.querySelectorAll('.top nav a').forEach(a=>{if(a.getAttribute('href')==='#'+view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 const same=main.dataset.view===view;main.dataset.view=view;
 if(!same){main.innerHTML=`<div class="pagehead"><div><p class="dateline" id="date"></p><h1 id="heading"></h1></div><label class="chooseplan">当前计划<select id="chosen" aria-label="当前计划"></select></label></div>`+(view==='today'?`<div class="metrics"><div><small>今日已学</small><strong id="learned"></strong><progress id="goal-progress" aria-label="每日学习目标"></progress></div><div><small>今日计划</small><strong id="planned"></strong></div><div><small>已完成任务</small><strong id="count"></strong></div><div><small>连续学习</small><strong id="streak"></strong></div></div><section id="return-card" hidden></section><div class="board"><section id="timer"></section><section id="tasks" class="panel"></section></div><div class="below" id="graphs"></div>`:'<section id="content" class="panel"></section>');q('#chosen').onchange=e=>{const id=(e.target as HTMLSelectElement).value;void mutate(s=>{if(s.plans.some(p=>p.id===id))s.prefs.planId=id})}}
 const {state:s}=ctx;const chosen=q('#chosen') as HTMLSelectElement;chosen.replaceChildren(...s.plans.map(p=>{const op=new Option(p.name,p.id);op.dataset.noI18n='';return op}));chosen.value=s.prefs.planId;chosen.parentElement!.hidden=view==='journal'||view==='settings';
 q('#date').textContent=new Intl.DateTimeFormat(document.documentElement.lang,{month:'long',day:'numeric',weekday:'long',year:'numeric'}).format(new Date());const h=new Date().getHours();q('#heading').textContent=view==='today'?(h<6?'夜深了':h<12?'早上好':h<18?'下午好':'晚上好'):names[view];
 if(view==='today'){const tasks=s.tasks.filter(t=>t.day===day&&t.planId===s.prefs.planId),activity=new Map<string,number>();for(const rec of s.sessions.filter(r=>r.planId===s.prefs.planId))for(const [k,v] of splitDays(rec.intervals))activity.set(k,(activity.get(k)??0)+v);todayMs=activity.get(day)??0;const cur=new Date();if(!activity.has(day))cur.setDate(cur.getDate()-1);streak=0;while(activity.has(dayKey(cur.getTime()))){streak++;cur.setDate(cur.getDate()-1)}updateTodayTotal();q('#planned').textContent=fmtDuration(tasks.reduce((n,t)=>n+t.minutes,0)*60000);q('#count').textContent=`${tasks.filter(t=>t.done).length} / ${tasks.length}`;q('#streak').textContent=`${streak} ${s.prefs.lang==='en'?'d':s.prefs.lang==='ja'?'日':'天'}`;renderReturn(q('#return-card'),ctx);renderTimer(q('#timer'),ctx);renderTasks(q('#tasks'),ctx);if(!s.layout.hidden.includes('charts'))renderAnalytics(q('#graphs'),ctx);else q('#graphs').replaceChildren();applyLayout(main,ctx)}else if(view==='plans')renderPlans(q('#content'),ctx);else if(view==='history')renderHistory(q('#content'),ctx);else if(view==='library')renderLibrary(q('#content'),ctx);else if(view==='journal')renderJournal(q('#content'),ctx);else{renderSettings(q('#content'),ctx);renderLayoutSettings(q('#content'),ctx);renderSnapshots(q('#content'),ctx);renderSync(q('#content'));renderPacks(q('#content'))}
 localize(document.body,ctx);void receivePractice(ctx)}
function updateTodayTotal(){const el=document.getElementById('learned');if(!el)return;let total=todayMs;const t=ctx.state.active;if(t&&t.planId===ctx.state.prefs.planId){total+=splitDays(t.intervals).get(day)??0;if(t.since!==null){const end=t.since+Math.max(0,elapsed(t,Date.now())-duration(t.intervals));total+=Math.max(0,end-Math.max(t.since,+new Date(day+'T00:00:00')))}}const displayed=Math.floor(total/1000)+':'+ctx.state.prefs.lang;if(el.dataset.displayed!==displayed){el.dataset.displayed=displayed;el.textContent=fmtDuration(total)}const bar=document.querySelector<HTMLProgressElement>('#goal-progress');if(bar){bar.max=ctx.state.prefs.goal;bar.value=Math.min(total/60000,bar.max);if(bar.dataset.displayed!==displayed){bar.dataset.displayed=displayed;bar.title=`${fmtDuration(total)} / ${bar.max} min`}}}
function fmtDuration(ms:number){if(ms>0&&ms<60000)return `${Math.floor(ms/1000)} s`;return `${Math.floor(ms/3600000)?Math.floor(ms/3600000)+' h ':''}${Math.floor(ms/60000)%60} min`}
window.addEventListener('hashchange',render);window.addEventListener('unhandledrejection',e=>{error(e.reason)});
const clock=()=>{if(!ctx)return;if(day!==dayKey(Date.now())){day=dayKey(Date.now());void mutate(()=>{});return}tickTimer(ctx);if(view==='today')updateTodayTotal()};setInterval(clock,500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)clock()});
void store.refresh().then(()=>!ctx||!ctx.state.materialized.includes(ctx.state.prefs.planId+':'+dayKey(Date.now()))?mutate(()=>{}):undefined).catch(e=>{error(e);main.textContent='学习空间无法打开本地数据库。请关闭其他学习空间标签页、检查存储权限后刷新。未覆盖原记录。 '+(e instanceof Error?e.message:'')});
if(import.meta.env.PROD&&'serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn));
