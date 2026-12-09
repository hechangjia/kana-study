import test from 'node:test';import assert from 'node:assert/strict';
import {begin,finish,initial,pause,resume} from '../src/model.ts';
import {pendingRound,startRest} from '../src/pomodoro.ts';
import {validState} from '../src/validate.ts';
test('late and duplicate completion, rest refresh and next round never turn rest into study',()=>{
 const s=initial();begin(s,null,60000,1000,3);const id=s.active!.id;assert.ok(validState(s));pause(s,id,21000);resume(s,id,41000);finish(s,id,900000);assert.equal(finish(s,id,900000),false);assert.deepEqual(s.sessions[0].intervals,[[1000,21000],[41000,81000]]);assert.equal(pendingRound(s)?.id,id);startRest(s,id,900001);startRest(s,id,950000);assert.equal(pendingRound(structuredClone(s))?.restAt,900001);assert.ok(validState(s));begin(s,null,60000,1500000,3);assert.equal(pendingRound(s),undefined);assert.equal(s.sessions.length,1);finish(s,s.active!.id,1501000);assert.equal(pendingRound(s),undefined);assert.equal(s.sessions[1].restMinutes,undefined);assert.ok(validState(s));
});
test('ordinary countdowns do not become rounds',()=>{const s=initial();begin(s,null,60000,1000);finish(s,s.active!.id,61000);assert.equal(pendingRound(s),undefined)});
