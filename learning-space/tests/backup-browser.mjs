// Runs only against a disposable browser profile, not the user's learning data.
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
try {
 const p=await browser.newPage(); await p.goto((process.env.SPACE_URL||'http://127.0.0.1:4319/space/')+'#settings');
 const backup=async()=>{const waiting=p.waitForEvent('download');await p.getByRole('button',{name:'下载 JSON 备份'}).click();return JSON.parse(await readFile(await (await waiting).path(),'utf8'))};
 const original=await backup();assert.equal(original.version,3);assert.equal(original.tasks.length,4);
 const file=p.locator('input[accept*=json]'); const upload=s=>file.setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))});
 await upload({version:2});await p.getByText(/不是有效的学习空间/).waitFor();assert.deepEqual(await backup(),original);
 const changed=structuredClone(original);changed.tasks[0].name='恢复验证';p.once('dialog',d=>d.accept()); const oldDownload=p.waitForEvent('download');await upload(changed);const old=JSON.parse(await readFile(await (await oldDownload).path(),'utf8'));assert.deepEqual(old,original);await p.getByText(/旧数据已请求下载/).waitFor();await p.reload();assert.deepEqual(await backup(),changed);console.log('PASS: UI JSON export, invalid restore rejection, pre-import backup, accepted restore survives reload');
}finally{await browser.close()}
