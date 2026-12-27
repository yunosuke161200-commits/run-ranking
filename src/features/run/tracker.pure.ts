// 位置の点列から距離を出す計算（RNに依存しないのでテストできる）
export type TrackPoint = { lat: number; lng: number; t: number; acc: number | null };

/** 精度が悪い点は捨てる（m） */
const MAX_ACCURACY = 50;
/** 歩き・走りでありえない速さ（m/s）。約 11m/s = 時速40km */
const MAX_SPEED = 11;

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 点列から距離（m）を出す。精度の悪い点・ありえない速さの飛びは数えない */
export function distanceM(points: TrackPoint[]): number {
  let total = 0;
  let prev: TrackPoint | null = null;
  for (const p of points) {
    if (p.acc != null && p.acc > MAX_ACCURACY) continue;
    if (prev) {
      const d = haversineM(prev, p);
      const dt = (p.t - prev.t) / 1000;
      if (dt > 0 && d / dt <= MAX_SPEED) total += d;
      else if (dt > 0) continue; // 飛んだ点は基準にしない
    }
    prev = p;
  }
  return total;
}
