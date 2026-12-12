import { useLocalSearchParams } from 'expo-router';

import { PlayLayoutPreview } from '@/features/dev/PlayLayoutPreview';

/**
 * Dev-only: /dev/play (guarded by __DEV__ in the root layout). Query: world, scheme, scale,
 * sample, phase (question | feedback), lang (en | fr).
 */
export default function PlayLayoutPreviewRoute() {
  const params = useLocalSearchParams<{
    world?: string;
    scheme?: string;
    scale?: string;
    sample?: string;
    phase?: string;
    lang?: string;
  }>();
  return <PlayLayoutPreview {...params} />;
}
