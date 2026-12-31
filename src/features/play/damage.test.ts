import assert from 'node:assert/strict';
import { test } from 'node:test';

import { damageFromMeters, remainingHp } from './damage.ts';

test('1km 走ると10ダメージ', () => assert.equal(damageFromMeters(1000), 10));
test('2.5km で25ダメージ', () => assert.equal(damageFromMeters(2500), 25));
test('距離がマイナスでも0', () => assert.equal(damageFromMeters(-5), 0));
test('レベル・装備・型の上乗せ：10×(1.1×1.2+0.1)', () => {
  assert.ok(Math.abs(damageFromMeters(1000, { levelStat: 0.1, gear: 0.2, style: 0.1 }) - 14.2) < 1e-9);
});
test('HPは0未満にならない', () => {
  assert.equal(remainingHp(100, 40), 60);
  assert.equal(remainingHp(100, 130), 0);
});
