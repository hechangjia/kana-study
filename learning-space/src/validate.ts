import {validPractice} from './practice-data.ts';
import {safeResourceUrl} from './library-data.ts';
import { defaultLayout, pause, type Preferences, type State } from './model.ts';

type Row = Record<string, unknown>;
// A v1 backup has only known own fields; never copy arbitrary JSON keys into live state.
function fields(v: unknown, keys: string): v is Row {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const expected = keys.split(' ');
  return Object.keys(v).length === expected.length && expected.every(k => Object.hasOwn(v, k));
}
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const color = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const integer = (v: unknown, lo: number, hi = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;
const flag = (v: unknown) => typeof v === 'boolean';
function day(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function list(v: unknown, check: (item: unknown) => boolean): boolean {
  if (!Array.isArray(v)) return false;
  for (const item of v) if (!check(item)) return false;
  return true;
}
function identified(v: unknown, keys: string, check: (row: Row) => boolean, ids = new Set<string>()): boolean {
  return list(v, row => {
    if (!fields(row, keys) || !text(row.id) || !text(row.name) || ids.has(row.id) || !check(row)) return false;
    ids.add(row.id);
    return true;
  });
}
export function validPreferences(v: unknown, planIds: Set<string>): v is Preferences {
  return fields(v, 'planId theme lang goal thresholds heatColor weekStart clock12 sound notify') &&
    text(v.planId) && planIds.has(v.planId) && ['system', 'light', 'dark'].some(x => x === v.theme) &&
    ['zh', 'en', 'ja'].some(x => x === v.lang) && integer(v.goal, 1, 1440) &&
    Array.isArray(v.thresholds) && v.thresholds.length === 3 && list(v.thresholds, n => integer(n, 1, 1440)) &&
    v.thresholds[0] < v.thresholds[1] && v.thresholds[1] < v.thresholds[2] && color(v.heatColor) &&
    integer(v.weekStart, 0, 1) && flag(v.clock12) && flag(v.sound) && flag(v.notify);
}
const stamp = (v: unknown): v is number => integer(v, 0, 253402300799999); // Through year 9999.
function spans(v: unknown): v is [number, number][] {
  let end = 0;
  return list(v, p => {
    if (!Array.isArray(p) || p.length !== 2 || !stamp(p[0]) || !stamp(p[1]) || p[0] < end || p[1] <= p[0]) return false;
    end = p[1];
    return true;
  });
}
export function validState(v: unknown): v is State {
  if (!fields(v, 'version plans categories templates tasks sessions active materialized prefs resources journal layout') || v.version !== 3) return false;
  const plans = new Set<string>(), cats = new Set<string>(), tasks = new Set<string>(), sessions = new Set<string>();
  const refs = (r: Row) => text(r.planId) && plans.has(r.planId) && text(r.catId) && cats.has(r.catId);
  const planned = (r: Row) => refs(r) && integer(r.minutes, 1, 1440);
  if (!identified(v.plans, 'id name', () => true, plans) || !identified(v.categories, 'id name color', r => color(r.color), cats) ||
      !cats.has('free') || !validPreferences(v.prefs, plans)) return false;
  if (!identified(v.templates, 'id name planId catId minutes weekdays', r => planned(r) && Array.isArray(r.weekdays) &&
      list(r.weekdays, n => integer(n, 0, 6)) && new Set(r.weekdays).size === r.weekdays.length)) return false;
  const res=new Map<string,string>(),dates=new Set<string>();
  const strings=(x:unknown,max:number,len:number)=>Array.isArray(x)&&x.length<=max&&new Set(x).size===x.length&&x.every(n=>text(n)&&n.length<=len);
  if (!list(v.resources,r=>{if(!fields(r,'id title url type notes tags planId progress favorite')||!text(r.id)||res.has(r.id)||!text(r.planId)||!plans.has(r.planId)||!text(r.title)||r.title.length>300||typeof r.url!=='string'||r.url.length>4000||!['book','textbook','audiobook','podcast','anime','manga','video','website','github','other'].includes(String(r.type))||typeof r.notes!=='string'||r.notes.length>12000||!strings(r.tags,40,100)||!integer(r.progress,0,100)||!flag(r.favorite))return false;
    if(safeResourceUrl(r.url)===null)return false;res.set(r.id,r.planId);return true}))return false;
  if(!list(v.journal,j=>{if(!fields(j,'day body tags')||!text(j.day)||!day(j.day)||dates.has(j.day)||typeof j.body!=='string'||!strings(j.tags,40,100))return false;dates.add(j.day);return true}))return false;
  const layout=v.layout, keys=defaultLayout().order;
  if(!fields(layout,'order hidden density home restDays')||!Array.isArray(layout.order)||layout.order.length!==keys.length||new Set(layout.order).size!==keys.length||!layout.order.every(x=>keys.includes(x))||!Array.isArray(layout.hidden)||new Set(layout.hidden).size!==layout.hidden.length||!layout.hidden.every(x=>keys.includes(x))||!['compact','comfortable'].includes(String(layout.density))||!['today','plans','history','journal','settings','library'].includes(String(layout.home))||!Array.isArray(layout.restDays)||!layout.restDays.every(n=>integer(n,0,6))||new Set(layout.restDays).size!==layout.restDays.length)return false;
  const rounds=new Set<string>();
  if (!list(v.tasks,row=>{if(!row||typeof row!=='object')return false;const {resourceIds,practice,...r}=row as Row;
    if(practice!==undefined&&!list(practice,p=>{if(!validPractice(p)||rounds.has(p.id))return false;rounds.add(p.id);return true}))return false;
    return (resourceIds===undefined||(Array.isArray(resourceIds)&&new Set(resourceIds).size===resourceIds.length&&resourceIds.every(id=>text(id)&&res.get(id)===r.planId))) && identified([r], 'id name planId catId minutes day done notes subs', r => planned(r) && day(r.day) && flag(r.done) && typeof r.notes === 'string' && list(r.subs, sub => fields(sub, 'name done') && text(sub.name) && flag(sub.done)), tasks)}))return false;
  const session = (r: Row) => refs(r) && (r.taskId === null || (text(r.taskId) && tasks.has(r.taskId))) && spans(r.intervals);
  const base = 'id name planId catId taskId intervals';
  if (!list(v.sessions, row => {
    if (!row || typeof row !== 'object') return false;
    const {goalMs,nextStep,restMinutes,restClosed,restAt,...required}=row as Row;
    return (restMinutes===undefined?restClosed===undefined&&restAt===undefined:integer(restMinutes,1,1440)&&integer(goalMs,1)&&spans(required.intervals)&&(required.intervals as [number,number][]).reduce((n,[a,b])=>n+b-a,0)===goalMs&&(restAt===undefined||stamp(restAt))&&(restClosed===undefined||restClosed===true)) && (goalMs===undefined||integer(goalMs,0)) && (nextStep===undefined||(typeof nextStep==='string'&&nextStep.length<=300)) &&
      identified([required],base,r=>session(r)&&(r.intervals as unknown[]).length>0,sessions);
  })) return false;
  if (v.active !== null) {
    const t = v.active as Row;
    if (!t || typeof t!=='object' || Array.isArray(t))return false;
    const {restMinutes,...core}=t as Row;
    if ((restMinutes!==undefined&&(!integer(restMinutes,1,1440)||core.limitMs===null))||!fields(core, base + ' since limitMs') || !text(t.id) || sessions.has(t.id) || !text(t.name) || !session(t)) return false;
    const intervals = t.intervals as [number, number][];
    if (!(t.since === null || (stamp(t.since) && t.since >= (intervals.at(-1)?.[1] ?? 0)))) return false;
    if (!(t.limitMs === null || (integer(t.limitMs, 1) && intervals.reduce((sum,[a,b]) => sum + b-a, 0) <= t.limitMs))) return false;
  }
  if (!Array.isArray(v.materialized) || new Set(v.materialized).size !== v.materialized.length) return false;
  return list(v.materialized, key => typeof key === 'string' && key.at(-11) === ':' &&
    plans.has(key.slice(0,-11)) && day(key.slice(-10)));
}

/** Capture the open segment at export time, not when the backup is eventually opened. */
export function backupJSON(state: State, now = Date.now()): string {
  const copy = structuredClone(state);
  if (copy.active) pause(copy, copy.active.id, now);
  return JSON.stringify(copy, null, 2);
}
export function migrate(v:unknown):State {
  const legacy=fields(v,'version plans categories templates tasks sessions active materialized prefs')&&v.version===1?{...v,version:2,resources:[],journal:[],layout:defaultLayout()}:v;
  const candidate=fields(legacy,'version plans categories templates tasks sessions active materialized prefs resources journal layout')&&legacy.version===2?{...legacy,version:3}:legacy;
  if(!validState(candidate))throw Error('无法识别或校验学习空间数据；原记录未改动。');
  return structuredClone(candidate);
}
export function parseBackup(source: string): State {
  const data = migrate(JSON.parse(source.replace(/^\uFEFF/, '')));
  // Older/external backups can have an open interval with no trusted export timestamp.
  if (data.active) data.active.since = null;
  return data;
}
function csvCell(value: string): string {
  const unsafe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[ \u00a0]*[\r\n\t]/u.test(value);
  return '"' + (unsafe ? "'" : '') + value.replaceAll('"', '""') + '"';
}
/** One row per completed interval: pauses are excluded, and timestamps carry an explicit zone. */
export function sessionsCSV(state: State): string {
  const plans = new Map(state.plans.map(r => [r.id, r.name]));
  const cats = new Map(state.categories.map(r => [r.id, r.name]));
  const rows = [['会话 ID','学习计划','学习类别','学习内容','任务 ID','开始时间（UTC）','结束时间（UTC）','时长（秒）']];
  for (const s of state.sessions) for (const [a,b] of s.intervals) {
    rows.push([s.id, plans.get(s.planId) ?? s.planId, cats.get(s.catId) ?? s.catId, s.name, s.taskId ?? '',
      new Date(a).toISOString(), new Date(b).toISOString(), String((b-a)/1000)]);
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
