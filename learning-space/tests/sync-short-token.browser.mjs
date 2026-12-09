// Run against an isolated local Worker configured with the fixture secret 000001.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const api='http://127.0.0.1:8537/v1/workspace';
const pageUrl='http://127.0.0.1:4329/space/#settings';
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage();
  await page.goto(pageUrl);
  await page.getByText('跨设备同步（可选）').click();
  const field=page.locator('[name=token]');
  for(const [value,valid] of [['',false],['0',true],['000001',true],['a'.repeat(48),true]]) {
    await field.fill(value);
    assert.equal(await field.evaluate(el=>el.checkValidity()),valid,`input length ${value.length}`);
  }
  for(const [value,status] of [['',401],['1',401],['000001',200]]) {
    assert.equal((await fetch(api,{headers:value?{Authorization:`Bearer ${value}`}:{}})).status,status);
  }
} finally {await browser.close()}
