import { dayKey, type Context, type State } from './model.ts';
import './analytics.css';
import {drawRhythm} from './rhythm-chart.ts';

import {buildIndex, summarize, periodBounds, shift, noon, MIN, type Period, type Index} from './analytics-data.ts';
import {reviewMarkup, adjacentCutoff} from './analytics-review.ts';
import {periodPractice,reviewFile} from './review-file.ts';
import {words, timeText} from './analytics-copy.ts';
export {buildIndex, summarize, periodBounds};
export {reviewPeriod} from './analytics-review.ts';
type Session = State['sessions'][number];
type Interval = [number, number];
type Grain = 'day' | 'week' | 'month';
type Metric = 'actual' | 'planned';
type Mode = Metric | 'compare';
export function streaks(ix:Index,today:string) {
  const days=[...ix].filter(([k,d])=>k<=today && d.actual>0).map(([k])=>k).sort();
  let previous='',run=0,longest=0;
  for(const k of days){run=previous && shift(previous,1)===k ? run+1 : 1; longest=Math.max(longest,run); previous=k;}
  return {current:previous>=shift(today,-1)?run:0,longest};
}
export function heatLevel(ms:number, thresholds:readonly number[]){return ms<=0 ? 0 : 1+thresholds.filter(t=>ms>t*MIN).length;}
export function trendBuckets(ix:Index,day:string,unit:Grain,weekStart:number,count:number){
  const rows=[]; let end=day;
  for(let i=0;i<count;i++){const [start]=periodBounds(unit,end,weekStart); rows.push({start,end,...summarize(ix,start,end)}); end=shift(start,-1);}
  return rows.reverse();
}
const pad=(n:number,l=2)=>String(n).padStart(l,'0');
export function localField(ts:number){
  const d=new Date(ts); let s=`${dayKey(ts)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if(d.getSeconds()||d.getMilliseconds()) s+=`:${pad(d.getSeconds())}`;
  if(d.getMilliseconds()) s+=`.${pad(d.getMilliseconds(),3)}`.replace(/0+$/,'');
  return s;
}
function readTime(value:string,previous?:number){
  const parts=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if(!parts) throw Error('请输入完整的本地日期和时间。');
  const normalized=parts[1]+(+(parts[2]||0)||+(parts[3]||0)?`:${parts[2]}`:'')+(+(parts[3]||0)?'.'+parts[3].replace(/0+$/,''):'');
  // An unchanged wall-clock value may be the SECOND occurrence during a DST fold.
  if(previous!==undefined && localField(previous)===normalized) return previous;
  const ms=new Date(value).getTime();
  if(!Number.isFinite(ms)||localField(ms)!==normalized) throw Error('此日期或时间在本地时区不存在。');
  return ms;
}
export function readIntervals(fields:[string,string][],previous:(Interval|undefined)[]=[]):Interval[]{
  if(!fields.length) throw Error('请至少保留一个学习时段。');
  const intervals=fields.map(([s,e],i):Interval=>[readTime(s,previous[i]?.[0]),readTime(e,previous[i]?.[1])]);
  intervals.forEach(([s,e],i)=>{if(e<=s) throw Error('结束时间必须晚于开始时间。'); if(i && s<intervals[i-1][1]) throw Error('请按时间顺序填写，时段不能重叠。');});
  return intervals;
}

// All interpolated text and attribute values derived from user records go through esc.
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const color=(v?:string)=>/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v||'')?v!:'#779889';
function duration(ms:number){
  if(!ms) return '0 分钟'; if(ms<MIN) return `${Math.max(1,Math.round(ms/1000))} 秒`;
  const mins=Math.floor(ms/MIN), hours=Math.floor(mins/60); return hours ? `${hours} 小时${mins%60?` ${mins%60} 分钟`:''}` : `${mins} 分钟`;
}
const options=(entries:readonly (readonly [string,string])[],value:string)=>entries.map(([id,name])=>`<option value="${esc(id)}"${id===value?' selected':''}>${esc(name)}</option>`).join('');
const names=(items:readonly {id:string;name:string}[]):[string,string][]=>items.map(i=>[i.id,i.name]);
const pick=(key:string,label:string,opts:readonly (readonly [string,string])[],v:string)=>`<label class="an-pick"><span>${label}</span><select data-field="${key}">${options(opts,v)}</select></label>`;
const periods=[['day','当日'],['week','本周'],['month','本月'],['year','本年'],['all','全部时间']] as const;
type View={plan:string; defaultPlan:string; cat:string; year:number; day:string; anchor:string; today:string; period:Period; mode:Mode; grain:Grain; detail:boolean; slice:string|null; review:import('./analytics-review.ts').ReviewUnit; drillPage:number};
const views=new WeakMap<HTMLElement,Partial<Record<'dashboard'|'history',View>>>();
function balance(state:State,ix:Index,v:View){
  const l=words(state),time=(ms:number)=>timeText(state,ms);
  const [start,end]=periodBounds(v.period,v.anchor,state.prefs.weekStart), s=summarize(ix,start,end);
  const modes:Metric[]=v.mode==='compare'?['planned','actual']:[v.mode];
  const label=(m:Metric)=>m==='actual'?l('实际','Actual','実績'):l('计划','Planned','予定');
  const order:Metric=v.mode==='planned'?'planned':'actual';
  const rows=[...s.cats].map(([id,t])=>{const c=state.categories.find(c=>c.id===id);return {id,t,name:c?.name??l('未分类','Uncategorized','未分類'),col:color(c?.color)};}).sort((a,b)=>b.t[order]-a.t[order]);
  const share=(n:number,d:number)=>d?`${Number((100*n/d).toFixed(1))}%`:'—';
  function ring(m:Metric){
    let offset=0;const arcs=rows.map((r,i)=>{
      if(!r.t[m])return '';const pct=100*r.t[m]/s[m],gap=pct<100?Math.min(1,pct*.14):0;
      const title=`${label(m)} · ${r.name}: ${time(r.t[m])} (${share(r.t[m],s[m])})`;
      const arc=`<circle class="an-arc" data-slice="${i}" cx="60" cy="60" r="48" pathLength="100" stroke="${r.col}" stroke-dasharray="${pct-gap} ${100-pct+gap}" stroke-dashoffset="${-offset-gap/2}" transform="rotate(-90 60 60)"><title>${esc(title)}</title></circle>`;offset+=pct;return arc;
    }).join('');
    return `<div data-no-i18n class="an-ring" data-ring="${m}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="an-track" cx="60" cy="60" r="48"/>${arcs}</svg><div class="an-center"><small>${m==='actual'?l('实际学习','Actual study time','実際の学習時間'):l('计划学习','Planned study time','予定学習時間')}</small><strong>${time(s[m])}</strong></div></div>`;
  }
  const chosen=rows.find(r=>r.id===v.slice),gap=s.actual-s.planned;
  return `<section class="an-section"><header><h2>学习时间分布</h2><div class="an-controls">${pick('period','统计范围',periods,v.period)}<div class="an-toggle" role="group" aria-label="时间分布">${(['actual','planned','compare'] as const).map(k=>`<button data-no-i18n type="button" data-mode="${k}" aria-pressed="${k===v.mode}">${k==='compare'?l('对比','Compare','比較'):label(k)}</button>`).join('')}</div></div></header>
    <div class="an-balance ${v.mode==='compare'?'an-compare':''}">${modes.map(ring).join('')}
    <div class="an-legend" data-no-i18n>${rows.length?rows.map((r,i)=>`<button type="button" data-slice="${i}" data-cat="${esc(r.id)}" aria-expanded="${v.slice===r.id}"><i style="--sw:${r.col}"></i><span>${esc(r.name)}</span>${modes.map(m=>`<b>${modes.length===2?`<small>${label(m)}</small>`:''}${time(r.t[m])}</b><small>${share(r.t[m],s[m])}</small>`).join('')}</button>`).join(''):`<p class="an-muted">${l('所选范围内没有计划或学习记录。','No plans or study records in this period.','この期間には予定や学習記録がありません。')}</p>`}</div></div>
    <p class="an-muted" data-no-i18n>${l('占比以各环的总时长为分母；— 表示没有分母。选择类别可查看该范围内的原始记录。','Shares use each ring’s own total; — means no denominator. Select a category to see its records for this period.','割合の分母は各リングの合計時間です。分母がない場合は — と表示します。カテゴリーを選ぶと期間内の記録を確認できます。')}</p>
    ${chosen?drillMarkup(state,ix,v,chosen.id,chosen.name,start,end):''}
    <footer>计划 ${duration(s.planned)} <span>实际 ${duration(s.actual)}</span> <span>${gap===0?'差额为零':`${gap>0?'多于':'少于'}计划 ${duration(Math.abs(gap))}`}</span> <span>任务完成 ${s.done}/${s.count}${s.count?`（${Math.round(100*s.done/s.count)}%）`:''}</span></footer></section>`;
}
// A record crossing midnight contributes only its per-day portion within the selected range.
function drillMarkup(state:State,ix:Index,v:View,cat:string,name:string,start:string,end:string){
  const l=words(state),items:{day:string;name:string;ms:number;session?:string}[]=[];
  for(const day of [...ix.keys()].filter(k=>k>=start&&k<=end).sort().reverse()){
    const d=ix.get(day)!;
    for(const {record,ms} of d.sessions)if(record.catId===cat)items.push({day,name:record.name,ms,session:record.id});
    for(const t of d.tasks)if(t.catId===cat)items.push({day,name:t.name,ms:t.minutes*MIN});
  }
  const pageSize=20,page=Math.min(v.drillPage,Math.max(0,Math.ceil(items.length/pageSize)-1));
  return `<section data-drill data-no-i18n class="an-drill"><h3 tabindex="-1">${l('类别明细','Category records','カテゴリーの記録')} · ${esc(name)}</h3><p>${start?`${start} – ${end}`:l('全部时间','All dates','全期間')} · ${items.length} ${l('条日期明细','dated entries','件の日別明細')}</p><ul class="an-list">${items.slice(page*pageSize,(page+1)*pageSize).map(r=>`<li><div><small>${r.day} · ${r.session?l('实际','Actual','実績'):l('计划','Planned','予定')}</small><b>${esc(r.name)}</b></div><strong>${timeText(state,r.ms)}</strong>${r.session?`<button type="button" data-edit="${esc(r.session)}" data-edit-day="${r.day}">${l('编辑','Edit','編集')}</button>`:''}</li>`).join('')}</ul>${items.length>pageSize?`<div class="an-controls"><button data-drill-page="${page-1}" ${page===0?'disabled':''}>${l('上一页','Previous page','前のページ')}</button>${page+1} / ${Math.ceil(items.length/pageSize)}<button data-drill-page="${page+1}" ${(page+1)*pageSize>=items.length?'disabled':''}>${l('下一页','Next page','次のページ')}</button></div>`:''}</section>`;
}
function heatmap(state:State,ix:Index,v:View){
  const first=`${v.year}-01-01`, last=`${v.year}-12-31`, offset=(noon(first).getDay()-state.prefs.weekStart+7)%7;
  const months:string[]=[],cells:string[]=[]; const weekNames='日一二三四五六';
  const focusDay=v.day.startsWith(String(v.year))?v.day:first;
  for(let d=first,i=offset;d<=last;d=shift(d,1),i++){
    const col=Math.floor(i/7)+2,row=i%7+2;
    if(d.endsWith('-01')) months.push(`<span class="an-month" style="grid-column:${col};grid-row:1">${+d.slice(5,7)}月</span>`);
    const data=ix.get(d), ms=data?.actual||0, label=`${d}，学习 ${duration(ms)}，完成 ${data?.done||0} 项任务`;
    cells.push(`<button class="an-cell" data-level="${heatLevel(ms,state.prefs.thresholds)}" data-day="${d}" tabindex="${d===focusDay?0:-1}" style="grid-row:${row};grid-column:${col}" aria-label="${label}" title="${label}" aria-pressed="${v.detail && v.day===d}"></button>`); if(d===last)break;
  }
  const s=summarize(ix,first,last), streak=streaks(ix,v.today);
  const years=new Set([v.year,Math.max(1970,v.year-1),Math.min(9999,v.year+1),+v.today.slice(0,4)]); for(const k of ix.keys()) years.add(+k.slice(0,4));
  const yr=[...years].sort((a,b)=>b-a).map((y):[string,string]=>[String(y),`${y} 年`]);
  return `<section class="an-section" style="--an-heat:${color(state.prefs.heatColor)}"><header><h2>学习足迹</h2>${pick('year','年度',yr,String(v.year))}</header><div class="an-scroll"><div class="an-calendar" role="group" aria-label="年度学习热力图，使用方向键浏览日期">${months.join('')}${[0,2,4,6].map(i=>`<small class="an-weekday" style="grid-column:1;grid-row:${i+2}">${weekNames[(i+state.prefs.weekStart)%7]}</small>`).join('')}${cells.join('')}</div></div>
  <div class="an-scale" aria-label="学习时长色阶">少 ${[0,1,2,3,4].map(i=>`<i data-level="${i}"></i>`).join('')} 多</div>
  <dl class="an-stats">${[['当前连续',streak.current+' 天'],['最长连续',streak.longest+' 天'],['年度学习时长',duration(s.actual)],['年度活跃天数',s.active+' 天'],['活跃日日均',duration(s.active?s.actual/s.active:0)]].map(([k,val])=>`<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl></section>`;
}
function trend(state:State,ix:Index,v:View){
  const n={day:14,week:8,month:12}[v.grain]; const rows=trendBuckets(ix,v.anchor,v.grain,state.prefs.weekStart,n);
  const max=Math.max(1,...rows.flatMap(r=>[r.actual,r.planned]));
  return `<section class="an-section"><header><h2>学习趋势</h2>${pick('grain','按时间汇总',[['day','每日'],['week','每周'],['month','每月']],v.grain)}</header><p class="an-muted">${rows[0].start} 至 ${v.anchor}　<span class="an-key actual"></span>实际　<span class="an-key planned"></span>计划</p>
  <div class="an-trend">${rows.map(r=>{const label=`${r.start} 至 ${r.end}：实际 ${duration(r.actual)}，计划 ${duration(r.planned)}`; return `<button data-bucket="${r.end}" aria-label="${label}" title="${label}"><span class="an-bars" aria-hidden="true"><i class="actual" style="height:${100*r.actual/max}%"></i><i class="planned" style="height:${100*r.planned/max}%"></i></span><small>${v.grain==='month'?+r.start.slice(5,7)+'月':r.start.slice(5).replace('-','/')}</small></button>`;}).join('')}</div>${rows.some(r=>r.actual||r.planned)?'':'<p class="an-muted">这段时间还没有学习记录或计划。</p>'}</section>`;
}
function details(ix:Index,state:State,v:View,history:boolean){
  if(!v.detail && !history) return '';
  const data=ix.get(v.day); const records=(data?.sessions||[]).slice().sort((a,b)=>b.record.intervals[0][0]-a.record.intervals[0][0]);
  const categories=new Map(names(state.categories)), plans=new Map(names(state.plans));
  const days=[...ix.keys()].sort().reverse().map(k=>[k,k] as [string,string]);
  const heading=history?'每日明细':'当日明细';
  return `<section class="an-section an-detail" data-detail><header><h2 tabindex="-1">${heading}</h2><div class="an-controls">${history && days.length?pick('recordDay','已有记录',[['','选择日期'],...days],days.some(([k])=>k===v.day)?v.day:''):''}<button data-add type="button">补录学习</button></div></header>
  <p class="an-detail-summary"><b>${v.day}</b>　学习 ${duration(data?.actual||0)}　计划 ${duration(data?.planned||0)}　完成 ${data?.done||0}/${data?.count||0} 项任务${data?.count?`（${Math.round(100*data.done/data.count)}%）`:''}</p>
  <h3>学习会话</h3>${records.length?`<ul class="an-list">${records.map(({record:r,ms})=>`<li><div><b>${esc(r.name)}</b><small>${esc(plans.get(r.planId)||'未归档')} / ${esc(categories.get(r.catId)||'未分类')} · ${r.intervals.length} 个时段</small><small>${r.intervals.map(([a,b])=>`${localField(a).replace('T',' ')} 至 ${dayKey(b)===dayKey(a)?localField(b).slice(11):localField(b).replace('T',' ')}`).join('；')}</small></div><strong>${duration(ms)}</strong><button data-edit="${esc(r.id)}">编辑</button><button data-delete="${esc(r.id)}">删除</button></li>`).join('')}</ul>`:'<p class="an-muted">当天还没有学习会话。</p>'}
  <h3>每日任务</h3>${data?.tasks.length?`<ul class="an-list">${data.tasks.map(t=>`<li><div><span>${t.done?'已完成':'未完成'}　${esc(t.name)}</span>${t.notes?`<small>${esc(t.notes)}</small>`:''}${t.subs.map(sub=>`<small>${sub.done?'☑':'☐'} ${esc(sub.name)}</small>`).join('')}</div><strong>${duration(t.minutes*MIN)}</strong></li>`).join('')}</ul>`:'<p class="an-muted">当天没有计划任务。</p>'}</section>`;
}

function editor(host:HTMLElement,ctx:Context,v:View,record:Session|undefined,save:(fn:(s:State)=>void)=>Promise<void>){
  const dialog=document.createElement('dialog'); dialog.className='an-dialog'; dialog.setAttribute('aria-label',record?'编辑学习会话':'补录学习会话');
  const state=ctx.state, plan=record?.planId||v.plan||state.prefs.planId, cat=record?.catId||v.cat||state.categories[0]?.id||'';
  dialog.innerHTML=`<form><header><h2>${record?'编辑学习会话':'补录学习会话'}</h2><button type="button" data-cancel>取消</button></header><label>会话名称<input name="name" required maxlength="240" autocomplete="off" value="${esc(record?.name||'')}"></label><div class="an-controls">${pick('plan','学习计划',names(state.plans),plan)}${pick('cat','学习类别',names(state.categories),cat)}</div><label>关联任务<select name="task"></select></label><h3>学习时段</h3><p class="an-muted">使用设备本地时间。时段之间的暂停不计入学习时长。</p><div class="an-segments"></div><button type="button" data-segment>添加时段</button><p role="alert" class="an-error"></p><footer><button type="submit">保存记录</button></footer></form>`;
  host.append(dialog); const form=dialog.querySelector('form')!, list=form.querySelector('.an-segments')!, task=form.elements.namedItem('task') as HTMLSelectElement, name=form.elements.namedItem('name') as HTMLInputElement;
  const planInput=form.querySelector<HTMLSelectElement>('[data-field=plan]')!,catInput=form.querySelector<HTMLSelectElement>('[data-field=cat]')!;
  function refreshTasks(id:string|null=null){const tasks=state.tasks.filter(t=>t.planId===planInput.value && t.catId===catInput.value && (t.day===v.day || t.id===id));task.innerHTML=options([['','不关联任务'],...tasks.map(t=>[t.id,t.name] as [string,string])],id||'');}
  refreshTasks(record?.taskId); planInput.onchange=()=>refreshTasks(); catInput.onchange=()=>refreshTasks();
  task.onchange=()=>{if(!name.value.trim()) name.value=state.tasks.find(t=>t.id===task.value)?.name||'';};
  const originals=new WeakMap<Element,Interval>();
  function segment(a:number,b:number,original?:Interval){const row=document.createElement('div'); row.className='an-segment';
    row.innerHTML=`<label>开始<input type="datetime-local" required step="0.001" value="${localField(a)}"></label><label>结束<input type="datetime-local" required step="0.001" value="${localField(b)}"></label><button type="button" aria-label="移除此时段">移除</button>`;
    row.querySelector('button')!.onclick=()=>{row.remove();};list.append(row); if(original) originals.set(row,original);
  }
  if(record){for(const pair of record.intervals) segment(...pair,pair);} else {
    const end=v.day===dayKey(Date.now())?Date.now():+noon(v.day);segment(Math.max(+new Date(v.day+'T00:00'),end-25*MIN),end);
  }
  form.querySelector<HTMLButtonElement>('[data-segment]')!.onclick=()=>{const ends=list.querySelectorAll<HTMLInputElement>('input:last-of-type');const raw=ends[ends.length-1]?.value;const a=(raw?+new Date(raw):NaN);const start=Number.isFinite(a)?a:+noon(v.day);segment(start,start+15*MIN);};
  const error=form.querySelector<HTMLElement>('[role=alert]')!, snapshot=JSON.stringify(record);
  const submit=form.querySelector<HTMLButtonElement>('[type=submit]')!;
  form.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
  form.onsubmit=async e=>{e.preventDefault(); if(submit.disabled)return;submit.disabled=true;
    try{const rows=[...list.children]; const intervals=readIntervals(rows.map(r=>{const fields=r.querySelectorAll('input');return [fields[0].value,fields[1].value];}),rows.map(r=>originals.get(r)));
      const next:Session={...(record?.nextStep?{nextStep:record.nextStep}:{}),...(record?.goalMs!==undefined && JSON.stringify(intervals)===JSON.stringify(record.intervals)?{goalMs:record.goalMs,...(record.restMinutes?{restMinutes:record.restMinutes,restAt:record.restAt,restClosed:record.restClosed}:{})}:{}),id:record?.id??crypto.randomUUID(),name:name.value.trim(),planId:planInput.value,catId:catInput.value,taskId:task.value||null,intervals};
      if(intervals[0][0]<0) throw Error('仅支持补录 1970 年起的学习记录。');
      if(!next.name) throw Error('请输入会话名称。');
      if(intervals.at(-1)![1]>Date.now()) throw Error('不能补录尚未发生的学习时段。');
      await save(s=>{if(!s.plans.some(p=>p.id===next.planId)||!s.categories.some(c=>c.id===next.catId)) throw Error('计划或类别已变更，请重新选择。');
        if(next.taskId && !s.tasks.some(t=>t.id===next.taskId && t.planId===next.planId && t.catId===next.catId)) throw Error('关联任务已变更，请重新选择。');
        if(record){const i=s.sessions.findIndex(r=>r.id===record.id);if(i<0||JSON.stringify(s.sessions[i])!==snapshot) throw Error('这条记录已变更，请关闭并重新打开。'); s.sessions[i]=next;}else{s.sessions.push(next);}
      }); if(dialog.open) dialog.close();
    }catch(ex){error.textContent=ex instanceof Error?ex.message:'无法保存记录。';}finally{submit.disabled=false;}
  };dialog.showModal();name.focus();
}
function render(root:HTMLElement,ctx:Context,page:'history'|'dashboard') {
  const history=page==='history', {state,day}=ctx;
  const pages=entryView(root);
  const v=pages[page]??={plan:state.prefs.planId,defaultPlan:state.prefs.planId,cat:'',year:+day.slice(0,4),day,anchor:day,today:day,period:'day',mode:!history && !state.sessions.some(r=>r.planId===state.prefs.planId && r.intervals.some(([a,b])=>b>a))?'planned':'actual',grain:'day',detail:false,slice:null,review:"week",drillPage:0};
  if(v.defaultPlan!==state.prefs.planId){v.defaultPlan=state.prefs.planId;v.plan=state.prefs.planId;}
  if(v.plan&&!state.plans.some(p=>p.id===v.plan))v.plan=state.prefs.planId;
  if(v.cat&&!state.categories.some(c=>c.id===v.cat))v.cat='';
  if(v.today!==day){if(v.anchor===v.today)v.anchor=day;if(v.day===v.today)v.day=day;if(v.year===+v.today.slice(0,4))v.year=+day.slice(0,4);v.today=day;}
  const index=buildIndex(state,v.plan,v.cat);
  const pane=document.createElement('div');pane.className=`an-view an-${page}`;
  const old=root.querySelector(':scope > .an-view'); if(old) old.replaceWith(pane); else root.replaceChildren(pane);
  function paint(){
    const sc=pane.querySelector('.an-scroll')?.scrollLeft??0;
    pane.innerHTML=`<div class="an-filters"><div class="an-controls">${pick('plan','学习计划',[['','全部计划'],...names(state.plans)],v.plan)}${pick('cat','学习类别',[['','全部类别'],...names(state.categories)],v.cat)}<label class="an-pick"><span>查看日期</span><input type="date" data-field="anchor" value="${v.anchor}" min="1970-01-01" max="9999-12-31"></label></div></div>${history?reviewMarkup(state,index,v.review,v.anchor,day)+'<section data-rhythm></section>':''}${balance(state,index,v)}${history?trend(state,index,v):heatmap(state,index,v)}${details(index,state,v,history)}<p class="an-error" role="alert"></p>`;
    if(history){const section=pane.querySelector('[data-review]')!,l=words(state);const [start]=periodBounds(v.review,v.anchor,state.prefs.weekStart);
      const rounds=periodPractice(state,start,v.anchor<day?v.anchor:day,v.plan,v.cat);if(rounds.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=l('已保存的假名练习','Saved kana practice','保存したかな練習')+' · '+rounds.length;details.append(summary);
        for(const {t,r,date} of rounds){const line=document.createElement('p');line.textContent=`${date} · ${t.name} · ${l('独立答对','Independent','自力正解')} ${r.correct}/${r.total} · ${l('提示或订正','Assisted','訂正')} ${r.helped} · ${l('跳过','Skipped','スキップ')} ${r.skipped}`;details.append(line)}section.append(details)}
      const b=document.createElement('button');b.type='button';b.dataset.exportReview='';b.textContent=l('导出复盘 .md','Export review .md','レビューを .md で保存');b.onclick=()=>{const body=reviewFile(state,index,v.review,v.anchor,day,v.plan,v.cat);const url=URL.createObjectURL(new Blob([body],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`learning-${v.review}-${v.anchor}.md`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};section.append(b)}
    if(history)drawRhythm(pane.querySelector<HTMLElement>('[data-rhythm]')!,state,v.day,v.plan,v.cat,selectDay);
    const scroll=pane.querySelector('.an-scroll'); if(scroll) scroll.scrollLeft=sc;
  }
  function selectDay(d:string){v.day=d;v.detail=true;v.anchor=d;v.drillPage=0;v.year=+d.slice(0,4);paint();pane.querySelector<HTMLElement>('[data-detail] h2')?.focus();}
  async function save(fn:(s:State)=>void){
    let changed:State|undefined;await ctx.mutate(s=>{fn(s);changed=s;});
    // The application normally renders from its newly committed state in mutate.
    // Also support a host that mutates in place and leaves rendering to this view.
    if(root.contains(pane) && changed)render(root,{...ctx,state:changed},page);
  }
  pane.onchange=e=>{const el=e.target;if(!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement))return;
    const key=el.dataset.field,val=el.value;
    if(key==='reviewDate'){if(el.value&&el.checkValidity()){v.day=v.anchor=val;v.year=+val.slice(0,4);v.drillPage=0;paint();pane.querySelector<HTMLElement>('[data-field=reviewDate]')?.focus({preventScroll:true});}return;}
    if(key==='anchor'||key==='recordDay'){if(/^\d{4}-\d{2}-\d{2}$/.test(val)&&el.checkValidity())selectDay(val);return;}
    if(key==='plan'||key==='cat'){v[key]=val;v.slice=null;render(root,ctx,page);}
    else{switch(key){case 'year':v.year=+val;break;case 'period':v.period=val as Period;v.slice=null;break;case 'review':v.review=val as View['review'];break;case 'grain':v.grain=val as Grain;break;default:return;}paint();}
    root.querySelector<HTMLElement>(`.an-view [data-field="${key}"]`)?.focus({preventScroll:true});
  };
  pane.onclick=async e=>{const el=(e.target as Element)?.closest<HTMLElement>('button,[data-slice]');if(!el)return;
    if(el.dataset.reviewStep){const next=adjacentCutoff(v.review,v.anchor,state.prefs.weekStart,Number(el.dataset.reviewStep)===1?1:-1);v.day=v.anchor=next>day?day:next;v.year=+v.day.slice(0,4);v.drillPage=0;paint();pane.querySelector<HTMLElement>('[data-field=reviewDate]')?.focus({preventScroll:true});return;}
    if(el.dataset.drillPage!==undefined){v.drillPage=Number(el.dataset.drillPage);paint();pane.querySelector<HTMLElement>('[data-drill] h3')?.focus();return;}
    if(el.dataset.mode){v.mode=el.dataset.mode as Mode;v.slice=null;paint();pane.querySelector<HTMLElement>(`[data-mode="${v.mode}"]`)?.focus({preventScroll:true});return;}
    if(el.dataset.slice!==undefined){const i=Number(el.dataset.slice), cat=pane.querySelector<HTMLElement>(`.an-legend [data-slice="${i}"]`)?.dataset.cat;v.drillPage=0;v.slice=cat===v.slice?null:cat??null;paint();(pane.querySelector<HTMLElement>('[data-drill] h3')??pane.querySelector<HTMLElement>(`.an-legend [data-slice="${i}"]`))?.focus();return;}
    if(el.dataset.day||el.dataset.bucket){if(el.dataset.bucket){v.period=v.grain;v.slice=null;}selectDay((el.dataset.day||el.dataset.bucket)!);return;}
    if(el.hasAttribute('data-add')){editor(root,ctx,v,undefined,save);return;}
    const id=el.dataset.edit??el.dataset.delete;if(!id)return;const rec=state.sessions.find(r=>r.id===id);if(!rec)return;
    if(el.hasAttribute('data-edit')){editor(root,ctx,{...v,day:el.dataset.editDay??v.day},rec,save);return;}
    if(!window.confirm(`删除「${rec.name}」的整条学习会话？所有日期内的相关时段都会被移除。`))return;
    const snapshot=JSON.stringify(rec);try{await save(s=>{const i=s.sessions.findIndex(r=>r.id===id);if(i<0||JSON.stringify(s.sessions[i])!==snapshot)throw Error('这条记录已变更，请重新查看。');s.sessions.splice(i,1);});}catch(ex){pane.querySelector('[role=alert]')!.textContent=ex instanceof Error?ex.message:'无法删除记录。';}
  };
  pane.onkeydown=e=>{const cell=(e.target as HTMLElement).closest<HTMLElement>('[data-day]');if(!cell)return;
    const delta:Record<string,number>={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1};if(!Object.hasOwn(delta,e.key))return;e.preventDefault();
    const next=pane.querySelector<HTMLElement>(`[data-day="${shift(cell.dataset.day!,delta[e.key])}"]`);if(next){cell.tabIndex=-1;next.tabIndex=0;next.focus();}
  };paint();
}
function entryView(root:HTMLElement){let pages=views.get(root);if(!pages){pages={};views.set(root,pages);}return pages;}
export function renderAnalytics(root:HTMLElement,ctx:Context):void {render(root,ctx,'dashboard');}
export function renderHistory(root:HTMLElement,ctx:Context):void {render(root,ctx,'history');}
