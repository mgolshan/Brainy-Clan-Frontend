import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import type { Member } from '@/api/types';
import { useSignOut } from '@/features/auth/hooks';
import { HelpLink } from '@/features/help/HelpLink';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { PinPad } from '@/features/sharedDevice/components/PinPad';
import { useUpdateMyPin } from '@/features/sharedDevice/hooks';
import { isWrongPin, pinErrorMessage, usePinLock } from '@/features/sharedDevice/pinLock';
import { useSession } from '@/store/session';
import { useSharedDevice } from '@/store/sharedDevice';
import { Button, Card, SectionHeader, Text, useTheme } from '@/ui';

/** A token from a real sign-in is "fresh" this long (server: 10 min; a little margin here). */
export const FRESH_TOKEN_MS = 9.5 * 60_000;

/** True when `PUT /me/pin` may skip the current PIN (fresh sign-in token). */
export function isFreshSignIn(signedInAt: number | null, now: number = Date.now()): boolean {
  return signedInAt !== null && now - signedInAt < FRESH_TOKEN_MS;
}

type Step = 'idle' | 'current' | 'new' | 'forgot';

/** Is this error about the current PIN (wrong, locked or missing)? */
function currentPinError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.code === 'pin_incorrect' || error.code === 'pin_locked') return true;
  return error.code === 'validation_failed' && !!error.fieldError('current_pin');
}

/**
 * Profile → "My PIN". Adults and Classroom members (`pin.can_change_own`) set or change their own
 * PIN: the current PIN first (unless the sign-in is fresh), then the new one twice. "Forgot PIN?"
 * explains the way back (sign in again on this device, then set a new PIN without the old one)
 * and signs out to the sign-in screen. Family-plan children and teens only see who manages it.
 */
export function MyPinSection({ member }: { member: Member }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const update = useUpdateMyPin();
  const signOut = useSignOut();
  const signedInAt = useSession((s) => s.signedInAt);
  const [step, setStep] = useState<Step>('idle');
  const [current, setCurrent] = useState('');
  const [saved, setSaved] = useState(false);
  const [shake, setShake] = useState(0);
  const lock = usePinLock(update.error, member.pin?.locked_until);

  const pin = member.pin;
  if (!pin) return null;

  if (!pin.can_change_own) {
    return (
      <>
        <SectionHeader title={t('pin.myTitle')} />
        <Card padding="lg">
          <Text tone="muted" testID="pin-managed-by-parent">
            {t('pin.managedByParent')}
          </Text>
        </Card>
      </>
    );
  }

  const needsCurrent = pin.set && !isFreshSignIn(signedInAt);
  const start = () => {
    update.reset();
    setSaved(false);
    setCurrent('');
    setStep(needsCurrent ? 'current' : 'new');
  };
  const cancel = () => {
    update.reset();
    setCurrent('');
    setStep('idle');
  };
  const save = (newPin: string) =>
    update.mutate(
      {
        pin: newPin,
        pin_confirmation: newPin,
        ...(current ? { current_pin: current } : {}),
      },
      {
        onSuccess: () => {
          setCurrent('');
          setStep('idle');
          setSaved(true);
        },
        onError: (error) => {
          // The current PIN was wrong (or is needed after all): ask for it again.
          if (currentPinError(error)) {
            setCurrent('');
            setStep('current');
            if (isWrongPin(error)) setShake((n) => n + 1);
          }
        },
      },
    );

  const currentMessage = lock.locked
    ? `${t('pin.lockedTitle')} ${lock.countdown}`
    : currentPinError(update.error)
      ? pinErrorMessage(t, update.error, ['current_pin'])
      : null;
  const newError =
    update.error && !currentPinError(update.error) && update.error instanceof ApiError
      ? update.error
      : null;

  return (
    <>
      <SectionHeader title={t('pin.myTitle')} />
      <Card padding="lg" style={{ gap: theme.spacing.sm }}>
        {step === 'idle' ? (
          <>
            {saved ? (
              <Text tone="success" accessibilityLiveRegion="polite">
                {t('pin.saved')}
              </Text>
            ) : null}
            <Text tone="muted">{pin.set ? t('pin.mySet') : t('pin.myNotSet')}</Text>
            <Button
              title={pin.set ? t('pin.change') : t('pin.set')}
              variant="outline"
              icon="keypad-outline"
              onPress={start}
            />
            {pin.set ? (
              <Button
                title={t('pin.forgot')}
                variant="ghost"
                size="sm"
                onPress={() => setStep('forgot')}
              />
            ) : null}
          </>
        ) : null}

        {step === 'current' ? (
          <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
            <Text variant="heading" align="center">
              {t('pin.enterCurrent')}
            </Text>
            <PinPad
              value={current}
              onChange={setCurrent}
              onSubmit={() => {
                update.reset();
                setStep('new');
              }}
              disabled={lock.locked}
              message={currentMessage}
              messageTone={lock.locked ? 'warning' : 'danger'}
              shakeKey={shake}
              label={t('pin.enterCurrent')}
              testID="current-pin"
            />
          </View>
        ) : null}

        {step === 'new' ? (
          <NewPinFlow busy={update.isPending} error={newError} onComplete={save} testID="new-pin" />
        ) : null}

        {step === 'forgot' ? (
          <>
            <Text weight="bold">{t('pin.forgot')}</Text>
            <Text tone="muted">{t('pin.forgotBody')}</Text>
            <Button
              title={t('pin.signInAgain')}
              icon="log-in-outline"
              loading={signOut.isPending}
              onPress={() => {
                useSharedDevice.getState().setSignInNext(true);
                signOut.mutate();
              }}
            />
          </>
        ) : null}

        {step !== 'idle' ? (
          <Button title={t('common.cancel')} variant="ghost" onPress={cancel} />
        ) : null}
        <HelpLink anchor="profile-pin" title={t('help.profilePin')} />
      </Card>
    </>
  );
}
