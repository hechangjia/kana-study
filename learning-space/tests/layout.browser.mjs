import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createServer} from 'vite';

// Run from learning-space: node --test tests/layout.browser.mjs
// Uses an isolated browser context; no production database or service worker.
test('layout preferences and live Today panels', async t => {
  const server=await createServer({configFile:false, server:{host:'127.0.0.1', port:0, hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
  t.after(()=>server.close()); await server.listen();
  const browser=await chromium.launch({channel:'chrome'}); t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:1200,height:900}}); p.setDefaultTimeout(4000);
  await p.goto(server.resolvedUrls.local[0]+'tests/layout.browser.html');
  await p.waitForFunction(()=>!!window.fixture,null,{timeout:4000});
  const layout=()=>p.evaluate(()=>fixture.state.layout), role=(r,n)=>p.getByRole(r,{name:n,exact:true});
  const defaultPrefs=await layout(), timer=p.locator('#timer'), tasks=p.locator('#tasks');
  const originalWidth=(await timer.boundingBox()).width;
  assert.equal((await timer.boundingBox()).y,(await tasks.boundingBox()).y);
  assert.ok(originalWidth<(await tasks.boundingBox()).width);
  await p.evaluate(()=>fixture.again());
  assert.equal(await role('heading','Dashboard layout').count(),1);
  assert.equal(await role('button','Save preferences').count(),1);
  await role('button','Move Timer up').press('Enter');
  assert.deepEqual((await layout()).order,['metrics','timer','resume','tasks','charts']);
  assert.equal(await role('button','Move Timer up').evaluate(el=>el===document.activeElement),true);
  await role('checkbox','Timer').press('Space');
  assert.equal(await timer.isVisible(),false);
  await role('combobox','Spacing').selectOption('compact');
  for(const v of ['plans','history','library','journal','settings','today']) await role('combobox','Default view').selectOption(v);
  await role('checkbox','Tuesday').press('Space');
  assert.deepEqual(await layout(),{order:['metrics','timer','resume','tasks','charts'],hidden:['timer'],density:'compact',home:'today',restDays:[2]});
  assert.equal(await p.evaluate(()=>fixture.saves),10);
  assert.equal(await p.locator('#return-card').isVisible(),false);
  await p.evaluate(()=>fixture.start());
  const pause=timer.locator('[data-tm-key=pause]'); await pause.focus();
  // Reversing the pair must preserve focus, the actual live button, and its handlers.
  await p.evaluate(()=>{window.original=document.activeElement;fixture.state.layout.order=['charts','tasks','timer','resume','metrics'];fixture.apply();fixture.apply()});
  assert.equal(await p.evaluate(()=>original===document.activeElement),true);
  assert.deepEqual(await p.locator('.board > *').evaluateAll(es=>es.map(e=>e.id||e.className)),['graphs','tasks','timer','return-card','metrics']);
  assert.ok((await tasks.boundingBox()).x<(await timer.boundingBox()).x);
  await pause.press('Enter'); assert.equal(await p.evaluate(()=>fixture.state.active.since),null);
  assert.ok(await timer.isVisible());
  await p.setViewportSize({width:360,height:800});
  assert.ok((await tasks.boundingBox()).y<(await timer.boundingBox()).y);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await timer.locator('[data-tm-key=finish]').press('Enter'); assert.equal(await timer.isVisible(),false);
  await role('button','Reset layout').press('Enter'); assert.deepEqual(await layout(),defaultPrefs);
  await p.evaluate(()=>{fixture.state.prefs.lang='ja';fixture.draw()}); assert.equal(await role('checkbox','火曜日').count(),1);
  await p.evaluate(()=>{fixture.state.prefs.lang='zh';fixture.draw()}); assert.equal(await role('checkbox','星期二').count(),1);
});
