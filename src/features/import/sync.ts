import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Keyboard, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import { type Source, uploadRun } from './common';
import * as hc from './healthconnect';
import * as hk from './healthkit';

const platformSource = (): { kind: Source; mod: typeof hk } | null =>
  Platform.OS === 'ios' ? { kind: 'healthkit', mod: hk } : Platform.OS === 'android' ? { kind: 'health_connect', mod: hc } : null;

/**
 * 初回は30日前から読む。2回目以降：
 * - iPhone：前回からの「増えた分」をアンカーで読む（大会や遅れて同期した記録も拾える）
 * - Android：前回の取り込みの7日前から読む（同じ記録はサーバーが弾く）
 */
const FIRST_DAYS = 30;
const LOOKBACK_DAYS = 7;
const anchorKey = (uid: string, kind: string) => `health-anchor:${uid}:${kind}`;

let running: Promise<number> | null = null;

/** 端末の健康データを読み、新しいランをサーバーへ送る。送った件数を返す */
export function syncHealth(): Promise<number> {
  if (running) return running;
  running = (async () => {
    const p = platformSource();
    if (!p || !p.mod.available || !supabase) return 0;
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return 0;
    const { data: ds } = await supabase.from('data_sources').select('id, last_synced_at').eq('kind', p.kind).maybeSingle();
    // 初めてなら読み取りの許可を先に求める
    // （開いているキーボードは閉じておく。許可の画面の上に重なって出てしまうため）
    if (!ds) {
      Keyboard.dismiss();
      await p.mod.requestHealthPermission();
    }
    const since = ds?.last_synced_at
      ? new Date(new Date(ds.last_synced_at).getTime() - LOOKBACK_DAYS * 86400_000)
      : new Date(Date.now() - FIRST_DAYS * 86400_000);
    const startedSync = new Date();
    const key = anchorKey(user.user.id, p.kind);
    const anchor = ds ? await AsyncStorage.getItem(key).catch(() => null) : null;

    const { runs, anchor: next } = await p.mod.readRuns(since, anchor);
    let sent = 0;
    let failed = 0;
    for (const r of runs) {
      try {
        await uploadRun(r);
        sent++;
      } catch {
        // 1件の失敗で全体を止めない。次回また送る
        failed++;
      }
    }
    // 1件でも送れなかったら、アンカーを進めずに次回もう一度読む
    if (next && failed === 0) await AsyncStorage.setItem(key, next).catch(() => {});
    const rhr = await p.mod.readRestingHr();
    if (rhr) await supabase.from('profiles').update({ resting_hr: Math.round(rhr) }).eq('id', user.user.id);

    // ご当地ボスの挑戦中なら、取り込んだ記録を挑戦に結びつける
    if (sent > 0) await supabase.rpc('resolve_my_boss_challenges').then(() => {}, () => {});

    if (ds) await supabase.from('data_sources').update({ last_synced_at: startedSync.toISOString() }).eq('id', ds.id);
    else await supabase.from('data_sources').insert({ user_id: user.user.id, kind: p.kind, last_synced_at: startedSync.toISOString() });
    return sent;
  })().finally(() => {
    running = null;
  });
  return running;
}

/** 健康データの読み取り許可を求める */
export async function requestHealthAccess() {
  const p = platformSource();
  if (!p || !p.mod.available) return false;
  Keyboard.dismiss();
  return p.mod.requestHealthPermission();
}

/** アプリを開いたとき・前に戻ったときに取り込む */
export function startAutoSync() {
  syncHealth().catch(() => {});
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') syncHealth().catch(() => {});
  });
  return () => sub.remove();
}
