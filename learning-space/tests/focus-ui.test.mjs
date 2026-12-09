import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

let browser, files;
before(async () => {
  ({outputFiles:files} = await build({stdin:{resolveDir:process.cwd(), contents:`
    import './src/base.css';
    import {renderTimer,tickTimer} from './src/timer';
    import {localize} from './src/i18n';
    import {initial,begin,pause,finish} from './src/model';
    const state=initial();state.prefs.lang='en'; let now=1800000000000; Date.now=()=>now;
    const ctx={state,day:'2026-12-08',mutate:async fn=>{fn(state);render()}};
    function render(){renderTimer(document.querySelector('main'),ctx);localize(document.body,ctx)}
    render();window.app={state,render,tick:(ms=0)=>{now+=ms;tickTimer(ctx)},begin:limit=>{begin(state,null,limit,now);render()},
      pause:()=>{pause(state,state.active.id,now);render()},finish:()=>finish(state,state.active.id,now)};
  `},bundle:true,write:false,outdir:'focus-test'}));
  browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
});
after(()=>browser?.close());
async function pageFor(t, init) {
  const context=await browser.newContext({viewport:{width:320,height:640},reducedMotion:'reduce'});
  t.after(()=>context.close());const p=await context.newPage();p.setDefaultTimeout(2500);
  if(init) await p.addInitScript(init);
  await p.clock.install();
  await p.route('http://localhost/**',r=>{
    const ext=new URL(r.request().url()).pathname.slice(1),file=files.find(f=>f.path.endsWith('.'+ext));
    return r.fulfill(file?{body:file.text,contentType:ext==='css'?'text/css':'text/javascript'}:{contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main></main><link rel=stylesheet href=/css><script type=module src=/js></script>'});
  });
  await p.goto('http://localhost/');await p.waitForFunction(()=>!!window.app);return p;
}
async function open(p){await p.locator('.tm-panel [data-tm-key=focus]').click();return p.getByRole('dialog')}

test('tick borrows the localized title, including off-dashboard, without overwriting a newer idle title',async t=>{
  const p=await pageFor(t); await p.evaluate(()=>app.begin(60000));assert.equal(await p.title(),'Learning Space');
  await p.evaluate(()=>app.tick(2200));assert.match(await p.title(),/00:58/);
  await p.evaluate(()=>{app.pause();app.state.prefs.lang='ja';app.render()});const base=await p.title();assert.equal(base,'Learning Space · 学習スペース');
  await p.evaluate(()=>{document.querySelector('main').replaceChildren();app.tick(9000)});assert.match(await p.title(),/00:58/);assert.match(await p.title(),/一時停止/);
  await p.evaluate(()=>{app.finish();app.tick()});assert.equal(await p.title(),base);
  await p.evaluate(()=>{app.begin(null);app.tick(4500)});assert.match(await p.title(),/00:04/);
  await p.evaluate(()=>{app.finish();document.title='Another view';app.tick()});assert.equal(await p.title(),'Another view');
});
test('focus choices change the clock, fit the viewport, survive reload and never write study records',async t=>{
  const p=await pageFor(t);let d=await open(p);const minimal=await d.getByRole('timer').innerText();
  await d.getByLabel('Clock face').selectOption('flip');await d.getByLabel('Size',{exact:true}).selectOption('large');
  const old=await d.evaluate(el=>getComputedStyle(el).backgroundColor);await d.getByLabel('Background').selectOption('night');
  await p.waitForFunction(old=>getComputedStyle(document.querySelector("dialog")).backgroundColor!==old,old);assert.notEqual(await d.evaluate(el=>getComputedStyle(el).backgroundColor),old);
  assert.equal(await d.getByRole('timer').textContent(),minimal);assert.equal(await d.locator('.tm-flip-tile').count(),3);
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth));await p.reload();d=await open(p);
  for(const [label,value] of [['Clock face','flip'],['Size','large'],['Background','night']])assert.equal(await d.getByLabel(label,{exact:true}).inputValue(),value);
  await d.getByLabel('Clock face').selectOption('minimal');assert.equal(await d.locator('.tm-flip-tile').count(),0);
  assert.deepEqual(await p.evaluate(()=>[app.state.active,app.state.sessions.length]),[null,0]);
});
test('malformed preferences and denied writes fall back without breaking in-page choices',async t=>{
  const p=await pageFor(t,()=>{localStorage.setItem('learning-space.focus.display.v1','{');Storage.prototype.setItem=()=>{throw new Error('quota')}});
  let d=await open(p);assert.equal(await d.getByLabel('Clock face').inputValue(),'minimal');await d.getByLabel('Clock face').selectOption('flip');
  await p.keyboard.press('Escape');d=await open(p);assert.equal(await d.getByLabel('Clock face').inputValue(),'flip');
});
test('inactivity fades controls without removing tab stops; keyboard and pointer reveal them',async t=>{
  const p=await pageFor(t);const d=await open(p),head=d.locator('.tm-head');await p.clock.fastForward(10000);
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('dialog .tm-head')).opacity==='0');
  await p.mouse.move(45,140);await p.waitForFunction(()=>getComputedStyle(document.querySelector('dialog .tm-head')).opacity==='1');await p.clock.fastForward(10000);
  await p.keyboard.press('Tab');await p.clock.fastForward(10000);assert.equal(await head.evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.ok(await d.evaluate(el=>el!==document.activeElement && el.contains(document.activeElement)));await p.keyboard.press('Escape');await d.waitFor({state:'detached'});
});
test('screen wake is opt-in and released even when its request resolves after exit',async t=>{
  const p=await pageFor(t,()=>{window.releases=0;Object.defineProperty(navigator,'wakeLock',{value:{request:()=>new Promise(resolve=>{window.grant=()=>{
    const lock=new EventTarget();lock.release=async()=>{window.releases++;lock.dispatchEvent(new Event('release'))};resolve(lock)};})}})});
  const d=await open(p);assert.equal(await p.evaluate(()=>typeof grant),'undefined');await d.getByRole('button',{name:'Keep screen awake'}).click();
  await p.keyboard.press('Escape');await d.waitFor({state:'detached'});await p.evaluate(()=>grant());await p.waitForFunction(()=>releases===1);
});
test('no unsupported wake switch; a denied request can be retried',async t=>{
  const p=await pageFor(t,()=>Object.defineProperty(navigator,'wakeLock',{configurable:true,value:undefined}));let d=await open(p);
  assert.equal(await d.getByRole('button',{name:'Keep screen awake'}).count(),0);await p.keyboard.press('Escape');await d.waitFor({state:'detached'});
  await p.evaluate(()=>{Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{throw Error('denied')}}})});d=await open(p);
  const b=d.getByRole('button',{name:'Keep screen awake'});await b.click();assert.equal(await b.getAttribute('aria-pressed'),'false');assert.match(await d.innerText(),/unavailable/i);assert.ok(await b.isEnabled());
});
test('an open tab adopts other-tab choices and its next edit preserves them',async t=>{
  const p=await pageFor(t),d=await open(p);
  const writer=await p.context().newPage();await writer.route('http://localhost/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await writer.goto('http://localhost/other');await writer.evaluate(()=>localStorage.setItem('learning-space.focus.display.v1',JSON.stringify({face:'flip',background:'night',size:'invalid'})));
  await p.waitForFunction(()=>document.querySelector('dialog').dataset.face==='flip');
  assert.equal(await d.getByLabel('Size',{exact:true}).inputValue(),'medium');await d.getByLabel('Size',{exact:true}).selectOption('small');
  assert.deepEqual(await writer.evaluate(()=>JSON.parse(localStorage.getItem('learning-space.focus.display.v1'))),{face:'flip',background:'night',size:'small'});
});
test('flip updates only changed pairs and honors reduced motion; storage may be entirely unavailable',async t=>{
  const p=await pageFor(t,()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}));
  const d=await open(p);await d.getByLabel('Clock face').selectOption('flip');
  const tile=d.locator('.tm-flip-tile').first();await tile.evaluate(el=>window.hourTile=el);
  const before=await d.getByRole('timer').textContent();await p.evaluate(()=>app.tick(1000));
  assert.notEqual(await d.getByRole('timer').textContent(),before);assert.ok(await tile.evaluate(el=>el===hourTile));
  assert.equal(await d.locator('.tm-flip-tile').last().evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
  const size=await tile.evaluate(el=>parseFloat(getComputedStyle(el).fontSize));await d.getByLabel('Size',{exact:true}).selectOption('small');
  await p.waitForFunction(before=>parseFloat(getComputedStyle(document.querySelector('dialog .tm-flip-tile')).fontSize)<before,size);
});
test('wake state follows the sentinel, including system release, toggle off, and dialog close',async t=>{
  const p=await pageFor(t,()=>{window.releases=0;Object.defineProperty(navigator,'wakeLock',{value:{async request(){
    const s=window.sentinel=new EventTarget();s.release=async()=>{s.released=true;window.releases++;s.dispatchEvent(new Event('release'))};return s;
  }}})});const d=await open(p),button=d.getByRole('button',{name:'Keep screen awake'});
  await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true');await p.evaluate(()=>sentinel.release());assert.equal(await button.getAttribute('aria-pressed'),'false');
  await button.click();await button.click();assert.equal(await button.getAttribute('aria-pressed'),'false');await button.click();await p.keyboard.press('Escape');await d.waitFor({state:'detached'});
  await p.waitForFunction(()=>window.releases===3);
});
test('59 to 00 turns two pairs around the center hinge in two visible stages',async t=>{
  const p=await pageFor(t);await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>app.tick(59000));
  const d=await open(p);await d.getByLabel('Clock face').selectOption('flip');
  // Use an elapsed clock so the rollover is independent of locale and wall time.
  await p.evaluate(()=>{app.begin(null);app.tick(5999000)});
  const time=d.getByRole('timer');assert.equal(await time.textContent(),'01:39:59');await p.evaluate(()=>app.tick(1000));assert.equal(await time.textContent(),'01:40:00');
  const result=await time.evaluate(el=>Array.from(el.querySelectorAll('.tm-flip-tile'),tile=>{
    const leaves=tile.getAnimations({subtree:true});return leaves.map(a=>{a.pause();return a.animationName}).sort();
  }));assert.deepEqual(result,[[],['tm-land','tm-lift'],['tm-land','tm-lift']]);
  const check=await time.evaluate(el=>{const tile=el.lastElementChild;const upper=tile.querySelector('.tm-flip-upper'),lower=tile.querySelector('.tm-flip-lower');const [lift,land]=[upper,lower].map(x=>x.getAnimations()[0]);lift.currentTime=140;land.currentTime=390;return [upper.dataset.value,lower.dataset.value,getComputedStyle(upper).transform,getComputedStyle(lower).transform]});
  assert.deepEqual(check.slice(0,2),['59','00']);for(const transform of check.slice(2))assert.match(transform,/^matrix3d/);
  await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await time.evaluate(el=>el.getAnimations({subtree:true}).length),0);
});
