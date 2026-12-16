import {
  queryQuantitySamples,
  queryWorkoutSamplesWithAnchor,
  requestAuthorization,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';

import type { RunRecord } from './common';

const READ = [
  'HKWorkoutTypeIdentifier',
  'HKWorkoutRouteTypeIdentifier',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierRestingHeartRate',
] as const;

export const available = true;

/** ヘルスケアの読み取り許可を求める（S-01、S-55） */
export async function requestHealthPermission() {
  return requestAuthorization({ toRead: READ });
}

type Workout = Awaited<ReturnType<typeof queryWorkoutSamplesWithAnchor>>['workouts'][number];

/**
 * 前回から新しく増えたランニングを読む（アンカー付きの読み取り）。
 * 日付で区切らないので、24時間を超える大会や、山から下りて数日後にウォッチを同期した記録も拾える。
 * アンカーがない初回だけ since 以降の記録を読む
 */
export async function readRuns(since: Date, anchor: string | null): Promise<{ runs: RunRecord[]; anchor: string | null }> {
  const res = await queryWorkoutSamplesWithAnchor({
    limit: 0,
    ...(anchor ? { anchor } : {}),
    filter: anchor ? { workoutActivityType: WorkoutActivityType.running } : { workoutActivityType: WorkoutActivityType.running, date: { startDate: since } },
  });
  const out: RunRecord[] = [];
  for (const w of res.workouts) out.push(await toRun(w));
  return { runs: out, anchor: res.newAnchor ?? null };
}

async function toRun(w: Workout): Promise<RunRecord> {
  const start = new Date(w.startDate);
  const end = new Date(w.endDate);
  const minutes = Math.max((end.getTime() - start.getTime()) / 60000, 1 / 60);
  const meta = (w.metadata ?? {}) as Record<string, unknown>;
  const elev = meta.HKElevationAscended as { quantity: number; unit: string } | undefined;
  const [steps, hr, routes] = await Promise.all([
    w.getStatistic('HKQuantityTypeIdentifierStepCount', 'count').catch(() => undefined),
    w.getStatistic('HKQuantityTypeIdentifierHeartRate', 'count/min').catch(() => undefined),
    w.getWorkoutRoutes().catch(() => []),
  ]);
  const stepCount = steps?.sumQuantity?.quantity ?? null;
  const distanceM =
    w.totalDistance?.unit === 'km' ? w.totalDistance.quantity * 1000 : w.totalDistance?.unit === 'mi' ? w.totalDistance.quantity * 1609.344 : w.totalDistance?.quantity ?? 0;
  const route = routes.flatMap((r) => r.locations.map((l) => ({ lat: l.latitude, lon: l.longitude, t: new Date(l.date).getTime(), alt: l.altitude })));
  // ウォッチ側で付けた名前（例「高尾山トレイル」）があれば使う
  const title = typeof meta.HKWorkoutBrandName === 'string' ? meta.HKWorkoutBrandName : typeof meta.title === 'string' ? (meta.title as string) : null;
  return {
    source: 'healthkit',
    sourceId: w.uuid,
    startedAt: start,
    endedAt: end,
    distanceM,
    elevationM: elev ? (elev.unit === 'cm' ? elev.quantity / 100 : elev.quantity) : 0,
    avgCadence: stepCount !== null ? stepCount / minutes : null,
    avgHr: hr?.averageQuantity?.quantity ?? null,
    steps: stepCount,
    isManual: meta.HKWasUserEntered === true,
    route: route.length ? route : null,
    title,
  };
}

/** 安静時心拍（不正チェックの基準に使う） */
export async function readRestingHr(): Promise<number | null> {
  const s = await queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', { limit: 1, ascending: false, unit: 'count/min' }).catch(() => []);
  return s[0]?.quantity ?? null;
}
