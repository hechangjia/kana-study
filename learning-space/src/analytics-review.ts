import {periodBounds,shift,summarize,type Index} from './analytics-data.ts';
import {timeText,words} from './analytics-copy.ts';
import {dayKey,type State} from './model.ts';
export type ReviewUnit='month'|'week'|'year';
export function reviewTitle(s:State,unit:ReviewUnit){
  const l=words(s);
  return unit==='year'?l('年度复盘','Annual review','年間レビュー'):unit==='month'?l('月度复盘','Monthly review','月間レビュー'):l('每周复盘','Weekly review','週間レビュー');
}
// Subtract calendar labels, not local midnight timestamps (a DST day need not be 24h).
const inclusiveDays=(a:string,b:string)=>Math.max(0,1+(Date.parse(b)-Date.parse(a))/86400000);
export function adjacentCutoff(unit:ReviewUnit,day:string,weekStart:number,direction:-1|1){
  const [start,end]=periodBounds(unit,day,weekStart);
  const [a,b]=periodBounds(unit,shift(direction===1?end:start,direction),weekStart);
  return shift(a,Math.min(inclusiveDays(start,day),inclusiveDays(a,b))-1);
}
export function reviewPeriod(ix:Index,unit:ReviewUnit,day:string,weekStart:number,today:string,now=Date.now()){
  const [start]=periodBounds(unit,day,weekStart),end=day<today?day:today;
  const [priorStart,priorEnd]=periodBounds(unit,shift(start,-1),weekStart);
  const days=inclusiveDays(start,end),n=Math.min(days,inclusiveDays(priorStart,priorEnd));
  const clock=new Date(now),live=days>0&&end===today&&dayKey(now)===today;
  function window(a:string,count:number,partial:boolean){
    const b=count?shift(a,count-1):'',sum=summarize(ix,a,b);
    let cutoff:number|undefined;
    if(partial){
      const midnight=new Date(b+'T00:00:00'),local=new Date(midnight);
      local.setHours(clock.getHours(),clock.getMinutes(),clock.getSeconds(),clock.getMilliseconds());
      cutoff=b===today?now:+local;
      const d=ix.get(b);let removed=0;
      for(const {record,ms} of d?.sessions??[]){
        const elapsed=record.intervals.reduce((n,[x,y])=>n+Math.max(0,Math.min(y,cutoff!)-Math.max(x,+midnight)),0);
        const excess=ms-elapsed;removed+=excess;sum.cats.get(record.catId)!.actual-=excess;
      }
      sum.actual-=removed;if(d?.actual&&removed===d.actual)sum.active--;
    }
    let rounds=0;for(const [day,d] of ix)if(day>=a&&day<=b)for(const {record} of d.sessions){const end=record.intervals.at(-1)?.[1];if(record.restMinutes&&end!==undefined&&dayKey(end-1)===day&&(cutoff===undefined||end<=cutoff))rounds++}
    return {start:a,end:b,days:count,cutoff,rounds,...sum};
  }
  const total=window(start,days,live),matched=n===days?total:window(start,n,false);
  return {total,matched,previous:window(priorStart,n,live&&n===days)};
}
export function reviewMarkup(s:State,ix:Index,unit:ReviewUnit,anchor:string,today:string){
  const l=words(s),time=(ms:number)=>timeText(s,ms);
  const {total,matched,previous}=reviewPeriod(ix,unit,anchor,s.prefs.weekStart,today);
  const fmt=new Intl.DateTimeFormat(s.prefs.lang,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const periods=[total,matched,previous], dayCount=(n:number)=>n+l(' 天',n===1?' day':' days','日');
  const ratio=(n:number,d:number)=>d?`${Math.round(100*n/d)}%`:'—';
  type Window=typeof total;
  function row(id:string,label:string,value:(p:Window)=>string){return `<tr data-metric="${id}"><th scope="row">${label}</th>${periods.map(p=>`<td>${p.days?value(p):'—'}</td>`).join('')}</tr>`;}
  const diff=matched.actual-previous.actual;
  return `<section data-review data-no-i18n class="an-section an-review"><header><h2>${reviewTitle(s,unit)}</h2><label class="an-pick">${l('复盘周期','Review period','レビュー期間')} <select data-field="review"><option value="week" ${unit==='week'?'selected':''}>${l('每周','Week','週')}</option><option value="month" ${unit==='month'?'selected':''}>${l('每月','Month','月')}</option><option value="year" ${unit==='year'?'selected':''}>${l('每年','Year','年')}</option></select></label></header>
  <div class="an-controls"><button data-review-step="-1" ${adjacentCutoff(unit,anchor,s.prefs.weekStart,-1)<'1970-01-01'?'disabled':''}>${l('上一期','Previous period','前の期間')}</button><label>${l('截至日期','Through date','集計日')} <input type="date" min="1970-01-01" max="9999-12-31" value="${anchor}" data-field="reviewDate"></label><button data-review-step="1" ${anchor>=today?'disabled':''}>${l('下一期','Next period','次の期間')}</button></div>
  <div class="an-review-scroll"><table><caption>${l('所选计划与类别 · 本期累计及同期比较','Selected plan and category · totals and matched periods','選択した計画・カテゴリーの累計と同じ日数の比較')}</caption><thead><tr><th scope="col">${l('指标','Measure','指標')}</th>${[l('本期累计','Period to date','当期累計'),l('本期可比','Matched current','当期の比較対象'),l('上期同期','Matched previous','前期の比較対象')].map((title,i)=>{const p=periods[i];return `<th scope="col">${title}<small>${p.days?`${p.start} – ${p.end}${p.cutoff!==undefined?' '+fmt.format(p.cutoff):''}`:'—'} · ${dayCount(p.days)}</small></th>`}).join('')}</tr></thead><tbody>
  ${row('actual',l('实际学习','Actual study','学習実績'),p=>time(p.actual))}${row('planned',l('计划学习','Planned study','学習予定'),p=>time(p.planned))}${row('daily',l('日均实际','Actual per calendar day','暦日あたりの実績'),p=>time(p.actual/p.days))}${row('active',l('学习天数 / 自然日','Active / calendar days','学習日数 / 暦日数'),p=>`${p.active} / ${p.days}`)}${row('rounds',l('完成番茄轮数','Completed focus rounds','完了したポモドーロ'),p=>String(p.rounds))}${row('coverage',l('实际 / 计划时长','Actual / planned time','実績 / 予定時間'),p=>ratio(p.actual,p.planned))}${row('tasks',l('完成任务 / 计划任务','Completed / planned tasks','完了 / 予定タスク'),p=>`${p.done} / ${p.count} (${ratio(p.done,p.count)})`)}</tbody></table></div>
  <p><b>${l('同期实际时长变化','Change in matched study time','比較対象の学習時間の差')}:</b> ${matched.days?`${diff>0?'+':diff<0?'−':''}${time(Math.abs(diff))} (${previous.actual?`${diff>0?'+':''}${Math.round(100*diff/previous.actual)}%`:'—'})`:'—'}</p><p class="an-muted">${l('从周期首日至所选日期（不晚于今天），按本地自然日统计，未学习的日期也计入日均分母。比较两期相同天数；若上一周期较短，多出的日期仅计入本期累计。变化率以上期同期实际时长为分母。分母为零时以 — 表示。今天尚未结束时，同期的最后一天只比较到相同的本地时刻。实际时长是已保存会话之和；任务没有完成时间戳，按所属日期及当前状态计数。','Totals run from the period start through the selected date, never beyond today. Daily averages include every local calendar day, even days without study. Comparisons use equal day counts; extra days after a shorter prior period appear only in the period total. Percentage change divides by matched previous actual time. A zero denominator is shown as —. For an unfinished day, matched study time stops at the same local clock time. Actual time sums saved intervals. Tasks have no completion timestamp: counts use their assigned date and current status.','期間初日から集計日（今日まで）の現地暦日で集計し、日平均には学習のない日も含みます。比較は同じ日数で行い、前期より長い期間の余分な日は当期累計のみに含めます。変化率の分母は前期の比較対象の実績です。分母がゼロのときは — と表示します。当日分の実績比較は同じ現地時刻までです。実績は保存した区間の合計です。タスクには完了時刻がないため、予定日と現在の状態で集計します。')}</p></section>`;
}
