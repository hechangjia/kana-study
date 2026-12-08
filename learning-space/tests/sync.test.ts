import test from 'node:test';import assert from 'node:assert/strict';
import {direction} from '../src/sync-policy.ts';
test('first pairing never silently replaces either side; divergence is a conflict',()=>{assert.equal(direction(null,'A',null),'push');assert.equal(direction(null,'A','B'),'conflict');assert.equal(direction('A','A','B'),'pull');assert.equal(direction('A','B','A'),'push');assert.equal(direction('A','B','C'),'conflict');assert.equal(direction('A','C','C'),'equal');assert.equal(direction('A','A',null),'conflict')});
