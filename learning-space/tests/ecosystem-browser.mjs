import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base=process.env.SPACE_URL||'http://127.0.0.1:4319/space/';
const engines=process.env.ENGINES?.split(',')||['chrome','firefox'];
let backup;
for(const engine of engines){
 const b=await (engine==='firefox'?firefox:chromium).launch(engine==='firefox'?{}:{channel:'chrome'});
 try{const c=await b.newContext({viewport:engine==='firefox'?{width:390,height:844}:{width:1280,height:800},colorScheme:engine==='firefox'?'dark':'light'}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(8000);
 const exported=async()=>{await p.locator('nav [href="#settings"]').click();const event=p.waitForEvent('download');await p.getByRole('button',{name:'下载 JSON 备份'}).click();return JSON.parse(await readFile(await(await event).path(),'utf8'))};
 await p.goto(base);await p.locator('#tasks button').first().waitFor();
 if(backup){await p.locator('nav [href="#settings"]').click();p.once('dialog',d=>d.accept());await p.locator('input[accept*=json]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await p.getByText(/旧数据已请求下载/).waitFor();assert.deepEqual(await exported(),backup);await p.locator('nav [href="#today"]').click();}
 const row=p.locator('#tasks li[data-id]').first();const launch=async()=>{if(!await row.locator('.lt-detail').evaluate(e=>e.open))await row.locator('.lt-detail > summary').click();await row.getByRole('button',{name:'练习假名'}).click();await p.locator('#linked-round').waitFor()};
 await p.locator('#timer [data-tm-key=stopwatch]').click();await p.locator('#timer [data-tm-key=start]').click();await p.locator('#timer [data-tm-key=pause]').waitFor();const before=await exported();await p.locator('nav [href="#today"]').click();
 await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);await c.setOffline(true);await launch();assert.ok(await p.locator('#attach-round').isDisabled());await p.locator('#after-correct-audio').uncheck();const answer=await p.evaluate(()=>KanaDrill.answers(KANA_DATA.characters.find(x=>x.char===document.querySelector('#question').textContent))[0]);await p.locator('#answer').fill(answer);await p.waitForFunction(()=>document.querySelector('#stat-correct').textContent==='1');await p.reload();assert.equal(await p.locator('#stat-correct').innerText(),'1');await p.locator('#skip-question').click();await p.locator('#attach-round').click();await p.getByText(/成绩已附回/).waitFor();await p.locator('#timer [data-tm-key=pause]').waitFor();const timerId=before.active.id;await p.locator('#timer [data-tm-key=finish]').click();await p.waitForFunction(()=>!document.querySelector('#timer [data-tm-key=finish]'));let data=await exported();const r=data.tasks[0].practice.at(-1);assert.deepEqual([r.total,r.correct,r.helped,r.skipped],[2,1,0,1]);assert.equal(data.tasks[0].done,false);assert.equal(data.sessions.length,before.sessions.length+1);assert.equal(data.sessions.at(-1).id,timerId);
 await p.locator('nav [href="#today"]').click();await launch();await p.locator('#skip-question').click();await p.locator('#discard-round').click();assert.deepEqual(await exported(),data);
 await p.locator('nav [href="#history"]').click();const md=p.waitForEvent('download');await p.locator('[data-export-review]').click();const report=await readFile(await(await md).path(),'utf8');assert.match(report,/独立答对/);assert.match(report,/GENKI/);assert.match(report,/实际学习/);assert.deepEqual(errors,[]);backup=data;
 console.log('PASS',engine,'offline linked drill, answer + skip, refresh, optional save, live timer, JSON transfer and Markdown review');
 }finally{await b.close()}
}
