import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import type { FamilyTier, Member, SharedDevice } from '@/api/types';
import { HelpLink } from '@/features/help/HelpLink';
import {
  deviceNoun,
  useRenameSharedDevice,
  useSharedDevices,
  useTurnOffSharedDevice,
} from '@/features/sharedDevice/hooks';
import { DEVICE_NAME_MAX } from '@/features/sharedDevice/components/FamilyDeviceSection';
import { errorMessage } from '@/lib/errorMessage';
import { formatRelative } from '@/lib/format';
import {
  Avatar,
  Button,
  Card,
  Divider,
  ErrorState,
  Icon,
  IconBubble,
  ListRow,
  Loading,
  SectionHeader,
  Text,
  TextField,
  useTheme,
} from '@/ui';

function DeviceRow({
  device,
  current,
  isThisDevice,
  noun,
}: {
  device: SharedDevice;
  current: Member | undefined;
  isThisDevice: boolean;
  noun: 'family' | 'class';
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const rename = useRenameSharedDevice();
  const turnOff = useTurnOffSharedDevice();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(device.name);
  const [confirmOff, setConfirmOff] = useState(false);
  const nameError = rename.error instanceof ApiError ? rename.error.fieldError('name') : undefined;

  const who = current
    ? t('sharedDevice.nowPlaying', { name: current.nickname })
    : t('sharedDevice.pickerShowing');
  const subtitle = [
    isThisDevice ? t('devices.thisDevice') : null,
    who,
    device.last_switch_at
      ? t('sharedDevice.lastSwitch', { when: formatRelative(device.last_switch_at, i18n.language) })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ListRow
      title={device.name}
      subtitle={subtitle}
      chevron={false}
      leading={
        current ? (
          <Avatar avatar={current.avatar} size={40} />
        ) : (
          <IconBubble size={40}>
            <Icon name="tablet-portrait-outline" color={theme.colors.primary} />
          </IconBubble>
        )
      }
      below={
        <View style={{ gap: theme.spacing.xs }}>
          {editing ? (
            <>
              <TextField
                label={t('sharedDevice.nameLabel')}
                value={name}
                onChangeText={setName}
                maxLength={DEVICE_NAME_MAX}
                error={nameError}
              />
              <View style={{ flexDirection: 'row', gap: theme.spacing.xs, flexWrap: 'wrap' }}>
                <Button
                  title={t('common.save')}
                  size="sm"
                  fullWidth={false}
                  icon="checkmark"
                  loading={rename.isPending}
                  disabled={!name.trim()}
                  onPress={() =>
                    rename.mutate(
                      { id: device.id, name: name.trim() },
                      { onSuccess: () => setEditing(false) },
                    )
                  }
                />
                <Button
                  title={t('common.cancel')}
                  size="sm"
                  variant="ghost"
                  fullWidth={false}
                  onPress={() => setEditing(false)}
                />
              </View>
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: theme.spacing.xs, flexWrap: 'wrap' }}>
              <Button
                title={t('sharedDevice.rename')}
                size="sm"
                variant="outline"
                fullWidth={false}
                accessibilityLabel={`${t('sharedDevice.rename')}: ${device.name}`}
                onPress={() => {
                  rename.reset();
                  setName(device.name);
                  setEditing(true);
                }}
              />
              <Button
                title={
                  confirmOff ? t('sharedDevice.turnOffConfirm') : t('sharedDevice.turnOffShort')
                }
                size="sm"
                variant={confirmOff ? 'danger' : 'outline'}
                fullWidth={false}
                loading={turnOff.isPending}
                accessibilityLabel={`${t(`sharedDevice.${noun}.turnOff`)}: ${device.name}`}
                onPress={() => {
                  if (!confirmOff) {
                    setConfirmOff(true);
                    return;
                  }
                  turnOff.mutate(device.id);
                }}
              />
            </View>
          )}
          {rename.error && !nameError ? (
            <Text variant="caption" tone="danger">
              {errorMessage(rename.error, t)}
            </Text>
          ) : null}
          {turnOff.error ? (
            <Text variant="caption" tone="danger">
              {errorMessage(turnOff.error, t)}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

/**
 * Family tab (admins): the family's shared devices with who is playing on each right now, rename
 * and turn off. One `GET /family/shared-devices`; names come from the family members already
 * loaded on the tab.
 */
export function SharedDevicesSection({
  members,
  tier,
  thisDeviceId,
}: {
  members: Member[];
  tier: FamilyTier | undefined;
  thisDeviceId: number | null;
}) {
  const { t } = useTranslation();
  const devices = useSharedDevices();
  const noun = deviceNoun(tier);
  const byId = new Map(members.map((m) => [m.id, m]));

  return (
    <>
      <SectionHeader title={t(`sharedDevice.${noun}.listTitle`)} />
      {devices.isPending ? (
        <Loading fill={false} />
      ) : devices.isError ? (
        <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />
      ) : (
        <Card padding="sm" style={{ gap: 4 }}>
          {devices.data.length === 0 ? (
            <Text tone="muted">{t(`sharedDevice.${noun}.listEmpty`)}</Text>
          ) : (
            devices.data.map((device, i) => (
              <View key={device.id}>
                {i > 0 ? <Divider /> : null}
                <DeviceRow
                  device={device}
                  current={
                    device.current_member_id !== null
                      ? byId.get(device.current_member_id)
                      : undefined
                  }
                  isThisDevice={device.id === thisDeviceId}
                  noun={noun}
                />
              </View>
            ))
          )}
          <HelpLink anchor="shared-device" title={t(`sharedDevice.${noun}.help`)} />
        </Card>
      )}
    </>
  );
}
