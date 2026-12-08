import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,seedDay,begin} from '../src/model.ts';
import {attachPractice,validScore} from '../src/practice-data.ts';
import {backupJSON,parseBackup,migrate} from '../src/validate.ts';
const score={mode:'read',total:4,correct:2,helped:1,skipped:1} as const;
const id='a2df239a-1ef0-41eb-b582-af7deaf6d071';
test('practice result belongs only to its task; duplicate deliveries never add time or complete tasks',()=>{
 const s=initial();seedDay(s,'2026-12-08');const t=s.tasks[0];begin(s,t.id,null,1000);const timer=structuredClone(s.active);
 assert.equal(attachPractice(s,t,id,score,2000),'saved');assert.equal(attachPractice(s,t,id,score,3000),'duplicate');assert.equal(t.practice?.length,1);assert.deepEqual(s.active,timer);assert.equal(s.sessions.length,0);assert.equal(t.done,false);
 assert.deepEqual(parseBackup(backupJSON(s,4000)).tasks[0].practice,t.practice);assert.throws(()=>attachPractice(s,{...t,day:'2026-12-09'},id,score,3000));
});
test('reject invalid counters, modes, duplicate imported IDs and unknown schema versions',()=>{
 for(const x of [{...score,total:3},{...score,correct:-1},{...score,total:0},{...score,helped:0.5},{...score,mode:'other'},null])assert.equal(validScore(x),false);
 const s=initial();seedDay(s,'2026-12-08');attachPractice(s,s.tasks[0],id,score,2000);s.tasks[0].practice!.push(s.tasks[0].practice![0]);assert.throws(()=>parseBackup(JSON.stringify(s)));
 const v2={...initial(),version:2};assert.equal(migrate(v2).version,3);assert.equal(v2.version,2);assert.throws(()=>migrate({...v2,version:4}));
});
