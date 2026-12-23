import { useLocalSearchParams } from 'expo-router';

import { LessonCategoryScreen } from '@/features/lessons/screens/LessonCategoryScreen';

export default function LessonCategoryRoute() {
  const { id, color } = useLocalSearchParams<{ id: string; color?: string }>();
  const colorIndex = color !== undefined && color !== '' ? Number(color) : undefined;
  return (
    <LessonCategoryScreen
      id={Number(id)}
      colorIndex={Number.isFinite(colorIndex) ? colorIndex : undefined}
    />
  );
}
