import assert from 'node:assert/strict';
import { test } from 'node:test';

import { distanceM, type TrackPoint } from './tracker.pure.ts';

const p = (lat: number, lng: number, t: number, acc: number | null = 5): TrackPoint => ({ lat, lng, t, acc });

test('1km ほど北へ進むと約1000m', () => {
  const d = distanceM([p(35, 139, 0), p(35.009, 139, 300_000)]);
  assert.ok(Math.abs(d - 1000) < 5, String(d));
});
test('精度の悪い点は数えない', () => {
  assert.equal(distanceM([p(35, 139, 0), p(35.01, 139, 1000, 200)]), 0);
});
test('ありえない速さの飛びは数えない', () => {
  assert.equal(distanceM([p(35, 139, 0), p(35.1, 139, 1000)]), 0);
});
