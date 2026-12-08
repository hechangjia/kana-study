import type {State,Task} from './model.ts';
export interface Score {mode:'read'|'listen';total:number;correct:number;helped:number;skipped:number}
export interface Practice extends Score {id:string;at:number}
export const validId=(x:unknown):x is string=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
export function validScore(x:unknown):x is Score {
 if(!x||typeof x!=='object')return false;
 const s=x as Score;
 return (s.mode==='read'||s.mode==='listen')&&[s.total,s.correct,s.helped,s.skipped].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)&&s.total>0&&s.total===s.correct+s.helped+s.skipped;
}
export function validPractice(x:unknown):x is Practice {
 const r=x as Practice;return validScore(r)&&Object.keys(r).length===7&&validId(r.id)&&Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=253402300799999;
}
export function attachPractice(s:State,target:Pick<Task,'id'|'day'|'planId'>,id:string,score:Score,at:number){
 const task=s.tasks.find(t=>t.id===target.id&&t.day===target.day&&t.planId===target.planId);
 if(!task)throw Error('关联任务已移动或删除，未写入其他任务。');
 const {mode,total,correct,helped,skipped}=score;
 const result={id,at,mode,total,correct,helped,skipped};if(!validPractice(result))throw Error('练习数据无效。');
 for(const t of s.tasks){const prior=t.practice?.find(p=>p.id===id);if(!prior)continue;
  if(t===task&&prior.mode===mode&&prior.total===total&&prior.correct===correct&&prior.skipped===skipped&&prior.helped===helped)return 'duplicate';
  throw Error('练习记录冲突，未覆盖原记录。');}
 (task.practice??=[]).push(result);return 'saved';
}
