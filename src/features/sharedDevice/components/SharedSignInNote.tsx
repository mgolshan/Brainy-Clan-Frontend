import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { queryKeys } from '@/api/queryKeys';
import type { SharedDevicePicker } from '@/api/types';
import { deviceNoun } from '@/features/sharedDevice/hooks';
import { useSharedDevice } from '@/store/sharedDevice';
import { Card, Icon, Text, useTheme } from '@/ui';

/**
 * On the sign-in screens of a shared device: this sign-in is for this family (or class) device
 * only, and a PIN comes next when the member needs one. Nothing on a personal device.
 */
export function SharedSignInNote() {
  const { t } = useTranslation();
  const theme = useTheme();
  const key = useSharedDevice((s) => s.key);
  const client = useQueryClient();
  if (!key) return null;
  const tier = client.getQueryData<SharedDevicePicker>(queryKeys.sharedDevicePicker)?.family.tier;
  const noun = deviceNoun(tier);
  return (
    <Card variant="tinted" tint={theme.colors.primary}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' }}>
        <Icon name="tablet-portrait-outline" color={theme.colors.primary} />
        <Text variant="caption" style={{ flex: 1 }}>
          {t(`sharedDevice.${noun}.signInNote`)}
        </Text>
      </View>
    </Card>
  );
}
