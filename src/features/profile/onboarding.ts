import { router } from 'expo-router';

import { supabase } from '@/lib/supabase';

/**
 * はじめの設定（ニックネーム→あなたのこと→仲間探し）を出すかどうかの管理。
 * 起動中に同じ人へ何度も出さないよう、確認済みの人をここで覚えておく。
 */
let checkedFor: string | null = null;
let finished = false;
const listeners = new Set<() => void>();

/**
 * まだはじめの設定をしていなければ、1回だけ開く。
 * 開いたら false、設定済み（または確認できなかった）なら true を返す。
 * 同じ人について2回目以降に呼ばれたときは、はじめの設定が終わっていれば true を返す
 */
export async function openWelcomeIfNeeded(uid: string): Promise<boolean> {
  if (!supabase) return true;
  if (checkedFor === uid) return finished;
  checkedFor = uid;
  finished = false;
  const { data } = await supabase.from('profiles').select('onboarded').eq('id', uid).single();
  if (data && !data.onboarded) {
    router.push({ pathname: '/welcome', params: { first: '1' } });
    return false;
  }
  finished = true;
  return true;
}

/** はじめの設定の画面を閉じたとき（どの閉じ方でも）に呼ぶ */
export function finishWelcome() {
  if (finished) return;
  finished = true;
  listeners.forEach((f) => f());
}

/** はじめの設定が終わるのを待つ。解除する関数を返す */
export function onWelcomeFinished(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
