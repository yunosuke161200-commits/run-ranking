import { useLocalSearchParams } from 'expo-router';

import { BossWindowScreen } from '@/features/boss/boss-window';

/** 地図のボスを押したときのウィンドウ */
export default function BossWindowRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BossWindowScreen id={id} />;
}
