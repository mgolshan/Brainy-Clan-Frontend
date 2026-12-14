import { useLocalSearchParams } from 'expo-router';

import { FamilyRoundPreview } from '@/features/dev/FamilyRoundPreview';

/**
 * Dev-only: /dev/round (guarded by __DEV__ in the root layout). Query: view, world, scheme,
 * scale, lang (see `FamilyRoundPreview`).
 */
export default function FamilyRoundPreviewRoute() {
  const params = useLocalSearchParams<{
    view?: string;
    world?: string;
    scheme?: string;
    scale?: string;
    lang?: string;
  }>();
  return <FamilyRoundPreview {...params} />;
}
