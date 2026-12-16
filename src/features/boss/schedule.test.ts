// 実行: node --experimental-strip-types --test src/features/boss/schedule.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HURRY_MS, bossWindow, fmtClock, fmtShort, windowOfDay } from './schedule.ts';

const IDS = ['kokyo', 'komazawa', 'gaien', 'sumida', 'odaiba', 'kiba', 'hikarigaoka', 'kinuta', 'mizumoto'];
const T = Date.UTC(2026, 11, 16, 3, 0, 0); // 日本時間 12/16 12:00

test('毎日の時間帯は朝5時〜夜10時に始まり、3〜12時間', () => {
  for (const id of IDS) {
    for (let d = 20000; d < 20060; d++) {
      const w = windowOfDay(id, d);
      const startJstH = ((w.start + 9 * 3600_000) % 86400_000) / 3600_000;
      assert.ok(startJstH >= 5 && startJstH < 22, `${id} ${d} ${startJstH}`);
      const len = (w.end - w.start) / 3600_000;
      assert.ok(len >= 3 && len <= 12);
    }
  }
});

test('同じ時刻なら誰が見ても同じ', () => {
  for (const id of IDS) assert.deepEqual(bossWindow(id, T), bossWindow(id, T));
});

test('出現中なら残り時間、いないなら出現までの時間。いないときは次の時間帯が未来にある', () => {
  for (const id of IDS) {
    for (let k = 0; k < 200; k++) {
      const now = T + k * 37 * 60_000;
      const w = bossWindow(id, now);
      if (w.phase === 'lock') {
        assert.ok(w.start > now);
        assert.equal(w.msLeft, w.start - now);
      } else {
        assert.ok(w.start <= now && now < w.end);
        assert.equal(w.msLeft, w.end - now);
        assert.equal(w.phase === 'hurry', w.msLeft < HURRY_MS);
      }
    }
  }
});

test('1日のうちに、どのボスも一度は出る', () => {
  for (const id of IDS) {
    let seen = false;
    for (let m = 0; m < 24 * 60; m += 15) if (bossWindow(id, T + m * 60_000).phase !== 'lock') seen = true;
    assert.ok(seen, id);
  }
});

test('入門ボスはいつでもいる', () => {
  const w = bossWindow('yoyogi', T, true);
  assert.equal(w.phase, 'always');
  assert.ok(w.msLeft > 0);
});

test('時間の書き方', () => {
  assert.equal(fmtClock(65_000), '1:05');
  assert.equal(fmtClock(3600_000 + 2 * 60_000 + 3000), '1:02:03');
  assert.equal(fmtClock(2 * 86400_000 + 5 * 3600_000), '2日5時間');
  assert.equal(fmtShort(45 * 60_000), '45分');
  assert.equal(fmtShort(3 * 3600_000 + 12 * 60_000), '3時間12分');
});
