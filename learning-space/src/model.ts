import type {Practice} from './practice-data.ts';
export interface Plan {id:string;name:string}
export interface Category extends Plan {color:string}
export interface Template extends Plan {planId:string; catId:string;minutes:number;weekdays:number[]}
export interface Task extends Omit<Template,'weekdays'> {practice?:Practice[];resourceIds?:string[];day:string;done:boolean;notes:string;subs:{name:string;done:boolean}[]}
export type Interval=[number,number];
export interface Session extends Plan {restMinutes?:number;restAt?:number;restClosed?:true;goalMs?:number;nextStep?:string;planId:string;catId:string;taskId:string|null;intervals:Interval[]}
export interface Timer extends Session {since:number|null;limitMs:number|null}
export interface Preferences {planId:string;theme:'system'|'light'|'dark';lang:'zh'|'en'|'ja';goal:number;thresholds:[number,number,number];heatColor:string;weekStart:0|1;clock12:boolean;sound:boolean;notify:boolean}
export interface Resource {id:string;title:string;url:string;type:string;notes:string;tags:string[];planId:string;progress:number;favorite:boolean}
export interface JournalEntry {day:string;body:string;tags:string[]}
export interface DashboardLayout {order:string[];hidden:string[];density:'comfortable'|'compact';home:string;restDays:number[]}
export const defaultLayout=():DashboardLayout=>({order:['metrics','resume','timer','tasks','charts'],hidden:[],density:'comfortable',home:'today',restDays:[]});
export interface State {version:3;resources:Resource[];journal:JournalEntry[];layout:DashboardLayout;plans:Plan[];categories:Category[];templates:Template[];tasks:Task[];sessions:Session[];active:Timer|null;materialized:string[];prefs:Preferences}
export interface Context {state:State;day:string;mutate:(fn:(s:State)=>void,reason?:'import'|'reset'|'restore')=>Promise<void>;startTask:(id:string,short?:boolean)=>void}
export function initial():State {
 const names=['GENKI 教材','跟读练习','沉浸输入','阅读'], colors=['#819cc3','#76a691','#d2aa69','#ad96c3'];
 return {version:3,resources:[],journal:[],layout:defaultLayout(),plans:[{id:'jp',name:'日语学习'}],categories:[...names.map((name,i)=>({id:'c'+i,name,color:colors[i]})),{id:'free',name:'自由学习',color:'#88949b'}],templates:names.map((name,i)=>({id:'tpl'+i,name,planId:'jp',catId:'c'+i,minutes:[30,15,60,15][i],weekdays:[0,1,2,3,4,5,6]})),tasks:[],sessions:[],active:null,materialized:[],prefs:{planId:'jp',theme:'system',lang:'zh',goal:120,thresholds:[30,60,120],heatColor:'#43856f',weekStart:1,clock12:false,sound:true,notify:false}};
}
export function dayKey(t:number):string {const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
export function seedDay(s:State,day:string){const planId=s.prefs.planId,key=planId+':'+day;if(s.materialized.includes(key))return;const weekday=new Date(day+'T12:00:00').getDay();if(s.layout.restDays.includes(weekday)){s.materialized.push(key);return}for(const t of s.templates.filter(t=>t.planId===planId&&t.weekdays.includes(weekday))){s.tasks.push({id:crypto.randomUUID(),planId,catId:t.catId,name:t.name,minutes:t.minutes,day,done:false,notes:'',subs:[]})}s.materialized.push(key)}
export function splitDays(intervals:Interval[]):Map<string,number>{const out=new Map<string,number>();for(const [a,b] of intervals){let at=a;while(at<b){const next=new Date(at);next.setHours(24,0,0,0);const stop=Math.min(b,next.getTime());if(!(stop>at))break; const k=dayKey(at);out.set(k,(out.get(k)??0)+stop-at);at=stop}}return out}
export const duration=(list:Interval[])=>list.reduce((n,[a,b])=>n+b-a,0);
export function begin(s:State,taskId:string|null,limitMs:number|null,now:number,restMinutes?:number){if(s.active)return;const t=s.tasks.find(x=>x.id===taskId);if(taskId&&!t)return;if(limitMs!==null&&!(Number.isFinite(limitMs)&&limitMs>0))return;if(restMinutes!==undefined&&(!Number.isInteger(restMinutes)||restMinutes<1||restMinutes>1440||limitMs===null))return;const prior=s.sessions.at(-1);if(prior?.restMinutes)prior.restClosed=true;s.active={...(restMinutes===undefined?{}:{restMinutes}),id:crypto.randomUUID(),planId:t?.planId??s.prefs.planId,catId:t?.catId??'free',taskId,name:t?.name??'自由学习',intervals:[],since:now,limitMs}}
export function elapsed(t:Timer,now:number){return Math.min(t.limitMs??Infinity,duration(t.intervals)+(t.since===null?0:Math.max(0,now-t.since)))}
export function pause(s:State,id:string,now:number){const t=s.active;if(!t||t.id!==id||t.since===null)return;const add=elapsed(t,now)-duration(t.intervals);if(add>0)t.intervals.push([t.since,t.since+add]);t.since=null}
export function resume(s:State,id:string,now:number){const t=s.active;if(!t||t.id!==id||t.since!==null||elapsed(t,now)>=(t.limitMs??Infinity))return;t.since=Math.max(now,t.intervals.at(-1)?.[1]??0)}
export function finish(s:State,id:string,now:number):boolean{if(s.active?.id!==id)return false;pause(s,id,now);const {since,limitMs,...entry}=s.active;entry.goalMs=limitMs??0;if(duration(entry.intervals)!==limitMs)delete entry.restMinutes;if(entry.intervals.length&&!s.sessions.some(x=>x.id===id))s.sessions.push(entry);s.active=null;return true}
