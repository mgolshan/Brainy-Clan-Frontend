import { useLocalSearchParams } from 'expo-router';

import { WelcomeCardPreview } from '@/features/dev/WelcomeCardPreview';

/**
 * Dev-only: /dev/welcome (guarded by __DEV__ in the root layout). Query: line, scene, world,
 * scheme, scale, motion, lang, view (see `WelcomeCardPreview`).
 */
export default function WelcomeCardPreviewRoute() {
  const params = useLocalSearchParams<{
    line?: string;
    scene?: string;
    world?: string;
    scheme?: string;
    scale?: string;
    motion?: string;
    lang?: string;
    view?: string;
  }>();
  return <WelcomeCardPreview {...params} />;
}
