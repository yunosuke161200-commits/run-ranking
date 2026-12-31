import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** 音まわりの設定。効果音・声・振動は別々にON/OFF（decisions: 鳴らし方のルール案 7）。 */
export type SoundSettings = {
  sfx: boolean;
  voice: boolean;
  haptics: boolean;
  /** 走行中にスマホのスピーカーでも鳴らすか。false なら走行中はイヤホン接続時だけ鳴らす。 */
  speakerDuringRun: boolean;
};

const KEY = 'sound-settings-v1';
const DEFAULTS: SoundSettings = { sfx: true, voice: true, haptics: true, speakerDuringRun: false };

let state: SoundSettings = DEFAULTS;
const listeners = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) {
      state = { ...DEFAULTS, ...JSON.parse(raw) };
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export const getSoundSettings = () => state;

export function setSoundSettings(patch: Partial<SoundSettings>) {
  state = { ...state, ...patch };
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}
