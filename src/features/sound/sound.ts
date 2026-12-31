import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';

import { getSoundSettings } from './settings';
import { SOURCES, type SoundName } from './sources';

/**
 * 効果音・振動・声の入口。画面側は playHit() などを呼ぶだけでよい。
 * ルール：相手の音楽は止めず混ぜて鳴らす／消音スイッチを守る／走行中はスピーカーOFFが初期値／頻度に上限。
 */

let ready: Promise<void> | null = null;
const players = new Map<SoundName, AudioPlayer>();
let running = false;
let routeDetector: (() => boolean | null) | null = null;

/** 走行画面の開始・終了で呼ぶ。 */
export function setRunning(on: boolean) {
  running = on;
}

/**
 * イヤホン接続を返す関数を登録する（true=接続、false=スピーカー、null=不明）。
 * expo-audio にはこの機能が無いため、今は未登録＝不明。不明のときは鳴らす。
 */
export function setOutputRouteDetector(fn: (() => boolean | null) | null) {
  routeDetector = fn;
}

export function init(): Promise<void> {
  ready ??= setAudioModeAsync({
    playsInSilentMode: false, // 消音スイッチを守る
    interruptionMode: 'mixWithOthers', // 相手の音楽を止めない
    shouldPlayInBackground: true, // 画面を消しても鳴らす
    allowsRecording: false,
  }).catch(() => {});
  return ready;
}

function allowedByRoute(): boolean {
  if (!running || getSoundSettings().speakerDuringRun) return true;
  return routeDetector?.() !== false;
}

function player(name: SoundName): AudioPlayer {
  let p = players.get(name);
  if (!p) {
    p = createAudioPlayer(SOURCES[name]);
    players.set(name, p);
  }
  return p;
}

/** 音を1回鳴らす。止めるには stop()。 */
export async function play(name: SoundName, opts?: { volume?: number }) {
  if (!getSoundSettings().sfx || !allowedByRoute()) return;
  await init();
  const p = player(name);
  p.volume = opts?.volume ?? 1;
  p.loop = false;
  p.seekTo(0).catch(() => {});
  p.play();
}

export function stop(name: SoundName) {
  players.get(name)?.pause();
}

export function stopAll() {
  players.forEach((p) => p.pause());
  Speech.stop();
}

/** 先に読み込んでおく（演出の直前に呼ぶと、鳴り始めが遅れない）。 */
export function preload(names: SoundName[]) {
  names.forEach(player);
}

function vibrate(kind: 'light' | 'medium' | 'heavy' | 'success') {
  if (!getSoundSettings().haptics) return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else
    Haptics.impactAsync(
      kind === 'light' ? Haptics.ImpactFeedbackStyle.Light : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy,
    ).catch(() => {});
}

/** 振動は音がOFFでも、イヤホンが無くても動く（スピーカーOFF時の代わり）。 */
export const buzz = vibrate;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---- 走行中のイベント ----
let lastHit = 0;
let hitIdx = 0;
/** HIT。最短1.5秒間隔、3種を順番に回す。 */
export function playHit() {
  const now = Date.now();
  if (now - lastHit < 1500) return;
  lastHit = now;
  hitIdx = (hitIdx + 1) % 3;
  play(`hit${hitIdx + 1}` as SoundName);
  vibrate('light');
}

export function playCritical() {
  lastHit = Date.now();
  play('critical');
  vibrate('heavy');
}

let lastKm = -1;
/** 1kmごと。チャイム＋距離の声（1kmにつき1回まで）。 */
export function playKm(km: number) {
  if (km === lastKm) return;
  lastKm = km;
  play('km');
  vibrate('medium');
  const s = getSoundSettings();
  if (s.voice && allowedByRoute()) {
    setTimeout(() => Speech.speak(`${km}キロ`, { language: 'ja-JP', rate: 1.05 }), 700);
  }
}

/** 新しい走りの開始で呼ぶ（1km判定の記憶をリセット）。 */
export function resetRun() {
  lastKm = -1;
  lastHit = 0;
}

export const playBossAppear = () => {
  play('boss_appear');
  vibrate('light');
};
export const playPause = () => {
  play('pause');
  vibrate('light');
};
export const playResume = () => {
  play('resume');
  vibrate('light');
};
export const playTap = () => play('tap', { volume: 0.6 });
export const playVictory = () => {
  play('victory');
  vibrate('success');
};

// ---- 宝箱（約4.2秒）。画面の時計に合わせて呼ぶ ----
/** 押した瞬間に呼ぶ。震え→開く までを鳴らす。戻り値の Promise は開いた時点で解決。 */
export async function playChestOpen(shakeMs = 1200) {
  preload(['chest_shake', 'chest_open', 'item1', 'item2', 'item3', 'item4', 'item5', 'chest_done']);
  play('chest_shake');
  vibrate('light');
  await wait(shakeMs);
  stop('chest_shake');
  play('chest_open');
  vibrate('medium');
}
/** アイテムが1個出るたびに呼ぶ（index は0から）。 */
export function playChestItem(index: number) {
  play(`item${Math.min(index, 4) + 1}` as SoundName);
  vibrate('light');
}
export const playChestDone = () => play('chest_done', { volume: 0.7 });

// ---- 虹 LEGENDARY!（約11秒）----
/** 暗転と同時に呼ぶ。溜め（約7.5秒）を鳴らし、そのあと音を止めて静けさを作る。 */
export function playRainbowCharge() {
  preload(['rainbow_charge', 'rainbow_boom', 'rainbow_fanfare']);
  play('rainbow_charge');
  // 震えが強まるのに合わせて振動を間隔を詰めながら強くする
  [0, 1200, 2200, 3000, 3600, 4100, 4500].forEach((ms, i) =>
    setTimeout(() => vibrate(i < 3 ? 'light' : i < 6 ? 'medium' : 'heavy'), ms),
  );
}
/** 「一瞬止まる」に入ったときに呼ぶ。音を全部止める（これが肝）。 */
export function playRainbowSilence() {
  stop('rainbow_charge');
}
/** 光の柱が立つ瞬間に呼ぶ。 */
export function playRainbowBoom() {
  play('rainbow_boom');
  vibrate('heavy');
  setTimeout(() => vibrate('heavy'), 160);
}
/** LEGENDARY! の文字が出る瞬間に呼ぶ。 */
export function playRainbowFanfare() {
  play('rainbow_fanfare');
  vibrate('success');
}
