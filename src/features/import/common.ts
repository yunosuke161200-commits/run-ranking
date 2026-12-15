import { supabase } from '@/lib/supabase';

export type Source = 'healthkit' | 'health_connect' | 'coros';

export type RoutePoint = { lat: number; lon: number; t: number /* ms */ };

/** 取り込み元に関係なくそろえた1回分のラン */
export type RunRecord = {
  source: Source;
  sourceId: string;
  startedAt: Date;
  endedAt: Date;
  distanceM: number;
  elevationM: number;
  avgCadence: number | null; // 歩/分
  avgHr: number | null;
  steps: number | null;
  isManual: boolean;
  route: RoutePoint[] | null;
};

const R = 6371000;
export function haversine(a: RoutePoint, b: RoutePoint) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * GPSの点を調べる（詳細設計書 2章の2と6）
 * - 秒速12m超の区間は距離から除く
 * - 時速25km超が続いた最長の秒数
 * - 10mごとに間引いたルート
 */
export function analyzeRoute(points: RoutePoint[]) {
  let removed = 0;
  let total = 0;
  let fastRun = 0;
  let maxFastRun = 0;
  const thinned: RoutePoint[] = points.length ? [points[0]] : [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = haversine(a, b);
    const dt = (b.t - a.t) / 1000;
    total += d;
    const v = dt > 0 ? d / dt : 0;
    if (v > 12) removed += d;
    if (v > 25 / 3.6) {
      fastRun += dt;
      maxFastRun = Math.max(maxFastRun, fastRun);
    } else fastRun = 0;
    if (haversine(thinned[thinned.length - 1], b) >= 10) thinned.push(b);
  }
  if (points.length > 1 && thinned[thinned.length - 1] !== points[points.length - 1]) thinned.push(points[points.length - 1]);
  return { removedM: removed, totalM: total, maxFastRunS: Math.round(maxFastRun), thinned };
}

/** サーバーに1件送る。チェックと集計はサーバー側（ingest_activity）で行う */
export async function uploadRun(r: RunRecord) {
  if (!supabase) throw new Error('not_configured');
  let distance = r.distanceM;
  let maxFast = 0;
  let route: object | null = null;
  if (r.route && r.route.length >= 2) {
    const a = analyzeRoute(r.route);
    distance = Math.max(0, distance - a.removedM);
    maxFast = a.maxFastRunS;
    // 3つ目の値は走り始めからの秒数（区間タイムの計算に使う。保存はしない）
    const t0 = a.thinned[0]?.t ?? 0;
    if (a.thinned.length >= 2) route = { type: 'LineString', coordinates: a.thinned.map((p) => [p.lon, p.lat, Math.round((p.t - t0) / 100) / 10]) };
  }
  const { error } = await supabase.rpc('ingest_activity', {
    p_source: r.source,
    p_source_id: r.sourceId,
    p_started_at: r.startedAt.toISOString(),
    p_ended_at: r.endedAt.toISOString(),
    p_distance_m: Math.round(distance * 10) / 10,
    p_elevation_gain_m: Math.round(r.elevationM * 10) / 10,
    p_avg_cadence: r.avgCadence === null ? null : Math.round(r.avgCadence),
    p_avg_hr: r.avgHr === null ? null : Math.round(r.avgHr),
    p_steps: r.steps === null ? null : Math.round(r.steps),
    p_is_manual: r.isManual,
    p_max_speed_run_s: maxFast,
    p_route: route,
  });
  if (error) throw error;
}
