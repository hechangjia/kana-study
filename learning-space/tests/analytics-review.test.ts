import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { initial } from '../src/model.ts';
import { weekRhythm } from '../src/rhythm.ts';
registerHooks({load(url,ctx,next){return url.endsWith('/analytics.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)}});
const analytics=await import('../src/analytics.ts');
const m=60000, at=(time:string)=>+new Date(time);
function task(day:string,minutes:number,catId='c0',planId='jp') {return {day,id:day,name:day,done:true,minutes,catId,planId,notes:'',subs:[]};}
test('month total keeps day 31; comparison uses only the first 29 calendar days on each side in a leap year',()=>{
  const s=initial();s.tasks.push(task('2024-03-31',60),task('2024-03-29',10),task('2024-02-29',20),task('2024-03-29',100,'c1'),task('2024-03-29',100,'c0','other'));
  const r=analytics.reviewPeriod(analytics.buildIndex(s,'jp','c0'),'month','2024-03-31',1,'2024-04-05');
  assert.deepEqual([r.total.days,r.total.planned,r.matched.end,r.matched.planned,r.previous.end,r.previous.planned,r.previous.days],[31,70*m,'2024-03-29',10*m,'2024-02-29',20*m,29]);
});
test('week ending midweek compares the same weekdays across years; excludes later plans and counts inactive days in averages',()=>{
  const s=initial();s.sessions.push({id:'x',name:'X',planId:'jp',catId:'c0',taskId:null,intervals:[[at('2025-12-28T23:50'),at('2025-12-29T00:20')]]});s.tasks.push(task('2026-01-02',45));
  const ix=analytics.buildIndex(s), r=analytics.reviewPeriod(ix,'week','2026-01-03',1,'2025-12-30');
  assert.deepEqual([r.total.start,r.total.end,r.total.days,r.total.actual,r.total.planned,r.total.active,r.previous.start,r.previous.end],['2025-12-29','2025-12-30',2,20*m,0,1,'2025-12-22','2025-12-23']);
  assert.equal(analytics.reviewPeriod(ix,'week','2026-01-03',0,'2025-12-30').total.days,3);
  assert.equal(analytics.reviewPeriod(ix,'month','2026-02-10',1,'2025-12-30').total.days,0);
});
test('pause spanning midnight is explicit on both days, but neither manual gaps nor time between sessions become pauses',()=>{
  const s=initial(), a=at('2024-02-28T23:50');
  for(const [id,start,meta] of [['timer',a,{goalMs:0}],['manual',a+60*m,{}]] as const)s.sessions.push({id,name:id,planId:'jp',catId:'free',taskId:null,intervals:[[start,start+5*m],[start+15*m,start+18*m]],...meta});
  const rows=weekRhythm(s,'2024-02-29','','');assert.deepEqual(rows.slice(-2).map(d=>d.pauseSegments.map(x=>[x.sessionId,x.end-x.start])),[[['timer',5*m]],[['timer',5*m]]]);assert.equal(rows.at(-1)!.active,11*m);
});
test('a live partial day compares saved time through the same local clock time, including only the elapsed portion of a prior block',()=>{
  const s=initial(), through=at('2024-03-12T10:15');
  for (const [id,day,start,end] of [['now','2024-03-12','09:15','10:15'],['prior','2024-03-05','10:00','12:00'],['later','2024-03-05','18:00','19:00']]) s.sessions.push({id,name:id,planId:'jp',catId:'c0',taskId:null,intervals:[[at(day+'T'+start),at(day+'T'+end)]]});
  const ix=analytics.buildIndex(s);let r=analytics.reviewPeriod(ix,'week','2024-03-12',1,'2024-03-12',through);
  assert.deepEqual([r.matched.actual,r.previous.actual,r.previous.active,r.previous.cats.get('c0')?.actual],[60*m,15*m,1,15*m]);
  r=analytics.reviewPeriod(ix,'week','2024-03-12',1,'2024-03-13',through+86400000);assert.equal(r.previous.actual,180*m);
});
test('annual report keeps leap day, limits comparison to equal days and exports the annual heading',async()=>{
  const s=initial();s.prefs.lang='en';s.tasks.push(task('2024-12-31',60),task('2024-02-29',10),task('2023-12-31',20));
  const ix=analytics.buildIndex(s),r=analytics.reviewPeriod(ix,'year','2024-12-31',1,'2025-01-02');
  assert.deepEqual([r.total.days,r.total.planned,r.matched.end,r.matched.planned,r.previous.end,r.previous.planned],[366,70*m,'2024-12-30',10*m,'2023-12-31',20*m]);
  const {reviewFile}=await import('../src/review-file.ts');assert.match(reviewFile(s,ix,'year','2024-12-31','2025-01-02','',''),/^# Annual review/);
});
