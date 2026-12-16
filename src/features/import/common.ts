import { supabase } from '@/lib/supabase';

export type Source = 'healthkit' | 'health_connect' | 'coros';

export type RoutePoint = { lat: number; lon: number; t: number /* ms */; alt?: number | null /* m */ };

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
  /** ウォッチやアプリで付けた記録の名前（なければnull） */
  title?: string | null;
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
 * - 時速25km超が60秒以上続いた部分は「乗り物に乗っていた部分」として距離と時間から除く
 *   （下山後のバスなど。記録ごと消さずに、走った部分だけ残す）
 * - それ以外で秒速12m超の区間（GPSの飛び）は距離から除く
 * - 時速25km超が続いた最長の秒数
 * - 10mごとに間引いたルート（乗り物の部分は入れない）
 */
export function analyzeRoute(points: RoutePoint[]) {
  const VEHICLE_V = 25 / 3.6;
  const VEHICLE_MIN_S = 60;
  let jumps = 0;
  let total = 0;
  let maxFastRun = 0;
  let vehicleM = 0;
  let vehicleS = 0;
  // 区間ごとに「速いかどうか」を出しておき、速い区間がまとまって60秒以上続くかを見る
  const segs = [] as { d: number; dt: number; fast: boolean }[];
  for (let i = 1; i < points.length; i++) {
    const d = haversine(points[i - 1], points[i]);
    const dt = Math.max(0, (points[i].t - points[i - 1].t) / 1000);
    total += d;
    segs.push({ d, dt, fast: dt > 0 && d / dt > VEHICLE_V });
  }
  const inVehicle = new Array(segs.length).fill(false) as boolean[];
  for (let i = 0; i < segs.length; ) {
    if (!segs[i].fast) {
      i++;
      continue;
    }
    let j = i;
    let s = 0;
    let m = 0;
    while (j < segs.length && segs[j].fast) {
      s += segs[j].dt;
      m += segs[j].d;
      j++;
    }
    maxFastRun = Math.max(maxFastRun, s);
    if (s >= VEHICLE_MIN_S) {
      vehicleM += m;
      vehicleS += s;
      for (let k = i; k < j; k++) inVehicle[k] = true;
    }
    i = j;
  }
  const thinned: RoutePoint[] = points.length ? [points[0]] : [];
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (!inVehicle[i] && g.dt > 0 && g.d / g.dt > 12) jumps += g.d;
    const b = points[i + 1];
    if (inVehicle[i]) continue;
    if (haversine(thinned[thinned.length - 1], b) >= 10) thinned.push(b);
  }
  const last = points[points.length - 1];
  if (points.length > 1 && !inVehicle[segs.length - 1] && thinned[thinned.length - 1] !== last) thinned.push(last);
  return {
    removedM: jumps,
    totalM: total,
    maxFastRunS: Math.round(maxFastRun),
    vehicleM: Math.round(vehicleM),
    vehicleS: Math.round(vehicleS),
    thinned,
  };
}

/** サーバーに1件送る。チェックと集計はサーバー側（ingest_activity）で行う */
export async function uploadRun(r: RunRecord) {
  if (!supabase) throw new Error('not_configured');
  let distance = r.distanceM;
  let maxFast = 0;
  let vehicleM = 0;
  let vehicleS = 0;
  let route: object | null = null;
  if (r.route && r.route.length >= 2) {
    const a = analyzeRoute(r.route);
    // ウォッチの距離からも、GPSの飛びと乗り物の部分を引く
    distance = Math.max(0, distance - a.removedM - a.vehicleM);
    maxFast = a.maxFastRunS;
    vehicleM = a.vehicleM;
    vehicleS = a.vehicleS;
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
    p_vehicle_m: vehicleM,
    p_vehicle_s: vehicleS,
    p_title: r.title ?? null,
  });
  if (error) throw error;
}
