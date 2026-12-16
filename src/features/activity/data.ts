import { SEGMENT_NAMES, SEGMENT_TIMES } from '@/features/segment/data';
import { allRuns, findRun, FOLLOWING, LEAGUE_ID, LEAGUE_NAME, leagueIds, ME, person, runsOf } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type Geo = { type: 'LineString'; coordinates: number[][] } | { type: 'MultiLineString'; coordinates: number[][][] } | null;

export type ActivityDetail = {
  id: string; user_id: string; is_me: boolean; source: string; started_at: string; duration_s: number; distance_m: number;
  elevation_gain_m: number; avg_hr: number | null; avg_cadence: number | null; check_kind: 'full' | 'simple';
  status: 'accepted' | 'pending' | 'excluded'; status_reason: string | null; xp: number | null;
  name: string; avatar_color: number; avatar_url: string | null; title: string | null; home_mask_m: number | null;
  route: Geo;
  segments: { name: string; time: number; rank: number; runners: number; king: string | null; pb: boolean }[];
  checkpoints: { name: string; bonus: number }[];
  likes: number; liked: boolean;
  stamps: { stamp: Stamp; count: number; mine: boolean }[];
  event: { title: string; place: string; runners: number } | null;
  comments: { id: string; name: string; avatar_color: number; text: string; mine: boolean }[];
  /** 順位には入ったが一部を調整した記録のお知らせ（vehicle_part / elevation_cap） */
  notes?: string[];
};

export type Stamp = 'nice' | 'otsukare' | 'sugoi' | 'fight';
export const STAMPS: { key: Stamp; label: string }[] = [
  { key: 'nice', label: 'ナイスラン' }, { key: 'otsukare', label: 'おつかれ' }, { key: 'sugoi', label: 'すごい' }, { key: 'fight', label: 'ファイト' },
];

export type FeedItem = {
  id: string; user_id: string; nickname: string; avatar_color: number; avatar_url: string | null; started_at: string;
  distance_m: number; duration_s: number; elevation_gain_m: number; check_kind: string; likes: number; comments: number; liked: boolean; route: Geo;
  team_id: string | null; team: string | null;
  /** その人のはじめての記録（フィードで目立たせて応援を集める） */
  first_run?: boolean;
  /** この記録で戦ったボスの結果（討伐カードの飾り） */
  boss?: FeedBoss | null;
};
export type FeedBoss = {
  boss_id: string; name: string; status: 'defeated' | 'done' | 'failed'; mode: 'solo' | 'team' | 'remote';
  damage: number | null; item: string | null; stars: number | null; raid_defeated: boolean | null;
};

/** 見本：ボスと戦った記録（人ごとに最新の1本） */
const SAMPLE_BOSS_RUN: Record<string, FeedBoss> = {
  me: { boss_id: 'yoyogi', name: '代々木の大もみ', status: 'defeated', mode: 'solo', damage: 41, item: 'もみの葉キャップ', stars: 4, raid_defeated: null },
  u3: { boss_id: 'komazawa', name: '駒沢の塔番', status: 'done', mode: 'team', damage: 64, item: null, stars: null, raid_defeated: false },
};

/** 試作の地図に近い見本のルート（多摩川沿い） */
const sampleRoute: Geo = {
  type: 'LineString',
  coordinates: [[139.6265, 35.6105], [139.6300, 35.6090], [139.6345, 35.6060], [139.6400, 35.6025], [139.6455, 35.5990], [139.6500, 35.5975], [139.6520, 35.5990], [139.6490, 35.6010], [139.6420, 35.6045], [139.6350, 35.6080], [139.6290, 35.6100]],
};

const sampleDetail: ActivityDetail = {
  id: 'a1', user_id: 'me', is_me: true, source: 'healthkit', started_at: new Date().toISOString(), duration_s: 3168, distance_m: 10200,
  elevation_gain_m: 92, avg_hr: 148, avg_cadence: 176, check_kind: 'full', status: 'accepted', status_reason: null, xp: 120,
  name: 'ゆう', avatar_color: 7, avatar_url: null, title: '30日連続', home_mask_m: 500, route: sampleRoute,
  segments: [
    { name: '多摩川堤防 2km', time: 511, rank: 2, runners: 9, king: 'みさき', pb: true },
    { name: '二子玉の坂 0.6km', time: 182, rank: 5, runners: 9, king: 'りょう', pb: false },
  ],
  checkpoints: [{ name: '丸子橋', bonus: 50 }],
  likes: 12, liked: false,
  stamps: [{ stamp: 'nice', count: 5, mine: false }, { stamp: 'sugoi', count: 3, mine: false }, { stamp: 'otsukare', count: 1, mine: false }],
  event: { title: '土曜朝練 15km', place: '二子玉川駅 東口', runners: 6 },
  comments: [
    { id: 'c1', name: 'たけし', avatar_color: 0, text: '朝から10kmナイス！週末は負けないよ', mine: false },
    { id: 'c2', name: 'みさき', avatar_color: 1, text: '堤防の区間、あと6秒で抜かれるところだった…', mine: false },
  ],
};

const hashOf = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

/** 見本：記録の一覧から記録の詳細を作る */
function sampleActivity(id: string): ActivityDetail {
  if (id === 'held-u4') {
    // 自動チェックで保留になった記録（ランキングには入っていない）
    const d = structuredClone(sampleDetail);
    return { ...d, id, user_id: 'u4', is_me: false, name: 'ケンタ', avatar_color: 2, title: null, xp: null, home_mask_m: null,
      started_at: new Date(Date.now() - 20 * 3600_000).toISOString(), distance_m: 15000, duration_s: 2400, elevation_gain_m: 31,
      status: 'pending', status_reason: 'pace', segments: [], checkpoints: [], event: null, stamps: [], likes: 0, comments: [] };
  }
  const r = findRun(id) ?? runsOf(ME)[0];
  const p = person(r.userId)!;
  const d = structuredClone(sampleDetail);
  const isMe = r.userId === ME;
  const board = (seg: string) => SEGMENT_TIMES[seg] ?? [];
  // 練習会の日（土曜の朝）に走った記録だけ「練習会で走りました」を付ける
  const j = new Date(new Date(r.startedAt).getTime() + 9 * 3600_000);
  const onEvent = p.league && j.getUTCDay() === 6 && j.getUTCHours() < 10;
  Object.assign(d, {
    id: r.id, user_id: r.userId, is_me: isMe, started_at: r.startedAt, duration_s: r.durationS, distance_m: r.distanceM, elevation_gain_m: r.elevationM,
    name: p.name, avatar_color: p.color, title: p.title, xp: isMe ? 60 + Math.round(r.durationS / 60) : null, home_mask_m: isMe ? 500 : null,
    route: hashOf(r.id) % 2 ? sampleRoute : sampleFeedRoutes[hashOf(r.id) % sampleFeedRoutes.length],
    segments: r.segments.map((sid) => {
      const b = board(sid);
      const mine = b.find((x) => x[0] === r.userId);
      return { name: SEGMENT_NAMES[sid], time: mine?.[3] ?? 0, rank: mine ? b.indexOf(mine) + 1 : b.length, runners: b.length, king: b[0]?.[1] ?? null, pb: isMe && sid === 's1' && r.id === runsOf(ME)[0].id };
    }).filter((x) => x.time > 0),
    checkpoints: r.distanceM >= 8000 && p.league ? [{ name: '丸子橋', bonus: 50 }] : [],
    event: onEvent ? { title: '土曜朝練 15km', place: '二子玉川駅 東口', runners: 6 } : null,
  });
  if (!isMe) d.comments = [{ id: 'c9', name: 'ケンタ', avatar_color: 2, text: 'ナイスペース！', mine: false }];
  return d;
}

export async function loadActivity(id: string): Promise<ActivityDetail> {
  if (!supabase) return sampleActivity(id);
  const [{ data, error }, extra] = await Promise.all([
    supabase.rpc('activity_detail', { act: id }),
    supabase.rpc('activity_detail_extra', { act: id }),
  ]);
  if (error) throw error;
  const d = data as ActivityDetail;
  const x = (extra.data ?? null) as { notes: string[] | null; title: string | null } | null;
  return { ...d, notes: x?.notes ?? [], title: d.title ?? x?.title ?? null };
}

export async function setLike(activityId: string, on: boolean) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  if (on) {
    const { error } = await supabase.from('cheers').insert({ activity_id: activityId, user_id: me });
    if (error) throw error;
  } else {
    const { error } = await supabase.from('cheers').delete().eq('activity_id', activityId).eq('user_id', me).is('comment', null).is('stamp', null);
    if (error) throw error;
  }
}

/** 応援スタンプを付ける・外す */
export async function setStamp(activityId: string, stamp: Stamp, on: boolean) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = on
    ? await supabase.from('cheers').insert({ activity_id: activityId, user_id: me, stamp })
    : await supabase.from('cheers').delete().eq('activity_id', activityId).eq('user_id', me).eq('stamp', stamp);
  if (error) throw error;
}

export async function addComment(activityId: string, text: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('cheers').insert({ activity_id: activityId, user_id: me, comment: text.slice(0, 60) });
  if (error) throw error;
}

export async function reportActivity(activityId: string, reason: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('reports').insert({ reporter_id: me, target_type: 'activity', target_id: activityId, reason });
  if (error && error.code !== '23505') throw error; // 同じ記録への2回目は無視
}

/** フィードの見本ルート（形がそれぞれ違うように） */
const loop = (cx: number, cy: number, rx: number, ry: number, n: number, wob: number): number[][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + Math.cos(t) * rx * (1 + wob * Math.sin(t * 3)), cy + Math.sin(t) * ry * (1 + wob * Math.cos(t * 2))];
  });
const sampleFeedRoutes: Geo[] = [
  { type: 'LineString', coordinates: loop(139.633, 35.612, 0.014, 0.008, 40, 0.12) },
  { type: 'LineString', coordinates: [[139.618, 35.618], [139.624, 35.615], [139.629, 35.611], [139.634, 35.608], [139.640, 35.604], [139.645, 35.600], [139.650, 35.598], [139.646, 35.597], [139.640, 35.601], [139.634, 35.605], [139.628, 35.609], [139.622, 35.613], [139.618, 35.616]] },
  sampleRoute,
  { type: 'LineString', coordinates: [[139.610, 35.620], [139.618, 35.622], [139.626, 35.621], [139.632, 35.617], [139.638, 35.615], [139.646, 35.616], [139.654, 35.612], [139.660, 35.606], [139.664, 35.600], [139.668, 35.596]] },
  { type: 'LineString', coordinates: loop(139.640, 35.605, 0.006, 0.005, 24, 0.2) },
];

export async function loadFeed(): Promise<FeedItem[]> {
  if (!supabase) {
    // チームの仲間とフォロー中の人の最近の記録（自分のも含む）
    const ids = new Set([...leagueIds(), ...FOLLOWING]);
    return allRuns().filter((r) => ids.has(r.userId)).slice(0, 10).map((r, i) => {
      const p = person(r.userId)!;
      return {
        id: r.id, user_id: r.userId, nickname: p.name, avatar_color: p.color, avatar_url: null, started_at: r.startedAt,
        distance_m: r.distanceM, duration_s: r.durationS, elevation_gain_m: r.elevationM, check_kind: 'full',
        likes: 3 + (hashOf(r.id) % 12), comments: hashOf(r.id) % 3, liked: i === 1,
        route: sampleFeedRoutes[hashOf(r.id) % sampleFeedRoutes.length],
        team_id: p.league ? LEAGUE_ID : null, team: p.league ? LEAGUE_NAME : null,
        first_run: p.since !== undefined && runsOf(r.userId).at(-1)?.id === r.id,
        boss: SAMPLE_BOSS_RUN[r.userId] && runsOf(r.userId)[0]?.id === r.id ? SAMPLE_BOSS_RUN[r.userId] : null,
      };
    });
  }
  const { data, error } = await supabase.rpc('feed', { before: null, max_rows: 30 });
  if (error) throw error;
  return (data as FeedItem[]).map((f) => ({
    ...f, distance_m: Number(f.distance_m), likes: Number(f.likes), comments: Number(f.comments),
    boss: f.boss ? { ...f.boss, damage: f.boss.damage == null ? null : Number(f.boss.damage) } : null,
  }));
}

export const SOURCE_LABEL: Record<string, string> = { healthkit: 'ヘルスケア', health_connect: 'ヘルスコネクト', coros: 'COROS' };
export const REASON_LABEL: Record<string, string> = {
  manual: '手入力の記録は順位に入りません',
  pace: 'この距離では世界記録より速いペースのため保留にしました。管理者が確認すると順位に入ります',
  outlier: 'ふだんのペースより大きく速いため保留にしました。管理者が確認すると順位に入ります',
  vehicle_part: '乗り物に乗っていたと思われる部分を、距離と時間から除きました。残りは順位に入っています',
  elevation_cap: '登りの速さが人の限界を超えている部分があったため、その分の獲得標高を数えていません',
  cadence: 'ペースに対して歩数が少ないため、乗り物の可能性があると判定しました',
  heart_rate: '心拍が低めのため、管理者が確認中です',
  duplicate: '同じ時間帯に別の記録があるため、こちらは数えていません',
  admin: '管理者の判断で順位から外れました',
};
