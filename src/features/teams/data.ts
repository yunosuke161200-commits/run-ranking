import { LEAGUE_ID, leagueAvgKm, leagueIds, person, rangeOf } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

/** チーム探し・紹介ページで見せるチームの情報 */
export type PublicTeam = {
  id: string;
  name: string;
  area: string | null;
  description: string | null;
  member_count: number;
  max_members: number;
  /** open：すぐ参加できる／approval：管理者の承認がいる */
  join_mode: 'open' | 'approval';
  beginner_welcome: boolean;
  /** ペースの目安（秒/km）。速いほう・ゆっくりなほう。なければnull */
  pace_fast_s: number | null;
  pace_slow_s: number | null;
  owner: { id: string; name: string; avatar_color: number; avatar_url: string | null };
  /** 主催からのひとこと（お知らせ） */
  owner_message: string | null;
  /** 今週の1人あたり平均距離（km） */
  week_avg_km: number;
  /** アプリ全体のチーム順位（今週・1人あたり平均）。公開チームでなければnull */
  rank: number | null;
  next_event: { title: string; starts_at: string; place: string; beginner_ok: boolean; distance_km: number | null } | null;
  members: { id: string; name: string; avatar_color: number; avatar_url: string | null }[];
  my_status: 'member' | 'pending' | null;
};

export type TeamRankRow = { id: string; name: string; area: string | null; member_count: number; avg_km: number; total_km: number; rank: number; mine: boolean; beginner_welcome: boolean };
export type TeamFilter = 'all' | 'beginner' | 'open';

/** ペースの目安を「6'30"〜8'00"/km」の形で */
export function paceRange(fast: number | null, slow: number | null) {
  const f = (s: number) => `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}"`;
  if (fast && slow) return `${f(fast)}〜${f(slow)}/km`;
  if (slow) return `${f(slow)}/kmより速ければOK`;
  if (fast) return `${f(fast)}/kmくらいから`;
  return null;
}

// ---- 見本 ----
const P = (id: string, name: string, c: number) => ({ id, name, avatar_color: c, avatar_url: null });
const day = (n: number, h: number, m = 0) => {
  const j = new Date(Date.now() + 9 * 3600_000);
  return new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate() + n, h - 9, m)).toISOString();
};
const nextDow = (dow: number) => {
  const j = new Date(Date.now() + 9 * 3600_000);
  return (dow - j.getUTCDay() + 7) % 7 || 7;
};

let sampleTeams: PublicTeam[] = [
  {
    id: 'sample', name: '多摩川ランナーズ', area: '二子玉川〜丸子橋', description: '土曜朝7時に二子玉川で練習会。平日は各自で走って、このランキングで競っています。',
    member_count: 9, max_members: 100, join_mode: 'approval', beginner_welcome: false, pace_fast_s: 300, pace_slow_s: 360,
    owner: P('u1', 'たけし', 0), owner_message: '冬の対抗戦、今週が山場です。土曜の朝練でまとめて距離を稼ぎましょう。',
    week_avg_km: 31.2, rank: 3, next_event: { title: '土曜朝練 15km', starts_at: day(nextDow(6), 7), place: '二子玉川駅 東口', beginner_ok: false, distance_km: 15 },
    members: [P('u1', 'たけし', 0), P('me', 'ゆう', 7), P('u3', 'みさき', 1), P('u4', 'ケンタ', 2), P('u5', 'さとみ', 3), P('u6', 'りょう', 6), P('u7', 'あや', 5), P('u8', 'こうじ', 4), P('u9', 'なお', 2)],
    my_status: 'member',
  },
  {
    id: 't5', name: '二子玉はじめてラン部', area: '二子玉川・兵庫島公園', description: '走り始めて1年以内の人が中心のチームです。歩いてもOK、ゆっくり5kmから。走ったあとはみんなでお茶します。',
    member_count: 18, max_members: 100, join_mode: 'open', beginner_welcome: true, pace_fast_s: 390, pace_slow_s: 480,
    owner: P('o5', 'あかり', 1), owner_message: 'はじめての人は、まず日曜のゆるジョグに来てみてください。途中で歩いても、3kmで抜けても大丈夫です。',
    week_avg_km: 9.8, rank: 6, next_event: { title: '日曜ゆるジョグ 5km', starts_at: day(nextDow(0), 9), place: '兵庫島公園 入口', beginner_ok: true, distance_km: 5 },
    members: [P('o5', 'あかり', 1), P('m1', 'そうた', 3), P('m2', 'りな', 5), P('m3', 'けい', 0), P('m4', 'まい', 4), P('m5', 'ひろ', 2)],
    my_status: null,
  },
  {
    id: 't1', name: '駒沢ナイトラン', area: '駒沢オリンピック公園', description: '平日の夜、仕事帰りに駒沢の外周を走っています。1周2.1kmなので自分のペースで何周でも。',
    member_count: 32, max_members: 100, join_mode: 'open', beginner_welcome: true, pace_fast_s: 300, pace_slow_s: 450,
    owner: P('o1', 'しょう', 2), owner_message: '水曜20時に公園の時計塔前に集合。ペース別に3グループに分かれます。',
    week_avg_km: 22.4, rank: 4, next_event: { title: '水曜ナイトラン', starts_at: day(nextDow(3), 20), place: '駒沢公園 時計塔前', beginner_ok: true, distance_km: 6 },
    members: [P('o1', 'しょう', 2), P('k1', 'みお', 6), P('k2', 'だいき', 0), P('k3', 'なな', 1), P('k4', 'つばさ', 3)],
    my_status: null,
  },
  {
    id: 't4', name: '等々力モーニング', area: '等々力渓谷〜多摩川', description: '毎朝6時に集合。出勤前に10kmがお決まりのコースです。',
    member_count: 45, max_members: 100, join_mode: 'approval', beginner_welcome: false, pace_fast_s: 270, pace_slow_s: 330,
    owner: P('o4', 'まさと', 3), owner_message: 'サブ3.5を目指す人の集まりです。月200km以上走る人、大歓迎。',
    week_avg_km: 41.5, rank: 1, next_event: { title: '朝ラン 10km', starts_at: day(1, 6), place: '等々力駅 南口', beginner_ok: false, distance_km: 10 },
    members: [P('o4', 'まさと', 3), P('d1', 'れん', 0), P('d2', 'えり', 1), P('d3', 'たく', 2)],
    my_status: null,
  },
  {
    id: 't2', name: '自由が丘RC', area: '自由が丘・九品仏川緑道', description: '先週できたばかりのチームです。週末の朝にのんびり、カフェで解散。',
    member_count: 12, max_members: 100, join_mode: 'open', beginner_welcome: true, pace_fast_s: 360, pace_slow_s: 420,
    owner: P('o2', 'ゆい', 5), owner_message: '土曜8時に自由が丘駅前で。6km走って、パン屋さんで朝ごはんです。',
    week_avg_km: 14.1, rank: 5, next_event: { title: '土曜モーニングラン 6km', starts_at: day(nextDow(6), 8), place: '自由が丘駅 正面口', beginner_ok: true, distance_km: 6 },
    members: [P('o2', 'ゆい', 5), P('j1', 'かな', 1), P('j2', 'しゅん', 0)],
    my_status: null,
  },
  {
    id: 't3', name: '砧ファミリー走友会', area: '砧公園', description: '親子や夫婦で参加している人が多いチームです。子どもと一緒の1kmランもあります。',
    member_count: 21, max_members: 100, join_mode: 'open', beginner_welcome: true, pace_fast_s: null, pace_slow_s: null,
    owner: P('o3', 'ともこ', 4), owner_message: null,
    week_avg_km: 12.0, rank: 7, next_event: null,
    members: [P('o3', 'ともこ', 4), P('f1', 'けんじ', 2), P('f2', 'さくら', 1)],
    my_status: null,
  },
  {
    id: 't6', name: '世田谷ジョグ部', area: '世田谷公園', description: '週3回以上走るのが目標。月末に全員の距離を集計して表彰しています。',
    member_count: 27, max_members: 100, join_mode: 'approval', beginner_welcome: false, pace_fast_s: 300, pace_slow_s: 390,
    owner: P('o6', 'こうた', 0), owner_message: null,
    week_avg_km: 33.7, rank: 2, next_event: null,
    members: [P('o6', 'こうた', 0), P('g1', 'あきら', 3), P('g2', 'のぞみ', 6)],
    my_status: null,
  },
];

/** 見本の自分のチームは、ランキングと同じ記録から人数と距離を出す */
function live(t: PublicTeam): PublicTeam {
  // ほかのチームの「今週」は、週の経過日数に合わせて縮める（自分のチームと同じ条件で比べるため）
  const elapsed = (new Date(`${rangeOf('day').from}T00:00:00Z`).getTime() - new Date(`${rangeOf('week').from}T00:00:00Z`).getTime()) / 86400_000 + 1;
  if (t.id !== LEAGUE_ID) return { ...t, week_avg_km: Math.round(t.week_avg_km * (elapsed / 7) * 10) / 10 };
  const w = rangeOf('week');
  const ids = leagueIds();
  return { ...t, member_count: ids.length, week_avg_km: leagueAvgKm(w.from, w.to), members: ids.map((id) => ({ id, name: person(id)!.name, avatar_color: person(id)!.color, avatar_url: null })) };
}
const liveTeams = () => {
  const list = sampleTeams.map(live);
  // 全体の順位も、今週の1人あたり平均距離から付け直す
  [...list].sort((a, b) => b.week_avg_km - a.week_avg_km).forEach((t, i) => (t.rank = i + 1));
  return list;
};

const match = (t: PublicTeam, q: string) => {
  if (!q) return true;
  const s = q.toLowerCase();
  return [t.name, t.area ?? '', t.owner.name, t.description ?? ''].some((x) => x.toLowerCase().includes(s));
};

/** チームを探す（名前・場所・主催の名前） */
export async function searchTeams(q: string, filter: TeamFilter): Promise<PublicTeam[]> {
  if (!supabase) {
    return liveTeams()
      .filter((t) => t.my_status !== 'member')
      .filter((t) => match(t, q.trim()))
      .filter((t) => (filter === 'beginner' ? t.beginner_welcome : filter === 'open' ? t.join_mode === 'open' : true));
  }
  const { data, error } = await supabase.rpc('search_teams', { q: q.trim(), beginner: filter === 'beginner', open_only: filter === 'open' });
  if (error) throw error;
  return data as PublicTeam[];
}

/** 初回の設定で答えた内容から、合いそうなチームを選ぶ */
export async function recommendTeams(): Promise<PublicTeam[]> {
  if (!supabase) {
    const me = sampleProfileExtra;
    const beginner = me.experience === 'new' || me.experience === 'under1';
    return liveTeams()
      .filter((t) => t.my_status !== 'member')
      .filter((t) => (beginner ? t.beginner_welcome : true))
      .filter((t) => !me.pace_s || !t.pace_slow_s || t.pace_slow_s + 30 >= me.pace_s)
      .slice(0, 3);
  }
  const { data, error } = await supabase.rpc('recommend_teams', { max_rows: 3 });
  if (error) throw error;
  return data as PublicTeam[];
}

export async function loadTeam(id: string): Promise<PublicTeam | null> {
  if (!supabase) {
    return liveTeams().find((x) => x.id === id) ?? null;
  }
  const { data, error } = await supabase.rpc('team_page', { lg: id });
  if (error) throw error;
  return (data as PublicTeam | null) ?? null;
}

/** 参加する（すぐ参加できるチーム）か、参加を申請する */
export async function requestJoin(t: PublicTeam, message: string): Promise<'member' | 'pending'> {
  if (!supabase) {
    const st = t.join_mode === 'open' ? 'member' : 'pending';
    sampleTeams = sampleTeams.map((x) => (x.id === t.id ? { ...x, my_status: st, member_count: x.member_count + (st === 'member' ? 1 : 0) } : x));
    return st;
  }
  const { data, error } = await supabase.rpc('request_join', { lg: t.id, msg: message || null });
  if (error) throw error;
  return data as 'member' | 'pending';
}

export async function cancelRequest(id: string) {
  if (!supabase) {
    sampleTeams = sampleTeams.map((x) => (x.id === id ? { ...x, my_status: null } : x));
    return;
  }
  const { error } = await supabase.rpc('cancel_join_request', { lg: id });
  if (error) throw error;
}

/** アプリ全体のチーム順位（1人あたり平均距離。3人以上の公開チーム） */
export async function loadTeamRanking(period: 'week' | 'month'): Promise<TeamRankRow[]> {
  if (!supabase) {
    // 今月は、今週の値に経過日数の割合をかけた見本（自分のチームだけは記録から計算）
    const m = rangeOf('month');
    const k = Math.max(1, Number(rangeOf('day').from.slice(8)) / 7) * (7 / Math.max(1, (new Date(`${rangeOf('day').from}T00:00:00Z`).getTime() - new Date(`${rangeOf('week').from}T00:00:00Z`).getTime()) / 86400_000 + 1));
    return liveTeams()
      .map((t) => {
        const avg = period === 'week' ? t.week_avg_km : t.id === LEAGUE_ID ? leagueAvgKm(m.from, m.to) : Math.round(t.week_avg_km * k * 10) / 10;
        return { id: t.id, name: t.name, area: t.area, member_count: t.member_count, avg_km: avg, total_km: Math.round(avg * t.member_count), rank: 0, mine: t.my_status === 'member', beginner_welcome: t.beginner_welcome };
      })
      .sort((a, b) => b.avg_km - a.avg_km)
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }
  const { data, error } = await supabase.rpc('team_ranking', { per: period });
  if (error) throw error;
  return (data as TeamRankRow[]).map((r) => ({ ...r, avg_km: Number(r.avg_km), total_km: Number(r.total_km) }));
}

// ---- 参加申請（管理者側） ----
export type JoinRequest = { id: string; user_id: string; name: string; avatar_color: number; avatar_url: string | null; message: string | null; experience: string | null; created_at: string };

let sampleRequests: JoinRequest[] = [
  { id: 'jr1', user_id: 'n1', name: 'ハル', avatar_color: 5, avatar_url: null, message: '走り始めて1か月です。土曜の朝練に行ってみたいです！', experience: 'new', created_at: new Date(Date.now() - 3 * 3600_000).toISOString() },
];

export async function loadJoinRequests(lg: string): Promise<JoinRequest[]> {
  if (!supabase) return lg === 'sample' ? sampleRequests.map((r) => ({ ...r })) : [];
  const { data, error } = await supabase.rpc('league_join_requests', { lg });
  if (error) throw error;
  return data as JoinRequest[];
}

export async function answerJoinRequest(id: string, approve: boolean) {
  if (!supabase) {
    sampleRequests = sampleRequests.filter((r) => r.id !== id);
    return;
  }
  const { error } = await supabase.rpc('answer_join_request', { req: id, approve });
  if (error) throw error;
}

// ---- チームの公開設定（管理者） ----
export type TeamSettings = {
  is_public: boolean; join_mode: 'open' | 'approval'; beginner_welcome: boolean;
  pace_fast_s: number | null; pace_slow_s: number | null; owner_message: string | null; description: string | null;
};
let sampleSettings: TeamSettings = { is_public: true, join_mode: 'approval', beginner_welcome: false, pace_fast_s: 300, pace_slow_s: 360, owner_message: sampleTeams[0].owner_message, description: sampleTeams[0].description };

export async function loadTeamSettings(lg: string): Promise<TeamSettings> {
  if (!supabase) return { ...sampleSettings };
  const { data, error } = await supabase.from('leagues').select('is_public, join_mode, beginner_welcome, pace_fast_s, pace_slow_s, owner_message, description').eq('id', lg).single();
  if (error) throw error;
  return data as TeamSettings;
}

export async function saveTeamSettings(lg: string, s: TeamSettings) {
  if (!supabase) {
    sampleSettings = { ...s };
    sampleTeams = sampleTeams.map((t) => (t.id === lg ? { ...t, join_mode: s.join_mode, beginner_welcome: s.beginner_welcome, pace_fast_s: s.pace_fast_s, pace_slow_s: s.pace_slow_s, owner_message: s.owner_message, description: s.description } : t));
    return;
  }
  const { error } = await supabase.from('leagues').update(s).eq('id', lg);
  if (error) throw error;
}

// ---- 初回の設定で聞くこと（走歴・いつものペース・地域） ----
export type Experience = 'new' | 'under1' | 'one_to_three' | 'over3';
export const EXPERIENCES: { key: Experience; label: string }[] = [
  { key: 'new', label: '走り始めたばかり' },
  { key: 'under1', label: '1年未満' },
  { key: 'one_to_three', label: '1〜3年' },
  { key: 'over3', label: '3年以上' },
];
export const PACES: { key: number | null; label: string }[] = [
  { key: 300, label: '5分/kmより速い' },
  { key: 360, label: '5〜6分/km' },
  { key: 420, label: '6〜7分/km' },
  { key: 480, label: '7分/kmよりゆっくり' },
  { key: null, label: 'わからない' },
];
export type ProfileExtra = { experience: Experience | null; pace_s: number | null; home_area: string | null };
let sampleProfileExtra: ProfileExtra = { experience: null, pace_s: null, home_area: null };

export async function saveProfileExtra(v: ProfileExtra) {
  if (!supabase) {
    sampleProfileExtra = { ...v };
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('profiles').update({ run_experience: v.experience, usual_pace_s: v.pace_s, home_area: v.home_area }).eq('id', uid);
  if (error) throw error;
}
