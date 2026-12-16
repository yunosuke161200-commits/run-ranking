import { useLocalSearchParams } from 'expo-router';

import { BossDetailScreen } from '@/features/boss/detail-screen';

export default function BossDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BossDetailScreen id={id} />;
}
