import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
// Production CSS is bundled by Vite. Node only needs the data functions.
registerHooks({load(url, context, next){return url.endsWith('/analytics.css') ? {format:'module', source:'', shortCircuit:true} : next(url,context)}});
const {buildIndex, summarize, periodBounds, streaks, trendBuckets, heatLevel, localField, readIntervals} = await import('../src/analytics.ts');
const minute = 60000;
const ts = (str:string) => new Date(str).getTime();
const session = (id:string,planId:string,catId:string,intervals:[number,number][]) => ({id,planId,catId,name:id,taskId:null,intervals});
const task = (id:string,planId:string,catId:string,minutes:number,done:boolean) => ({id,name:id,planId,catId,minutes,done,day:'2026-01-01',notes:'',subs:[]});
const a = ts('2025-12-31T23:55'), b=ts('2026-01-01T00:05'), c=ts('2026-01-01T00:30');
const fixture = () => ({sessions:[session('study','p','c',[[a,b],[c,c+2*minute]]),session('other','q','c',[[c,c+50*minute]]),session('else','p','d',[[c,c+60*minute]])],tasks:[task('one','p','c',20,true),task('two','p','c',5,false),task('three','q','c',40,true)]});
test('calendar periods anchor in local time and respect week start',()=>{
  assert.deepEqual(periodBounds('week','2026-01-04',1),['2025-12-29','2026-01-04']);
  assert.deepEqual(periodBounds('week','2026-01-04',0),['2026-01-04','2026-01-10']);
  assert.deepEqual(periodBounds('month','2024-02-10',0),['2024-02-01','2024-02-29']);
  assert.deepEqual(periodBounds('year','2026-12-31',0),['2026-01-01','2026-12-31']);
});
test('plan and category intersect; pauses excluded, midnight split, checkbox independent',()=>{
  const state=fixture(), ix=buildIndex(state,'p','c');
  const sum=summarize(ix,'2026-01-01','2026-01-01');
  assert.deepEqual([sum.actual,sum.planned,sum.done,sum.count],[7*minute,25*minute,1,2]);
  assert.equal(ix.get('2026-01-01')?.sessions.length,1);
  assert.equal(summarize(ix).actual,12*minute);
  state.sessions[0].intervals.pop(); assert.equal(summarize(buildIndex(state,'p','c')).actual,10*minute);
  state.sessions.shift(); assert.equal(summarize(buildIndex(state,'p','c')).actual,0);
});
test('streaks include yesterday, exclude tomorrow and days with tasks alone',()=>{
  const state=fixture(); const ix=buildIndex(state,'p','c');
  assert.deepEqual(streaks(ix,'2026-01-02'),{current:2,longest:2});
  assert.deepEqual(streaks(ix,'2026-01-03'),{current:0,longest:2});
  assert.deepEqual(streaks(ix,'2025-12-31'),{current:1,longest:1});
  assert.equal(heatLevel(0,[30,60,120]),0); assert.equal(heatLevel(30*minute,[30,60,120]),1); assert.equal(heatLevel(120*minute+1,[30,60,120]),4);
});
test('history groups dates across year boundary and supplies empty buckets',()=>{
  const ix=buildIndex(fixture(),'p','c');
  for(const [unit,n] of [['day',3],['week',2],['month',2]] as const){
    const buckets=trendBuckets(ix,'2026-01-02',unit,1,n); assert.equal(buckets.length,n);
    assert.equal(buckets.reduce((a,b)=>a+b.actual,0),12*minute); assert.equal(buckets.reduce((a,b)=>a+b.planned,0),25*minute);
  }
});
test('manual edits round-trip every paused segment with millisecond precision',()=>{
  const intervals:[number,number][]=[[a+123,b+456],[c,c+minute]];
  const fields=intervals.map(([s,e])=>[localField(s),localField(e)] as [string,string]);
  assert.deepEqual(readIntervals(fields,intervals),intervals);
  assert.throws(()=>readIntervals([[localField(a),localField(c)],[localField(b),localField(c+minute)]]));
  assert.throws(()=>readIntervals([[localField(b),localField(a)]]));
  assert.throws(()=>readIntervals([['2026-02-30T10:00',localField(c)]]));
});

test('DST transition days use elapsed time, and editing preserves the later repeated hour',()=>{
  const prior = process.env.TZ; process.env.TZ='America/New_York';
  try {
    const start=ts('2024-03-09T23:30:00-05:00'), end=ts('2024-03-11T00:30:00-04:00');
    const ix=buildIndex({tasks:[],sessions:[session('dst','p','c',[[start,end]])]});
    assert.equal(ix.get('2024-03-10')?.actual,23*60*minute);
    const fold:[number,number]=[ts('2024-11-03T01:15:00-05:00'),ts('2024-11-03T01:45:00-05:00')];
    assert.deepEqual(readIntervals([[localField(fold[0]),localField(fold[1])]],[fold]),[fold]);
    assert.throws(()=>readIntervals([['2024-03-10T02:15','2024-03-10T03:15']]));
  } finally {if(prior===undefined) delete process.env.TZ;else process.env.TZ=prior;}
});
