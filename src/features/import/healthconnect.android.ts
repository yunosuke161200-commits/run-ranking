import {
  aggregateRecord,
  ExerciseType,
  getSdkStatus,
  initialize,
  readRecords,
  requestExerciseRoute,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import type { RunRecord } from './common';

export const available = true;

async function ready() {
  const status = await getSdkStatus();
  if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) throw new Error('health_connect_unavailable');
  return initialize();
}

/** ヘルスコネクトの読み取り許可を求める */
export async function requestHealthPermission() {
  await ready();
  const granted = await requestPermission([
    { accessType: 'read', recordType: 'ExerciseSession' },
    { accessType: 'read', recordType: 'Distance' },
    { accessType: 'read', recordType: 'ElevationGained' },
    { accessType: 'read', recordType: 'Steps' },
    { accessType: 'read', recordType: 'HeartRate' },
    { accessType: 'read', recordType: 'RestingHeartRate' },
  ]);
  return granted.length > 0;
}

/**
 * since以降に始まったランニングを読む。
 * ヘルスコネクトにはアンカーがないので、呼ぶ側が7日さかのぼって読む（重複はサーバーが記録IDで弾く）
 */
export async function readRuns(since: Date, _anchor: string | null): Promise<{ runs: RunRecord[]; anchor: string | null }> {
  await ready();
  const { records } = await readRecords('ExerciseSession', {
    timeRangeFilter: { operator: 'after', startTime: since.toISOString() },
  });
  const runs = records.filter((r) => r.exerciseType === ExerciseType.RUNNING);
  const out: RunRecord[] = [];
  for (const s of runs) {
    const range = { operator: 'between' as const, startTime: s.startTime, endTime: s.endTime };
    const [dist, elev, steps, hr] = await Promise.all([
      aggregateRecord({ recordType: 'Distance', timeRangeFilter: range }).catch(() => null),
      aggregateRecord({ recordType: 'ElevationGained', timeRangeFilter: range }).catch(() => null),
      aggregateRecord({ recordType: 'Steps', timeRangeFilter: range }).catch(() => null),
      aggregateRecord({ recordType: 'HeartRate', timeRangeFilter: range }).catch(() => null),
    ]);
    const id = s.metadata?.id ?? `${s.startTime}`;
    const route = await requestExerciseRoute(id).catch(() => []);
    const start = new Date(s.startTime);
    const end = new Date(s.endTime);
    const minutes = Math.max((end.getTime() - start.getTime()) / 60000, 1 / 60);
    const stepCount = steps && 'COUNT_TOTAL' in steps ? Number(steps.COUNT_TOTAL) : null;
    out.push({
      source: 'health_connect',
      sourceId: id,
      startedAt: start,
      endedAt: end,
      distanceM: dist && 'DISTANCE' in dist ? dist.DISTANCE.inMeters : 0,
      elevationM: elev && 'ELEVATION_GAINED_TOTAL' in elev ? (elev.ELEVATION_GAINED_TOTAL as { inMeters: number }).inMeters : 0,
      avgCadence: stepCount ? stepCount / minutes : null,
      avgHr: hr && 'BPM_AVG' in hr ? Number(hr.BPM_AVG) || null : null,
      steps: stepCount || null,
      isManual: s.metadata?.recordingMethod === 3, // 手入力
      route: route.length ? route.map((p) => ({ lat: p.latitude, lon: p.longitude, t: new Date(p.time).getTime(), alt: p.altitude?.inMeters })) : null,
      title: s.title ?? null,
    });
  }
  return { runs: out, anchor: null };
}

export async function readRestingHr(): Promise<number | null> {
  await ready();
  const since = new Date(Date.now() - 14 * 86400_000).toISOString();
  const { records } = await readRecords('RestingHeartRate', {
    timeRangeFilter: { operator: 'after', startTime: since },
    ascendingOrder: false,
    pageSize: 1,
  }).catch(() => ({ records: [] as { beatsPerMinute: number }[] }));
  return records[0]?.beatsPerMinute ?? null;
}
