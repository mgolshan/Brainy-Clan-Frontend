import * as Device from 'expo-device';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import type { FamilyTier, MePayload } from '@/api/types';
import { HelpLink } from '@/features/help/HelpLink';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { PinPad } from '@/features/sharedDevice/components/PinPad';
import {
  deviceNoun,
  useRenameSharedDevice,
  useTurnOffSharedDevice,
  useTurnOnSharedDevice,
  useUpdateMyPin,
} from '@/features/sharedDevice/hooks';
import { isWrongPin, pinErrorMessage, usePinLock } from '@/features/sharedDevice/pinLock';
import { errorMessage } from '@/lib/errorMessage';
import { Button, Card, Icon, SectionHeader, Text, TextField, useTheme } from '@/ui';
import { classCopy } from '@/lib/classroomCopy';

/** `name` is 1–40 characters (API.md). */
export const DEVICE_NAME_MAX = 40;

/** Who may turn a device into a shared device: an adult admin (server data, never ages). */
export function canManageSharedDevice(me: MePayload | undefined): boolean {
  return me?.member?.role === 'admin' && me.policy.purchases_allowed === true;
}

type Step = 'idle' | 'name' | 'createPin' | 'confirm';

function LimitNotice({ max, tier }: { max: number | undefined; tier: FamilyTier | undefined }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Card variant="tinted" tint={theme.colors.warning} style={{ gap: 4 }}>
      <Text weight="bold" accessibilityRole="alert">
        {t('sharedDevice.limitTitle')}
      </Text>
      <Text variant="caption" tone="muted">
        {max !== undefined
          ? t(classCopy('sharedDevice.limitBody', tier), { count: max })
          : t(classCopy('sharedDevice.limitBodyNoCount', tier))}
      </Text>
    </Card>
  );
}

/** Turn on: name the device, create a PIN if needed, confirm with the PIN. */
function TurnOn({ me }: { me: MePayload }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const noun = deviceNoun(me.family?.tier);
  const turnOn = useTurnOnSharedDevice();
  const updatePin = useUpdateMyPin();
  const [step, setStep] = useState<Step>('idle');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(0);
  const lock = usePinLock(turnOn.error, me.member?.pin?.locked_until);
  const hasPin = me.member?.pin?.set === true;

  const create = (currentPin: string) =>
    turnOn.mutate(
      { name: name.trim(), current_pin: currentPin },
      {
        onSuccess: () => setStep('idle'),
        onError: (error) => {
          setPin('');
          if (isWrongPin(error)) setShake((n) => n + 1);
          if (error instanceof ApiError && error.code === 'pin_setup_required') {
            setStep('createPin');
          }
          if (error instanceof ApiError && error.fieldError('name')) setStep('name');
        },
      },
    );

  const limit =
    turnOn.error instanceof ApiError && turnOn.error.code === 'shared_device_limit_reached';
  const nameError = turnOn.error instanceof ApiError ? turnOn.error.fieldError('name') : undefined;
  const pinMessage = lock.locked
    ? `${t('pin.lockedTitle')} ${lock.countdown}`
    : turnOn.error && !limit && !nameError
      ? pinErrorMessage(t, turnOn.error, ['current_pin'])
      : null;

  if (step === 'idle') {
    return (
      <>
        {turnOn.isSuccess ? (
          <Text tone="success" accessibilityLiveRegion="polite">
            {t(`sharedDevice.${noun}.turnedOn`)}
          </Text>
        ) : null}
        <Text tone="muted">{t(`sharedDevice.${noun}.intro`)}</Text>
        <Button
          title={t('sharedDevice.turnOn')}
          icon="tablet-portrait-outline"
          testID="turn-on"
          onPress={() => {
            turnOn.reset();
            updatePin.reset();
            setName(t(`sharedDevice.${noun}.defaultName`));
            setPin('');
            setStep('name');
          }}
        />
      </>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {step === 'name' ? (
        <>
          <TextField
            label={t('sharedDevice.nameLabel')}
            value={name}
            onChangeText={setName}
            maxLength={DEVICE_NAME_MAX}
            hint={
              Device.modelName ? t('sharedDevice.nameHint', { model: Device.modelName }) : undefined
            }
            error={nameError}
            returnKeyType="next"
          />
          <Text variant="caption" tone="muted">
            {hasPin ? t('sharedDevice.confirmHint') : t('sharedDevice.needPinFirst')}
          </Text>
          <Button
            title={t('sharedDevice.next')}
            icon="arrow-forward"
            disabled={!name.trim()}
            onPress={() => setStep(hasPin ? 'confirm' : 'createPin')}
          />
        </>
      ) : null}

      {step === 'createPin' ? (
        <>
          <Text weight="bold" align="center">
            {t('sharedDevice.needPinFirst')}
          </Text>
          <NewPinFlow
            busy={updatePin.isPending || turnOn.isPending}
            error={updatePin.error}
            enterPrompt={t('pin.createTitle')}
            testID="admin-new-pin"
            onComplete={(newPin) =>
              updatePin.mutate(
                { pin: newPin, pin_confirmation: newPin },
                // The PIN was just typed twice: it also confirms turning the device on.
                { onSuccess: () => create(newPin) },
              )
            }
          />
          {updatePin.error &&
          !(updatePin.error instanceof ApiError && updatePin.error.code === 'validation_failed') ? (
            <Text tone="danger" align="center">
              {errorMessage(updatePin.error, t)}
            </Text>
          ) : null}
        </>
      ) : null}

      {step === 'confirm' ? (
        <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
          <Text variant="heading" align="center">
            {t('sharedDevice.confirmPin')}
          </Text>
          <PinPad
            value={pin}
            onChange={setPin}
            onSubmit={create}
            disabled={turnOn.isPending || lock.locked || limit}
            message={limit ? null : pinMessage}
            messageTone={lock.locked ? 'warning' : 'danger'}
            shakeKey={shake}
            label={t('sharedDevice.confirmPin')}
            testID="confirm-pin"
          />
        </View>
      ) : null}

      {limit ? <LimitNotice max={me.policy.shared_devices?.max} tier={me.family?.tier} /> : null}
      {step === 'createPin' && turnOn.error && !limit ? (
        <Text tone="danger" align="center">
          {pinErrorMessage(t, turnOn.error, ['current_pin', 'name'])}
        </Text>
      ) : null}

      <Button
        title={t('common.cancel')}
        variant="ghost"
        onPress={() => {
          turnOn.reset();
          updatePin.reset();
          setStep('idle');
        }}
      />
    </View>
  );
}

/** On a shared device: rename it, or turn it off (forgets the key, back to the welcome screen). */
function DeviceOn({ me }: { me: MePayload }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const device = me.shared_device!;
  const noun = deviceNoun(me.family?.tier);
  const rename = useRenameSharedDevice();
  const turnOff = useTurnOffSharedDevice();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(device.name);
  const [confirmOff, setConfirmOff] = useState(false);
  const nameError = rename.error instanceof ApiError ? rename.error.fieldError('name') : undefined;

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Icon name="tablet-portrait-outline" color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <Text weight="bold">{device.name}</Text>
          <Text variant="caption" tone="muted">
            {t(`sharedDevice.${noun}.on`)}
          </Text>
        </View>
      </View>
      {editing ? (
        <>
          <TextField
            label={t('sharedDevice.nameLabel')}
            value={name}
            onChangeText={setName}
            maxLength={DEVICE_NAME_MAX}
            error={nameError}
          />
          {rename.error && !nameError ? (
            <Text tone="danger">{errorMessage(rename.error, t)}</Text>
          ) : null}
          <Button
            title={t('common.save')}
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
          <Button title={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
        </>
      ) : (
        <Button
          title={t('sharedDevice.rename')}
          variant="outline"
          icon="create-outline"
          onPress={() => {
            rename.reset();
            setName(device.name);
            setEditing(true);
          }}
        />
      )}
      <Text variant="caption" tone="muted">
        {t('sharedDevice.turnOffHint')}
      </Text>
      <Button
        title={confirmOff ? t('sharedDevice.turnOffConfirm') : t(`sharedDevice.${noun}.turnOff`)}
        variant={confirmOff ? 'danger' : 'outline'}
        icon="power-outline"
        loading={turnOff.isPending}
        testID="turn-off"
        onPress={() => {
          if (!confirmOff) {
            setConfirmOff(true);
            return;
          }
          turnOff.mutate(device.id);
        }}
      />
      {turnOff.error ? <Text tone="danger">{errorMessage(turnOff.error, t)}</Text> : null}
    </>
  );
}

/**
 * Profile → "Family device" ("Class device" in a Classroom), adult admins only, every plan:
 * turn this device into a shared device, or rename / turn off the one it is.
 */
export function FamilyDeviceSection({ me }: { me: MePayload }) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!canManageSharedDevice(me)) return null;
  const noun = deviceNoun(me.family?.tier);
  return (
    <>
      <SectionHeader title={t(`sharedDevice.${noun}.sectionTitle`)} />
      <Card padding="lg" style={{ gap: theme.spacing.sm }}>
        {me.shared_device ? <DeviceOn me={me} /> : <TurnOn me={me} />}
        <HelpLink anchor="shared-device" title={t(`sharedDevice.${noun}.help`)} />
      </Card>
    </>
  );
}
