import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, begin, pause, resume, seedDay } from '../src/model.ts';
import { validState } from '../src/validate.ts';
import { backupJSON, parseBackup, sessionsCSV } from '../src/validate.ts';

function populated() {
  const s = initial();
  seedDay(s, '2024-02-29');
  begin(s, s.tasks[0].id, 60000, 10000);
  pause(s, s.active!.id, 11000);
  resume(s, s.active!.id, 15000);
  return s;
}

test('model defaults and materialized study data pass v1 validation', () => {
  assert.ok(validState(initial()));
  assert.ok(validState(populated()));
});

test('reject malformed backups without applying any partial state', () => {
  for (const damage of [
    (s:any) => { s.version = 99 }, (s:any) => { delete s.prefs },
    (s:any) => { s.tasks[0].subs = [{name:'a',done:0}] },
    (s:any) => { s.tasks[0].day = '2025-02-29' },
    (s:any) => { s.categories[0].color = 'url(bad)' },
    (s:any) => { s.plans.push({...s.plans[0]}) },
    (s:any) => { s.templates[0].weekdays = [9] },
    (s:any) => { s.tasks[0].planId = 'missing' },
    (s:any) => { s.active.taskId = 'missing' },
    (s:any) => { s.active.intervals = [[3000,1000]] },
    (s:any) => { s.active.intervals = [[0,3000],[2000,4000]] },
    (s:any) => { s.active.limitMs = -1 },
    (s:any) => { s.prefs.thresholds = [30,30,90] },
    (s:any) => { s.prefs.lang = 'custom' }, (s:any) => { s.prefs.goal = 0 },
    (s:any) => { s.prefs.sound = 1 }, (s:any) => { s.materialized = [null] },
  ]) {
    const s = populated(); damage(s);
    assert.equal(validState(s), false, String(damage));
    assert.throws(() => parseBackup(JSON.stringify(s)));
  }
  for (const text of ['{','null','[]','{"version":1}', JSON.stringify(initial()).replace('{','{"__proto__":{},')]) assert.throws(() => parseBackup(text));
});

test('snapshot captures elapsed time without changing live clock; restore never counts time away', () => {
  const s = populated();
  const restored = parseBackup(backupJSON(s, 17000));
  assert.equal(s.active!.since, 15000);
  assert.equal(restored.active!.since, null);
  assert.deepEqual(restored.active!.intervals, [[10000,11000],[15000,17000]]);
  const old = parseBackup(JSON.stringify(s));
  assert.equal(old.active!.since, null);
  assert.deepEqual(old.active!.intervals, [[10000,11000]]);
});

test('CSV records completed intervals, quotes delimiters and neutralizes formula prefixes', () => {
  const s = populated();
  const { id, taskId, planId, catId } = s.active!;
  s.active = null;
  s.plans[0].name = '读书,"周末"';
  for (const [i,name] of ['=2+2',' \t@SUM(1)','＋1','\r危险','普通\n记录'].entries()) {
    s.sessions.push({ id: id+i, taskId, planId, catId, name, intervals:[[10000,11000]] });
  }
  const csv = sessionsCSV(s);
  for (const text of ['"读书,""周末"""', `"'=2+2"`, `"' \t@SUM(1)"`, `"'＋1"`, `"'\r危险"`, '"普通\n记录"']) assert.ok(csv.includes(text), text);
});
