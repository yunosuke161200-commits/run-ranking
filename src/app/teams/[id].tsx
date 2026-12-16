import { useLocalSearchParams } from 'expo-router';

import { TeamPage } from '@/features/teams/team-page';

export default function TeamIntro() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeamPage id={id} />;
}
