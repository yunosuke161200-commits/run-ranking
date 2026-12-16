import { useLocalSearchParams } from 'expo-router';

import { SegmentScreen } from '@/features/segment/segment-screen';

export default function SegmentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SegmentScreen id={id} />;
}
