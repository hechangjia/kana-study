import type {State} from './model.ts';
import {weekRhythm,type Slice} from './rhythm.ts';
import {words} from './analytics-copy.ts';
function el<K extends keyof HTMLElementTagNameMap>(k:K,txt=''){const e=document.createElement(k);e.textContent=txt;return e}
export function drawRhythm(root:HTMLElement,s:State,day:string,plan:string,cat:string,select:(day:string)=>void){
  root.dataset.noI18n='';root.className='an-section rh-chart';
  const l=words(s),days=weekRhythm(s,day,plan,cat),d=days[6];
  const fmt=new Intl.DateTimeFormat(s.prefs.lang,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const span=(ms:number)=>ms<60000?Math.floor(ms/1000)+' s':Number((ms/60000).toFixed(1))+' min';
  root.append(el('h2',l('专注节奏','Focus rhythm','集中のリズム')),el('p',l('近七天，每行是一个本地自然日。实色是学习，斜纹是同一计时会话内的暂停，空白是无记录。选择时段即可编辑原会话。','Last seven local days. Solid blocks are study, stripes are pauses within a timer session, and blank space is unrecorded. Select a block to edit its session.','直近7日間の現地時刻です。単色は学習、斜線は同じタイマー内の休止、空白は記録なしです。区間を選ぶと元のセッションを編集できます。')));
  const axis=el('div');axis.className='rh-axis';for(const n of ['00','06','12','18','24'])axis.append(el('span',n));root.append(axis);
  const details=el('details');details.className='rh-details';details.append(el('summary',l('逐段查看','View each interval','区間の詳細')+` · ${d.segments.length+d.pauseSegments.length}`));
  const categories=new Map(s.categories.map(c=>[c.id,c]));
  for(const row of days){
    const line=el('div');line.className='rh-row';const label=el('button',row.day.slice(5));label.type='button';label.dataset.rhDay=row.day;label.setAttribute('aria-current',row===d?'date':'false');label.setAttribute('aria-label',`${row.day} · ${span(row.active)}`);label.onclick=()=>select(row.day);
    const track=el('span');track.className='rh-track';track.onclick=e=>{if(e.target===track)select(row.day)};
    const lanes:number[]=[];const blocks=[...row.segments.map(seg=>({seg,pause:false})),...row.pauseSegments.map(seg=>({seg,pause:true}))].sort((a,b)=>a.seg.start-b.seg.start);
    for(const {seg,pause} of blocks){
      const kind=pause?l('暂停','Pause','休止'):l('学习','Study','学習');
      const cat=categories.get(seg.catId);const range=`${fmt.format(seg.start)}–${seg.end===row.end?'24:00':fmt.format(seg.end)}`;
      const text=`${kind} · ${seg.name} · ${cat?.name??''} · ${range} · ${span(seg.end-seg.start)}`;
      const button=editButton(seg,row.day,pause);button.setAttribute('aria-label',`${l('编辑','Edit','編集')} · ${row.day} · ${text}`);button.title=button.getAttribute('aria-label')!;
      let lane=lanes.findIndex(end=>end<=seg.start);if(lane<0)lane=lanes.length;lanes[lane]=seg.end;
      Object.assign(button.style,{top:`${lane*24}px`,left:100*(seg.start-row.start)/(row.end-row.start)+'%',width:100*(seg.end-seg.start)/(row.end-row.start)+'%',backgroundColor:pause?'':cat?.color??'var(--accent)'});track.append(button);
      if(row===d){const item=el('div'),b=editButton(seg,row.day,pause);b.textContent=text;b.setAttribute('aria-label',button.title);item.append(b);details.append(item)}
    }
    track.style.height=`${Math.max(1,lanes.length)*24}px`;line.append(label,track,el('small',span(row.active)));root.append(line);
  }
  const totals=el('div');totals.className='rh-totals';for(const [key,val] of [[l('会话','Sessions','セッション'),new Set([...d.segments,...d.pauseSegments].map(x=>x.sessionId)).size],[l('最长连续段','Longest block','最長の連続時間'),span(d.longest)],[l('段间暂停¹','Timed gaps¹','計測中の休止¹'),span(d.pauses)],[l('达标倒计时¹','Countdowns met¹','達成したタイマー¹'),d.completed]]){const pair=el('span');pair.append(el('small',String(key)),el('b',String(val)));totals.append(pair)}
  if(!d.segments.length&&!d.pauseSegments.length)details.append(el('p',l('当天没有已保存的时段。','No saved intervals on this day.','この日の区間記録はありません。')));
  root.append(el('h3',d.day),totals,el('small',l('¹ 仅计带计时标记的会话；手动补录或旧记录的空隙不推断为暂停。倒计时达标按结束日归属。','¹ Timer-tagged sessions only. Gaps in manual or legacy records are not inferred pauses. Met countdowns count on the completion day.','¹ タイマー情報のある記録のみ。手入力や旧記録の空白は休止とみなしません。目標達成は終了日に集計します。')),details);
  if(days.some(r=>r.end-r.start!==86400000))root.append(el('small',l('时钟切换日按实际日长缩放；精确当地时间见明细。','Clock-change days scale to their actual length; see interval details for local times.','時刻変更日は実際の日長で表示します。現地時刻は区間の詳細をご覧ください。')));
}
function editButton(seg:Slice,day:string,pause:boolean){const b=el('button');b.type='button';b.dataset.edit=seg.sessionId;b.dataset.editDay=day;b.dataset.rhKind=pause?'pause':'study';return b}
