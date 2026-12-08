import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'playwright';

let server,browser,url,cache;
before(async()=>{
  cache=await mkdtemp(join(tmpdir(),'journal-tests-'));
  server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,cacheDir:cache,logLevel:'silent',server:{host:'127.0.0.1',port:0}});
  await server.listen();url=`http://127.0.0.1:${server.httpServer.address().port}/tests/journal.browser.html`;
  browser=await chromium.launch({channel:'chrome'});
});
after(async()=>{await browser?.close();await server?.close();if(cache)await rm(cache,{recursive:true,force:true})});
async function open(ctx){const p=await ctx.newPage();await p.goto(url);await ready(p);return p}
async function ready(p){await p.waitForFunction(()=>window.bootError||window.app?.ready);assert.equal(await p.evaluate(()=>window.bootError),undefined)}
async function setup(t){const ctx=await browser.newContext();t.after(()=>ctx.close());return [await open(ctx),ctx]}
const body=p=>p.locator('textarea');
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
const saved=(p,text)=>p.waitForFunction(text=>app.state.journal.some(x=>x.body===text),text,{timeout:4000});

test('autosave and incoming refresh keep editor identity, focus and selection; pending edits drain on dispose',async t=>{
 const [p]=await setup(t);await body(p).fill('日本語');
 await p.evaluate(()=>{window.editor=document.activeElement;editor.setSelectionRange(1,2)});
 await saved(p,'日本語');await p.evaluate(()=>app.change(s=>{s.prefs.lang='ja'}));
 assert.deepEqual(await p.evaluate(()=>[document.activeElement===editor,editor.selectionStart,editor.selectionEnd]),[true,1,2]);
 await p.evaluate(()=>app.block());await body(p).fill('first');await body(p).blur();
 await body(p).fill('second');await p.evaluate(()=>{window.left=app.leave();app.release();return left});
 await saved(p,'second');await p.evaluate(()=>app.mount());assert.equal(await body(p).inputValue(),'second');
});

test('competing tabs compare inside the transaction, survive reload, explicitly resolve against the displayed saved version',async t=>{
 const [a,ctx]=await setup(t), b=await open(ctx);
 await b.evaluate(()=>{app.updates=false;app.block()});await body(b).fill('my draft');await body(b).blur();
 await body(a).fill('their note');await saved(a,'their note');await b.evaluate(()=>app.release());
 await b.getByText('their note',{exact:true}).waitFor({timeout:4000});assert.equal(await body(b).inputValue(),'my draft');
 await b.reload();await ready(b);assert.equal(await body(b).inputValue(),'my draft');await b.getByText('their note',{exact:true}).waitFor();
 await b.evaluate(()=>{app.updates=false});await body(a).fill('newer version');await saved(a,'newer version');
 await click(b,'Save my draft');await b.getByText('newer version',{exact:true}).waitFor();
 assert.equal(await body(b).inputValue(),'my draft');await click(b,'Save my draft');await saved(a,'my draft');
});

test('failed save can recover without overwriting on reload or navigation; user may take saved copy',async t=>{
 const [p]=await setup(t);await p.evaluate(()=>app.fail=true);await body(p).fill('not yet committed');await body(p).blur();
 await p.getByRole('button',{name:'Save my draft'}).waitFor();await p.reload();await ready(p);
 assert.equal(await body(p).inputValue(),'not yet committed');assert.deepEqual(await p.evaluate(()=>app.state.journal),[]);
 await click(p,'Use saved version');assert.equal(await body(p).inputValue(),'');await p.reload();await ready(p);assert.equal(await body(p).inputValue(),'');
});

test('day navigation, tags, archive search, DOM-only preview, UTF-8 Markdown export and all locales',async t=>{
 const [p]=await setup(t);const note='# 学習\n- **復習**\n- `例`\n<img src=x onerror=alert(1)> [bad](javascript:alert) [ok](https://example.org/lesson)';
 await body(p).fill(note);await p.getByRole('textbox',{name:'Tags',exact:true}).fill('復習, kana, 復習');await body(p).focus();await saved(p,note);
 const preview=p.locator('.journal-preview');assert.equal(await preview.locator('li').count(),2);assert.equal(await preview.locator('strong').textContent(),'復習');assert.equal(await preview.locator('code').textContent(),'例');assert.equal(await preview.locator('img,script').count(),0);assert.deepEqual(await preview.locator('a').evaluateAll(as=>as.map(a=>a.href)),['https://example.org/lesson']);
 const downloading=p.waitForEvent('download');await click(p,'Export .md');const file=await downloading;assert.match(file.suggestedFilename(),/2026-12-08\.md$/);const md=await readFile(await file.path(),'utf8');assert.ok(md.includes(note));assert.ok(md.includes('kana'));
 await click(p,'Previous day');await body(p).fill('yesterday');await click(p,'Today');await p.waitForFunction(()=>document.querySelector('input[type=date]').value===app.day);assert.equal(await body(p).inputValue(),note);
 await p.getByRole('searchbox').fill('KANA');const list=p.locator('.journal-results');assert.match(await list.innerText(),/2026-12-08/);assert.doesNotMatch(await list.innerText(),/2026-12-07/);
 await p.getByRole('searchbox').fill('yesterday');await list.getByRole('button').click();assert.equal(await body(p).inputValue(),'yesterday');
 assert.deepEqual(await p.evaluate(()=>app.state.journal.find(x=>x.day===app.day).tags),['復習','kana']);
 for(const [lang,label] of [['zh','今天'],['ja','今日'],['en','Today']]){await p.evaluate(l=>app.change(s=>{s.prefs.lang=l}),lang);await p.getByRole('button',{name:label,exact:true}).waitFor()}
});
