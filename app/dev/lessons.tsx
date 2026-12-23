import { useLocalSearchParams } from 'expo-router';

import { LessonsPreview } from '@/features/dev/LessonsPreview';

/**
 * Dev-only: /dev/lessons (guarded by __DEV__ in the root layout). Query: view, lesson, world,
 * scheme, scale, motion, lang, fail (see `LessonsPreview`).
 */
export default function LessonsPreviewRoute() {
  const params = useLocalSearchParams<{
    view?: string;
    lesson?: string;
    world?: string;
    scheme?: string;
    scale?: string;
    motion?: string;
    lang?: string;
    fail?: string;
  }>();
  return <LessonsPreview {...params} />;
}
