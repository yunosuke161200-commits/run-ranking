// 実行: node --experimental-strip-types --test src/features/boss/engine.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  computeDamage, computeStats, itemBonus, receiveItem, rollStars, smallBossKm, starOdds, teamHp, weeklyMapPieces,
  type DamageInput,
} from './engine.ts';

const zero = { konjou: 0, stamina: 0, kire: 0 };
const base: DamageInput = {
  distanceKm: 10, onCourseKm: 0, fast: false, level: 0, stats: zero, gearBonus: 0, mode: 'solo', weakness: false, rookie: false,
};

test('上乗せなしは1kmで10ダメージ。皇居3周(15km)でソロ本気150をちょうど削れる', () => {
  assert.equal(computeDamage({ ...base, distanceKm: 15 }).total, 150);
});

test('走った距離に比例する（3周すれば約3倍）', () => {
  const one = computeDamage({ ...base, distanceKm: 5 }).total;
  const three = computeDamage({ ...base, distanceKm: 15 }).total;
  assert.equal(three, one * 3);
});

test('レベル・ステータスは合計+30%、装備は+30%が上限で、合わせて約1.7倍', () => {
  const full = { konjou: 1, stamina: 1, kire: 1 };
  const d = computeDamage({ ...base, distanceKm: 100, level: 99, stats: full, fast: true, gearBonus: 0.9 });
  assert.ok(d.levelAndStats <= 0.3 + 1e-9);
  assert.equal(d.gear, 0.3);
  assert.ok(d.total <= 100 * 10 * 1.3 * 1.3 + 1e-6);
});

test('コースの上を走ると+10%。近所からの参加は1/3でコースのボーナスなし', () => {
  assert.equal(computeDamage({ ...base, onCourseKm: 10 }).total, 110);
  assert.equal(computeDamage({ ...base, mode: 'remote', onCourseKm: 10 }).total, Math.round((100 / 3) * 10) / 10);
});

test('ルーキー補正はチーム戦だけ', () => {
  assert.equal(computeDamage({ ...base, rookie: true }).total, 100);
  assert.equal(computeDamage({ ...base, mode: 'team', rookie: true }).total, 150);
});

test('チームのHPは2〜3倍', () => {
  assert.equal(teamHp(1), 300);
  assert.equal(teamHp(3), 300);
  assert.equal(teamHp(10), 450);
  assert.equal(teamHp(20), 450);
  assert.ok(teamHp(6) > 300 && teamHp(6) < 450);
});

test('ステータスは条件の半分で半分', () => {
  assert.deepEqual(computeStats({ runDays28: 8, km28: 50, fastDays28: 4 }), { konjou: 0.5, stamina: 0.5, kire: 0.5 });
});

test('★の確率は合計1、倒した回数で高い★が出やすくなる', () => {
  for (const n of [0, 4, 10, 20, 50]) assert.ok(Math.abs(starOdds(n).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(starOdds(0)[4], 0.03);
  assert.equal(starOdds(25)[4], 0.1);
  assert.ok(starOdds(12)[4] > 0.03 && starOdds(12)[4] < 0.1);
});

test('★の抽選：2回引きは良い方', () => {
  const seq = [0.0, 0.99];
  let i = 0;
  assert.equal(rollStars(0, () => seq[i++], true), 5);
  assert.equal(rollStars(0, () => 0.0), 1);
});

test('★の効果とご当地の+3%', () => {
  assert.equal(itemBonus('rare', 1, false), 0.03);
  assert.equal(itemBonus('rare', 5, true), 0.09);
  assert.equal(itemBonus('epic', 5, false), 0.07);
});

test('同じか下の★はかけらになる', () => {
  assert.deepEqual(receiveItem(null, 2), { stars: 2, shard: false });
  assert.deepEqual(receiveItem(2, 4), { stars: 4, shard: false });
  assert.deepEqual(receiveItem(4, 4), { stars: 4, shard: true });
});

test('小ボスのHPと地図のかけら', () => {
  assert.equal(smallBossKm(40, true), 3);
  assert.equal(smallBossKm(4, false), 5);
  assert.equal(smallBossKm(30, false), 15);
  assert.equal(smallBossKm(100, false), 30);
  assert.equal(weeklyMapPieces(true, 3), 2);
  assert.equal(weeklyMapPieces(false, 2), 0);
});
