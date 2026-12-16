import { useLocalSearchParams } from 'expo-router';

import { TeamsScreen } from '@/features/teams/teams-screen';

export default function Teams() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <TeamsScreen initialTab={tab === 'ranking' ? 'ranking' : 'search'} />;
}
