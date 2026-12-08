import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, seedDay, type Resource } from '../src/model.ts';
import { validateResource, safeResourceUrl, deleteResource, saveResource } from '../src/library-data.ts';

const row: Resource = {id:'r', planId:'jp', title:'Reader', url:'', type:'book', notes:'', tags:[], progress:0, favorite:false};
const en = (value: string) => value;
test('allow only blank or absolute HTTP(S) resource URLs', () => {
  assert.equal(safeResourceUrl(''), '');
  for (const url of ['https://example.org/a?q=1#here','http://localhost:8000/']) assert.equal(safeResourceUrl(url), url);
  for (const url of ['//example.org','page','javascript:alert(1)','data:text/html,hi','file:///x','https:example.org','https://','https://x\n.test/','https://example.org/'+'a'.repeat(4000)]) assert.equal(safeResourceUrl(url), null, url);
});
test('form limits accept boundary values and reject invalid fields', () => {
  const limits = {...row, title:'t'.repeat(300), notes:'n'.repeat(12000), tags:Array.from({length:40},(_,i)=>String(i).padStart(100,'t')), url:'https://a/'+ 'b'.repeat(3990), progress:100};
  assert.doesNotThrow(()=>validateResource(limits,en));
  for(const type of ['book','textbook','audiobook','podcast','anime','manga','video','website','github','other']) assert.doesNotThrow(()=>validateResource({...row,type},en));
  for(const bad of [{title:' '},{title:limits.title+'t'},{notes:limits.notes+'n'},{tags:[...limits.tags,'a']},{tags:['x'.repeat(101)]},{url:limits.url+'b'},{type:'unknown'},{progress:-1},{progress:101},{progress:0.5},{progress:NaN}]) assert.throws(()=>validateResource({...row,...bad},en));
});
test('compare against latest resource and plan before writing',()=>{
  const s=initial(); s.resources=[];
  saveResource(s,row,undefined,en);
  const before=structuredClone(row);
  saveResource(s,{...row,title:'New title'},before,en);
  assert.throws(()=>saveResource(s,{...row,notes:'stale'},before,en));
  assert.throws(()=>deleteResource(s,before,en));
  assert.throws(()=>saveResource(s,row,undefined,en));
  s.prefs.planId='another'; assert.throws(()=>deleteResource(s,{...row,title:'New title'},en));
  assert.equal(s.resources[0].title,'New title'); assert.equal(s.resources[0].notes,'');
});
test('resource deletion detaches all tasks across days, preserving unrelated links',()=>{
  const s=initial(); s.resources=[structuredClone(row),{...row,id:'keep'}]; seedDay(s,'2026-12-08'); seedDay(s,'2026-12-09');
  s.tasks[0].resourceIds=['keep','r']; s.tasks.at(-1)!.resourceIds=['r'];
  deleteResource(s,row,en);
  assert.deepEqual(s.resources.map(r=>r.id),['keep']); assert.deepEqual(s.tasks[0].resourceIds,['keep']); assert.deepEqual(s.tasks.at(-1)!.resourceIds??[],[]); assert.ok(!('resourceIds' in s.tasks[1]));
});
