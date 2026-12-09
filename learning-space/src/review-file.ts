import type {State} from './model.ts';
import {dayKey} from './model.ts';
import type {Index} from './analytics-data.ts';
import {reviewPeriod,reviewTitle,type ReviewUnit} from './analytics-review.ts';
import {timeText,words} from './analytics-copy.ts';
// Treat user-defined titles as plain text even when the report is opened in a Markdown notebook.
const plain=(s:string)=>s.replace(/[\r\n]+/g,' ').replace(/[\\`*_[\]()<>#!|~]/g,'\\$&');
export function periodPractice(s:State,start:string,end:string,plan:string,cat:string){
 return s.tasks.filter(t=>(!plan||t.planId===plan)&&(!cat||t.catId===cat)).flatMap(t=>(t.practice??[]).map(r=>({t,r,date:dayKey(r.at)}))).filter(x=>x.date>=start&&x.date<=end).sort((a,b)=>b.r.at-a.r.at);
}
export function reviewFile(s:State,index:Index,unit:ReviewUnit,anchor:string,today:string,plan:string,cat:string){
 const {total,matched,previous}=reviewPeriod(index,unit,anchor,s.prefs.weekStart,today),l=words(s),time=(m:number)=>timeText(s,m);
 const title=reviewTitle(s,unit);
 const lines=[`# ${title} · ${anchor}`,'',`${l('计划','Plan','計画')}: ${plain(s.plans.find(p=>p.id===plan)?.name??l('全部','All','すべて'))} · ${l('类别','Category','カテゴリー')}: ${plain(s.categories.find(c=>c.id===cat)?.name??l('全部','All','すべて'))}`,''];
 for(const [name,p] of [[l('本期累计','Period to date','当期累計'),total],[l('本期可比','Matched current','当期比較'),matched],[l('上期同期','Matched previous','前期比較'),previous]] as const){
  lines.push(`## ${name}`,p.days?`${p.start} – ${p.end}${p.cutoff!==undefined?' · '+new Date(p.cutoff).toLocaleTimeString(s.prefs.lang):''}`:'—',`- ${l('实际学习','Actual study','学習実績')}: ${time(p.actual)}`,`- ${l('计划时长','Planned time','学習予定')}: ${time(p.planned)}`,`- ${l('完成番茄轮数','Completed focus rounds','完了したポモドーロ')}: ${p.rounds}`,`- ${l('已完成任务','Completed tasks','完了タスク')}: ${p.done}/${p.count}`,'');
 }
 lines.push(`## ${l('本期分类','Categories this period','当期カテゴリー')}`);
 for(const c of s.categories){const v=total.cats.get(c.id);if(v)lines.push(`- ${plain(c.name)}: ${time(v.actual)} / ${time(v.planned)} (${l('实际 / 计划','actual / planned','実績 / 予定')})`)}
 lines.push('',`## ${l('假名练习','Kana practice','かな練習')}`);
 const rounds=periodPractice(s,total.start,total.end,plan,cat);if(!rounds.length)lines.push(l('无已保存成绩。','No saved results.','保存した結果はありません。'));
 for(const {t,r,date} of rounds)lines.push(`- ${date} · ${plain(t.name)} · ${r.mode==='listen'?l('听辨','Listening','聞き取り'):l('认读','Reading','読み')} · ${l('独立答对','Independent','自力正解')} ${r.correct}/${r.total} · ${l('提示或订正','Assisted','訂正')} ${r.helped} · ${l('跳过','Skipped','スキップ')} ${r.skipped}`);
 return lines.join('\n')+'\n';
}
