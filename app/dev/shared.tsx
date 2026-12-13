import { useLocalSearchParams } from 'expo-router';

import { SharedDevicePreview } from '@/features/dev/SharedDevicePreview';

/**
 * Dev-only: /dev/shared (guarded by __DEV__ in the root layout). Query: view, world, scheme,
 * scale, lang (see `SharedDevicePreview`).
 */
export default function SharedDevicePreviewRoute() {
  const params = useLocalSearchParams<{
    view?: string;
    world?: string;
    scheme?: string;
    scale?: string;
    lang?: string;
  }>();
  return <SharedDevicePreview {...params} />;
}
