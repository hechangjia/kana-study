import {begin,dayKey,type State,type Session} from './model.ts';
export function latestSession(s:State){return s.sessions.filter(r=>r.planId===s.prefs.planId).reduce<Session|undefined>((last,r)=>(r.intervals.at(-1)?.[1]??0)>(last?.intervals.at(-1)?.[1]??-1)?r:last,undefined)}
export function continueFrom(s:State,id:string,day:string,limit:number|null,now:number){const r=s.sessions.find(x=>x.id===id&&x.planId===s.prefs.planId);if(!r||s.active||day!==dayKey(now))return;const old=s.tasks.find(t=>t.id===r.taskId);const matches=s.tasks.filter(t=>t.day===day&&!t.done&&t.planId===r.planId&&t.catId===r.catId&&t.name===(old?.name??r.name));const task=matches.find(t=>t.id===r.taskId)??(matches.length===1?matches[0]:undefined);begin(s,task?.id??null,limit,now);const t=s.active as State['active'];if(t&&!task){t.name=r.name;t.catId=r.catId}}
export interface Slice {start:number;end:number;name:string;catId:string;sessionId:string}
export function weekRhythm(s:State,day:string,plan:string,cat:string){
  const lastDay=new Date(day+'T00:00:00');
  const days=Array.from({length:7},(_,i)=>{
    const date=new Date(lastDay);date.setDate(date.getDate()-6+i);const start=+date;date.setDate(date.getDate()+1);
    return {day:dayKey(start),start,end:+date,active:0,pauses:0,longest:0,completed:0,segments:[] as Slice[],pauseSegments:[] as Slice[]};
  });
  for(const r of s.sessions){
    if((plan&&r.planId!==plan)||(cat&&r.catId!==cat)||!r.intervals.length)continue;
    const last=r.intervals.at(-1)![1];if(last<=days[0].start||r.intervals[0][0]>=days[6].end)continue;
    const total=r.intervals.reduce((n,[a,b])=>n+b-a,0);
    for(const d of days){
      const clip=(a:number,b:number):Slice|null=>{const start=Math.max(a,d.start),end=Math.min(b,d.end);return end>start?{start,end,name:r.name,catId:r.catId,sessionId:r.id}:null};
      let previous:number|undefined;
      for(const [a,b] of r.intervals){
        const block=clip(a,b);
        if(block){d.active+=block.end-block.start;d.longest=Math.max(d.longest,block.end-block.start);d.segments.push(block)}
        if(previous!==undefined&&r.goalMs!==undefined){const gap=clip(previous,a);if(gap){d.pauses+=gap.end-gap.start;d.pauseSegments.push(gap)}}
        previous=b;
      }
      if(r.goalMs&&total>=r.goalMs&&last>d.start&&last<=d.end)d.completed++;
    }
  }
  for(const d of days){d.segments.sort((a,b)=>a.start-b.start);d.pauseSegments.sort((a,b)=>a.start-b.start)}
  return days;
}
