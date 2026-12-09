// Run with node --test tests/timer-ui.test.mjs (Playwright + Chrome required).
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', {paths: [fileURLToPath(new URL('..', import.meta.url)), process.env.CODEX_MCP_NODE_PATH].filter(Boolean)}));
let browser, assets;
before(async () => {
  const result = await build({absWorkingDir:fileURLToPath(new URL('..',import.meta.url)),stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
    import {renderTimer,tickTimer,startTask} from './src/timer'; import {initial,seedDay} from './src/model';
    const day='2026-12-08'; const db=JSON.parse(sessionStorage.db || 'null') || initial(); seedDay(db,day); db.prefs.lang='en';db.prefs.sound=false;db.prefs.notify=true;
    db.tasks[0].name='<img src=x onerror=alert(1)>';
    let now=Number(sessionStorage.now || 1800000000000); Date.now=()=>now;
    let notes=0,writes=0;window.Notification=class { static permission='granted'; constructor(){notes++} };
    const ctx={day,state:structuredClone(db),mutate:async fn=>{await Promise.resolve();writes++;fn(db);sessionStorage.db=JSON.stringify(db);ctx.state=structuredClone(db);render()},startTask:id=>startTask(ctx,id)};
    const render=()=>renderTimer(document.querySelector('main'),ctx);render();
    window.ui={db,ctx,render,tick:()=>tickTimer(ctx),start:()=>startTask(ctx,db.tasks[0].id),advance:ms=>{now+=ms;sessionStorage.now=now;tickTimer(ctx)},notes:()=>notes,writes:()=>writes};`},bundle:true,outdir:'timer-ui-test',write:false});
  assets=result.outputFiles; browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome'});
});
after(async()=>browser?.close());
async function pageFor(t) {
  const page=await browser.newPage(); t.after(()=>page.close());
  await page.route('http://localhost/**',route=>{const ext=new URL(route.request().url()).pathname.split('.').pop();const asset=assets.find(f=>f.path.endsWith('.'+ext));return route.fulfill(asset?{body:asset.text,contentType:ext==='css'?'text/css':'text/javascript'}:{body:'<!doctype html><meta charset=utf-8><main></main><link rel=stylesheet href=/timer.css><script type=module src=/timer.js></script>',contentType:'text/html'})});
  await page.goto('http://localhost/');await page.waitForFunction(()=>!!window.ui);return page;
}
test('late countdown commits its deadline and alerts once, including after reload',async t=>{
  const p=await pageFor(t);await p.evaluate(()=>ui.start());await p.evaluate(()=>{ui.advance(80*60000);ui.tick()});
  assert.deepEqual(await p.evaluate(()=>[ui.db.active,ui.db.sessions.length,ui.db.sessions[0].intervals[0][1]-ui.db.sessions[0].intervals[0][0],ui.notes(),ui.db.tasks[0].done]),[null,1,30*60000,1,false]);
  await p.reload();await p.evaluate(()=>ui.tick());assert.deepEqual(await p.evaluate(()=>[ui.db.sessions.length,ui.notes()]),[1,0]);
});
test('an old deadline cannot finish a countdown extended by a different tab',async t=>{
  const p=await pageFor(t);await p.evaluate(()=>ui.start());await p.evaluate(()=>{ui.db.active.limitMs+=60000;ui.advance(30*60000)});
  assert.deepEqual(await p.evaluate(()=>[ui.db.sessions.length,!!ui.db.active,ui.notes()]),[0,true,0]);
});
test('focus survives replacement of the app root; pause survives reload; stale finish leaves replacement intact',async t=>{
  const p=await pageFor(t);await p.evaluate(()=>ui.start());await p.getByRole('button',{name:'Focus mode',exact:true}).click();
  assert.equal(await p.evaluate(()=>{const d=document.querySelector('dialog[open]');document.querySelector('main').replaceWith(document.createElement('main'));ui.render();return !!d && d===document.querySelector('dialog[open]') && !d.querySelector('img')}),true);
  await p.evaluate(()=>ui.advance(4500));await p.getByRole('dialog').getByRole('button',{name:'Pause',exact:true}).click();await p.keyboard.press('Escape');
  await p.reload();await p.evaluate(()=>ui.advance(500000));assert.deepEqual(await p.evaluate(()=>[ui.db.active.since,ui.db.active.intervals[0][1]-ui.db.active.intervals[0][0]]),[null,4500]);
  await p.evaluate(()=>{ui.db.active.id='replacement'});await p.getByRole('button',{name:'Finish',exact:true}).click();assert.equal(await p.evaluate(()=>ui.db.active.id),'replacement');
});
test('custom draft, input focus and timer nodes survive unrelated updates and ticks',async t=>{
  const p=await pageFor(t);await p.getByRole('button',{name:'Countdown',exact:true}).click();
  const input=p.getByRole('spinbutton');await input.fill('7');
  assert.equal(await p.evaluate(()=>{const input=document.activeElement,face=document.querySelector('[role=timer]');ui.render();ui.advance(1000);return input===document.activeElement && face===document.querySelector('[role=timer]') && face.textContent==='07:00' && ui.writes()===0}),true);
  await input.press('f');assert.equal(await p.getByRole('dialog').count(),0);
  await p.getByRole('button',{name:'Start',exact:true}).click();await p.getByRole('button',{name:'Add 1 minute'}).click();await p.getByRole('button',{name:'Subtract 1 minute'}).click();
  assert.equal(await p.evaluate(()=>ui.db.active.limitMs),7*60000);await p.evaluate(()=>ui.advance(30000));
  await p.getByRole('button',{name:'Finish',exact:true}).click();assert.deepEqual(await p.evaluate(()=>[ui.db.sessions.length,ui.notes()]),[1,0]);
});
test('free stopwatch recovers a long gap, keeps earlier study intervals, does not sound',async t=>{
  const p=await pageFor(t);await p.getByRole('button',{name:'Stopwatch',exact:true}).click();await p.getByRole('button',{name:'Start',exact:true}).click();
  await p.evaluate(()=>ui.advance(10*60000));await p.getByRole('button',{name:'Pause',exact:true}).click();await p.evaluate(()=>ui.advance(90*60000));
  await p.getByRole('button',{name:'Resume',exact:true}).click();await p.evaluate(()=>ui.advance(5*3600000));
  p.once('dialog',d=>d.accept('15'));await p.getByRole('button',{name:'Correct and save'}).click();
  assert.deepEqual(await p.evaluate(()=>[ui.db.active,ui.db.sessions[0].taskId,ui.db.sessions[0].intervals.map(([a,b])=>b-a),ui.notes()]),[null,null,[600000,300000],0]);
});
test('shortcuts, clock preference, task duration and focus-only full screen',async t=>{
  const p=await pageFor(t);await p.setViewportSize({width:320,height:625});await p.evaluate(()=>{ui.ctx.state.prefs.clock12=true;ui.render()});
  assert.match(await p.locator('.tm-caption').innerText(),/AM|PM/);await p.keyboard.press('f');const dialog=p.getByRole('dialog');
  await dialog.getByRole('button',{name:'Full screen',exact:true}).click();assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);await dialog.getByRole('button',{name:'Exit focus',exact:true}).click();
  await p.waitForFunction(()=>!document.fullscreenElement && !document.querySelector('dialog'));
  await p.getByRole('button',{name:'Countdown',exact:true}).click();await p.getByRole('button',{name:'90 Minutes',exact:true}).click();
  await p.getByRole('combobox').selectOption({index:2});await p.getByRole('button',{name:/Use planned duration/}).click();assert.equal(await p.getByRole('spinbutton').inputValue(),'15');
  await p.evaluate(()=>document.activeElement.blur());await p.keyboard.press('Space');await p.evaluate(()=>ui.advance(4000));await p.keyboard.press('Space');
  assert.deepEqual(await p.evaluate(()=>[ui.db.active.since,ui.db.active.taskId===ui.db.tasks[1].id,document.documentElement.scrollWidth<=innerWidth]),[null,true,true]);
  p.once('dialog',d=>d.accept());await p.getByRole('button',{name:'Reset',exact:true}).click();assert.deepEqual(await p.evaluate(()=>[ui.db.active,ui.db.sessions.length,ui.notes()]),[null,0,0]);
});
test('two app tabs racing a restored deadline commit one IndexedDB session and alert once',async t=>{
  const dir=fileURLToPath(new URL('..',import.meta.url));
  // Bundle in memory: exercise the real app + Store, without a server, dist or personal data.
  const app=await build({absWorkingDir:dir,entryPoints:['src/main.ts'],bundle:true,outdir:'timer-ui-test',write:false,define:{'import.meta.env.PROD':'false','import.meta.env.DEV':'false'}});
  const {readFile}=await import('node:fs/promises');
  const html=(await readFile(new URL('../index.html',import.meta.url),'utf8')).replace('/src/main.ts','/main.js').replace('</head>','<link rel="stylesheet" href="/main.css"></head>');
  const context=await browser.newContext();t.after(()=>context.close());
  await context.addInitScript(()=>{
    let offset=0; const clock=Date.now.bind(Date);Date.now=()=>clock()+offset;window.skipAhead=()=>{offset+=2*3600000};window.alerts=0;window.chimes=0;
    window.Notification=class {static permission='granted';constructor(){window.alerts++}};
    window.AudioContext=class {state='running';currentTime=0;createOscillator(){return {frequency:{},connect(){},start(){window.chimes++},stop(){},disconnect(){}}}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}};
    window.record=async()=>{const read=indexedDB.open('learning-space.v1');const db=await new Promise(resolve=>read.onsuccess=()=>resolve(read.result));try{const r=db.transaction('data').objectStore('data').get('state');return await new Promise(resolve=>r.onsuccess=()=>resolve(r.result.value))}finally{db.close()}};
  });
  await context.route('http://localhost/**',r=>{const path=new URL(r.request().url()).pathname;const file=app.outputFiles.find(f=>f.path.replaceAll('\\','/').endsWith(path));return r.fulfill(path==='/'?{body:html,contentType:'text/html'}:file?{body:file.text,contentType:path.endsWith('js')?'text/javascript':'text/css'}:{status:404})});
  const a=await context.newPage(); await a.goto('http://localhost/');await a.locator('.tm-panel').waitFor();
  // Turn notifications on through a fixture transaction before both tabs load.
  await a.evaluate(async()=>{const r=indexedDB.open('learning-space.v1');const db=await new Promise(res=>r.onsuccess=()=>res(r.result));const tx=db.transaction('data','readwrite'),os=tx.objectStore('data'),q=os.get('state');q.onsuccess=()=>{q.result.value.prefs.notify=true;q.result.rev++;os.put(q.result,'state')};await new Promise(res=>tx.oncomplete=res);db.close()});await a.reload();
  const b=await context.newPage();await b.goto('http://localhost/');await b.locator('.tm-panel').waitFor();
  await a.locator('[data-tm-key=countdown]').click();await a.locator('[data-tm-key="preset-5"]').click();await a.locator('[data-tm-key=start]').click();await b.locator('[data-tm-key=pause]').waitFor();
  await Promise.all([a,b].map(p=>p.evaluate(()=>{skipAhead();document.dispatchEvent(new Event('visibilitychange'))})));
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>!document.querySelector('[data-tm-key=pause]'))));
  const saved=await a.evaluate(()=>record());assert.equal(saved.sessions.length,1);assert.equal(saved.active,null);const [[from,to]]=saved.sessions[0].intervals;assert.equal(to-from,5*60000);
  const counts=await Promise.all([a,b].map(p=>p.evaluate(()=>[alerts,chimes])));assert.deepEqual(counts[0].map((n,i)=>n+counts[1][i]),[1,1]);
});
test('native floating timer mirrors pause and reload keeps session without reopening PiP',async t=>{
  const p=await pageFor(t);await p.evaluate(()=>ui.start());const open=p.locator('[data-tm-key=pip]');assert.equal(await open.count(),1);await open.click();
  const face=()=>p.evaluate(()=>window.documentPictureInPicture.window?.document.querySelector('[role=timer]')?.textContent);
  assert.equal(await face(),'30:00');await p.evaluate(()=>ui.advance(65000));assert.equal(await face(),'28:55');
  await p.locator('[data-tm-key=pause]').click();await p.evaluate(()=>ui.advance(15000));assert.equal(await face(),'28:55');
  assert.equal(await p.evaluate(()=>window.documentPictureInPicture.window.document.body.textContent.includes('Paused')),true);
  await p.evaluate(()=>window.documentPictureInPicture.window.close());await p.waitForFunction(()=>!window.documentPictureInPicture.window);await p.locator('[data-tm-key=resume]').click();await open.click();await p.reload();assert.deepEqual(await p.evaluate(()=>[!!ui.db.active,ui.db.sessions.length,!!window.documentPictureInPicture.window]),[true,0,false]);
});
test('floating timer omitted without API; denial leaves timer intact',async t=>{
  const p=await pageFor(t);await p.addInitScript(()=>Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:undefined}));await p.reload();assert.equal(await p.locator('[data-tm-key=pip]').count(),0);
  await p.evaluate(()=>{Object.defineProperty(window,'documentPictureInPicture',{value:{requestWindow:async()=>{throw Error('blocked')}}});ui.start()});await p.locator('[data-tm-key=pip]').click();assert.match(await p.locator('.tm-status').innerText(),/unavailable/);assert.equal(await p.evaluate(()=>!!ui.db.active),true);
});
