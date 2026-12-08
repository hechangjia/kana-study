import {dayKey, splitDays, type State} from './model.ts';

type Session = State['sessions'][number];
type Task = State['tasks'][number];
export type Period = 'day' | 'week' | 'month' | 'year' | 'all';
export const MIN = 60000;
export const noon = (day: string) => new Date(`${day}T12:00:00`);
export const shift = (day: string, days: number) => { const d = noon(day); d.setDate(d.getDate() + days); return dayKey(+d); };
export function periodBounds(period: Period, day: string, weekStart: number): [string,string] {
  const d = noon(day), y = day.slice(0,4), m = day.slice(0,7);
  switch (period) {
    case 'week': { const start = shift(day,-((d.getDay()-weekStart+7)%7)); return [start,shift(start,6)]; }
    case 'month': d.setMonth(d.getMonth()+1,0); return [`${m}-01`,dayKey(+d)];
    case 'year': return [`${y}-01-01`,`${y}-12-31`];
    case 'all': return ['','\uffff'];
    default: return [day,day];
  }
}
type Totals = { actual:number; planned:number; count:number; done:number };
const zero = ():Totals => ({actual:0,planned:0,count:0,done:0});
type Daily = Totals & { cats:Map<string,Totals>; tasks:Task[]; sessions:{record:Session;ms:number}[] };
export type Index = Map<string,Daily>;
function entry<K,V>(map: Map<K,V>, key:K, create:()=>V):V {
  const known=map.get(key); if(known !== undefined) return known;
  const v=create(); map.set(key,v); return v;
}
export function buildIndex(state: Pick<State,'sessions'|'tasks'>, plan='', cat=''):Index {
  const ix:Index = new Map();
  const daily = (day:string) => entry(ix,day,():Daily=>({...zero(),cats:new Map(),tasks:[],sessions:[]}));
  const includes = (r:Task|Session) => (!plan || plan===r.planId) && (!cat || cat===r.catId);
  for(const t of state.tasks) if(includes(t)) {
    const d=daily(t.day); d.tasks.push(t);
    for(const v of [d,entry(d.cats,t.catId,zero)]) {v.planned+=t.minutes*MIN; v.count++; if(t.done) v.done++;}
  }
  for(const s of state.sessions) if(includes(s)) for(const [day,ms] of splitDays(s.intervals)) if(ms>0) {
    const d=daily(day); d.sessions.push({record:s,ms}); d.actual+=ms; entry(d.cats,s.catId,zero).actual+=ms;
  }
  return ix;
}
function accumulate(a:Totals,b:Totals){a.actual+=b.actual;a.planned+=b.planned;a.count+=b.count;a.done+=b.done;}
export function summarize(ix:Index,start='',end='\uffff') {
  const sum={...zero(),cats:new Map<string,Totals>(),active:0};
  for(const [key,d] of ix) if(key>=start && key<=end) {
    accumulate(sum,d); if(d.actual>0) sum.active++;
    for(const [id,v] of d.cats) accumulate(entry(sum.cats,id,zero),v);
  }
  return sum;
}
