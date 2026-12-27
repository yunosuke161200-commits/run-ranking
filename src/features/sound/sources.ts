/** 音ファイルの一覧。本番の音は assets/sound/ の同じファイル名で差し替えるだけでよい。 */
export const SOURCES = {
  hit1: require('../../../assets/sound/hit1.wav'),
  hit2: require('../../../assets/sound/hit2.wav'),
  hit3: require('../../../assets/sound/hit3.wav'),
  critical: require('../../../assets/sound/critical.wav'),
  km: require('../../../assets/sound/km.wav'),
  boss_appear: require('../../../assets/sound/boss_appear.wav'),
  pause: require('../../../assets/sound/pause.wav'),
  resume: require('../../../assets/sound/resume.wav'),
  tap: require('../../../assets/sound/tap.wav'),
  chest_shake: require('../../../assets/sound/chest_shake.wav'),
  chest_open: require('../../../assets/sound/chest_open.wav'),
  item1: require('../../../assets/sound/item1.wav'),
  item2: require('../../../assets/sound/item2.wav'),
  item3: require('../../../assets/sound/item3.wav'),
  item4: require('../../../assets/sound/item4.wav'),
  item5: require('../../../assets/sound/item5.wav'),
  chest_done: require('../../../assets/sound/chest_done.wav'),
  rainbow_charge: require('../../../assets/sound/rainbow_charge.wav'),
  rainbow_boom: require('../../../assets/sound/rainbow_boom.wav'),
  rainbow_fanfare: require('../../../assets/sound/rainbow_fanfare.wav'),
  victory: require('../../../assets/sound/victory.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;
