// Production bundle, two disposable desktop profiles; no Worker or personal profile required.
import {chromium,firefox} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const url=process.env.SPACE_URL??'http://127.0.0.1:4328/space/';
if(!['localhost','127.0.0.1'].includes(new URL(url).hostname))throw Error('Use a local Pages build');
const fixed=+new Date(2026,11,9,10), journal='恢复验收：昨日的复习内容。';
const nav=(p,key)=>p.locator(`nav [href="#${key}"]`).click();
const timer=(p,key)=>p.locator(`#timer [data-tm-key=${key}]`);
async function open(b){const c=await b.newContext();await c.addInitScript(t=>{Date.now=()=>t+Number(localStorage.getItem('test.elapsed')||0)},fixed);const p=await c.newPage();p.setDefaultTimeout(6500);await p.goto(url);return p}
const advance=(p,n)=>p.evaluate(n=>localStorage.setItem('test.elapsed',String(n)),n);
async function bytes(download){return readFile(await (await download).path())}
async function backup(p){await nav(p,'settings');const file=p.waitForEvent('download');await p.getByRole('button',{name:'下载 JSON 备份'}).click();return bytes(file)}
async function put(p,buffer){await p.locator('input[accept*=json]').setInputFiles({name:'study.json',mimeType:'application/json',buffer})}
let rest,active;const ch=await chromium.launch({channel:'chrome'});
try{const p=await open(ch);await nav(p,'journal');await p.locator('textarea').fill(journal);await p.locator('textarea').blur();await p.getByText('已保存',{exact:true}).waitFor();await nav(p,'today');await timer(p,'pomodoro').click();await timer(p,'studyMin').fill('1');await timer(p,'restMin').fill('5');await timer(p,'start').click();await timer(p,'pause').waitFor();await advance(p,60000);await timer(p,'takeBreak').click();await p.getByText('休息中 · 不计学习时长',{exact:true}).waitFor();rest=await backup(p);await nav(p,'today');await timer(p,'nextRound').click();await timer(p,'pause').waitFor();await advance(p,80000);active=await backup(p);assert.equal(JSON.parse(active).active.since,null)}finally{await ch.close()}
const ff=await firefox.launch();try{const p=await open(ff);await advance(p,80000);const original=await backup(p);
  async function restore(buffer){let message;const old=p.waitForEvent('download');p.once('dialog',async d=>{message=d.message();await d.accept()});await put(p,buffer);await p.getByText(/旧数据已请求下载/).waitFor();const before=JSON.parse(await bytes(old));assert.deepEqual(JSON.parse(await backup(p)),JSON.parse(buffer));return {before,message}}
  const r=await restore(rest);assert.deepEqual(r.before,JSON.parse(original));await nav(p,'today');await p.getByText('休息中 · 不计学习时长',{exact:true}).waitFor();await nav(p,'history');assert.equal(await p.locator('[data-metric=rounds] td').first().innerText(),'1');await nav(p,'journal');assert.equal(await p.locator('textarea').inputValue(),journal);await nav(p,'settings');
  const a=await restore(active);assert.deepEqual(a.before,JSON.parse(rest));await p.reload();await nav(p,'today');await timer(p,'resume').waitFor();await advance(p,864000);const last=JSON.parse(await backup(p));assert.deepEqual(last,JSON.parse(active));assert.equal(last.sessions.length,1);assert.equal(last.active.intervals[0][1]-last.active.intervals[0][0],20000);assert.match(r.message,/1 篇日志/);assert.match(a.message,/1 篇日志/);assert.match(r.message,/休息按原开始时间/);assert.match(a.message,/不补算离开时间/);
  await put(p,Buffer.from('{"version":3}'));await p.getByText(/v1\/v2\/v3/).waitFor();assert.deepEqual(JSON.parse(await backup(p)),last);console.log('PASS Chrome → Firefox: round, break, journal, paused 20s, previous-state downloads, invalid restore rejected');
}finally{await ff.close()}
