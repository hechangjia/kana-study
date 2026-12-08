import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const url=process.env.SPACE_URL||'http://127.0.0.1:4319/space/';
const browser=await chromium.launch({channel:'chrome'}), dir='test-results/phase2-after';
await mkdir(dir,{recursive:true});
try {
 for(const width of [1366,360]) for(const colorScheme of ['light','dark']) {
  const ctx=await browser.newContext({viewport:{width,height:width===360?800:900},colorScheme});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.locator('#tasks button').first().waitFor();
  for(const route of ['today','plans','library','journal','history','settings']) {
   await p.locator(`nav [href="#${route}"]`).click();await p.locator(`main[data-view="${route}"]`).waitFor();
   assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${width} ${route} overflow`);
   if(route==='library') {await p.getByRole('button',{name:'添加资源',exact:true}).click();const dialog=p.locator('dialog[open]');await dialog.locator('[name=title]').fill('复习用书');await dialog.getByRole('button',{name:'保存',exact:true}).click();await p.getByText('复习用书',{exact:true}).first().waitFor();}
   if(route==='journal'){await p.locator('textarea').fill('今天复习了片假名。');await p.locator('textarea').blur();await p.waitForFunction(()=>!Object.keys(sessionStorage).some(k=>k.includes('draft')));await p.reload();await p.waitForFunction(()=>document.querySelector('textarea')?.value==='今天复习了片假名。');}
   if(route==='history'){await p.locator('[data-mode=compare]').click();assert.equal(await p.locator('.an-ring').count(),2);}
   await p.screenshot({path:`${dir}/${width}-${colorScheme}-${route}.png`});
  }
  assert.deepEqual(errors,[]);console.log(`PASS ${width}px ${colorScheme}: six routes, resource creation, persisted journal, balance comparison`);await ctx.close();
 }
} finally{await browser.close()}
