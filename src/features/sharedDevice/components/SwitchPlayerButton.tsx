import { useTranslation } from 'react-i18next';

import { useOnSharedDevice, useSwitchPlayer } from '@/features/sharedDevice/hooks';
import { Button } from '@/ui';

/**
 * "Switch player" on a shared device: signs this member out (only their token here) and shows
 * "Who's playing?" again. Renders nothing on a personal device.
 */
export function SwitchPlayerButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const onShared = useOnSharedDevice();
  const { switchPlayer, isPending } = useSwitchPlayer();
  if (!onShared) return null;
  return (
    <Button
      title={t('sharedDevice.switchPlayer')}
      icon="people-outline"
      variant={compact ? 'outline' : 'secondary'}
      size={compact ? 'sm' : 'md'}
      fullWidth={!compact}
      loading={isPending}
      accessibilityHint={t('sharedDevice.switchPlayerHint')}
      onPress={switchPlayer}
      testID="switch-player"
    />
  );
}
