// 実行: node --experimental-strip-types --test src/features/team/contribution.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contribution, pacePoints, usualPaceOf } from './contribution.ts';

const run = (date: string, km: number, paceS: number) => ({ date, distanceM: km * 1000, durationS: Math.round(km * paceS) });
const none = { usualPace: null, bossDamage: 0, bossDefeated: false, events: 0 };

test('10km・50分で 距離100pt・時間40pt', () => {
  const c = contribution({ ...none, runs: [run('2026-12-14', 10, 300)] });
  assert.equal(c.km, 100);
  assert.equal(c.time, 40);
  assert.equal(c.total, 140);
});

test('1日の上限：距離200pt・時間120pt', () => {
  const c = contribution({ ...none, runs: [run('2026-12-14', 30, 360)] });
  assert.equal(c.km, 200);
  assert.equal(c.time, 120);
});

test('週3日走ると+30、練習会は1回40', () => {
  const runs = ['2026-12-14', '2026-12-15', '2026-12-16'].map((d) => run(d, 3, 360));
  const c = contribution({ ...none, runs, events: 1 });
  assert.equal(c.days, 3);
  assert.equal(c.bonus, 70);
});

test('ペースはいつもより速い分だけ。1回15pt、週50ptまで', () => {
  assert.equal(pacePoints(run('d', 5, 300), 300), 0);
  assert.equal(pacePoints(run('d', 5, 330), 300), 0);
  assert.equal(pacePoints(run('d', 5, 270), 300), 15);
  const runs = Array.from({ length: 5 }, (_, i) => run(`2026-12-1${i}`, 5, 260));
  assert.equal(contribution({ ...none, runs, usualPace: 300 }).pace, 50);
});

test('ボスは1ダメージ1pt、撃破で+30', () => {
  const c = contribution({ ...none, runs: [], bossDamage: 64.4, bossDefeated: true });
  assert.equal(c.boss, 94);
});

test('いつものペースは1km以上の記録の中央値。3つ未満は出さない', () => {
  assert.equal(usualPaceOf([run('a', 5, 300), run('b', 5, 320)]), null);
  assert.equal(usualPaceOf([run('a', 5, 300), run('b', 5, 320), run('c', 5, 340), run('d', 0.5, 200)]), 320);
});
