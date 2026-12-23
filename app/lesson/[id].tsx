import { useLocalSearchParams } from 'expo-router';

import { LessonScreen } from '@/features/lessons/screens/LessonScreen';

export default function LessonRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LessonScreen key={id} id={Number(id)} />;
}
