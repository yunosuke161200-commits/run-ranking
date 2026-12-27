import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { distanceM, type TrackPoint } from './tracker.pure';

export { distanceM, type TrackPoint };

/**
 * ボス戦の計測（スマホのGPS）。「開始」から終了まで、画面を消していても記録を続ける。
 * 普段のランでは使わない（ボス戦の開始が前提）。
 * タスクはアプリ起動時に定義されている必要があるため、src/app/_layout.tsx で import している。
 */
export const TRACKING_TASK = 'wakka-boss-run-tracking';
const KEY = 'wakka.tracking.v1';

export type TrackSession = { challengeId: string; startedAt: number; points: TrackPoint[] };

async function read(): Promise<TrackSession | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TrackSession;
  } catch {
    return null;
  }
}

// バックグラウンドで届いた位置を、そのつど保存する（アプリが閉じられても残る）
let writing: Promise<void> = Promise.resolve();
TaskManager.defineTask(TRACKING_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  if (!locations?.length) return;
  writing = writing.then(async () => {
    const s = await read();
    if (!s) return;
    for (const l of locations) {
      s.points.push({ lat: l.coords.latitude, lng: l.coords.longitude, t: l.timestamp, acc: l.coords.accuracy ?? null });
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  });
  await writing;
});

export type StartResult = 'ok' | 'denied' | 'background-denied' | 'unsupported';

/** 計測を始める。「使用中のみ」の許可でも、iOSは画面を消して続けられる（青いバーが出る）。Androidは通知つきで続ける */
export async function startTracking(challengeId: string): Promise<StartResult> {
  if (Platform.OS === 'web') return 'unsupported';
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  const existing = await read();
  if (!existing || existing.challengeId !== challengeId) {
    await AsyncStorage.setItem(KEY, JSON.stringify({ challengeId, startedAt: Date.now(), points: [] } satisfies TrackSession));
  }
  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK)) return 'ok';
  await Location.startLocationUpdatesAsync(TRACKING_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    activityType: Location.ActivityType.Fitness,
    distanceInterval: 5,
    timeInterval: 3000,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'WAKKA：ボス戦を計測中',
      notificationBody: '画面を消していても、走りを記録しています。',
      notificationColor: '#2EE6A6',
    },
  });
  return 'ok';
}

/** 計測を止める。点列は残す（結果の確認・送信に使う） */
export async function stopTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TRACKING_TASK);
  }
}

export async function isTracking(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return Location.hasStartedLocationUpdatesAsync(TRACKING_TASK).catch(() => false);
}

export const loadSession = read;

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
