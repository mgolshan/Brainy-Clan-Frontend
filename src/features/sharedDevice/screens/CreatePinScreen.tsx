import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useMe } from '@/features/auth/hooks';
import { HelpLink } from '@/features/help/HelpLink';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { useShortWindow } from '@/features/sharedDevice/components/PinPad';
import { useSwitchPlayer, useUpdateMyPin } from '@/features/sharedDevice/hooks';
import { pinErrorMessage } from '@/features/sharedDevice/pinLock';
import { ApiError } from '@/api/client';
import { useSharedDevice } from '@/store/sharedDevice';
import { Avatar, Button, Card, Screen, Text, useTheme } from '@/ui';

/**
 * Mandatory "Create your PIN" after a real sign-in on a shared device, for a member who needs a
 * PIN and has none (an adult, or a Classroom student). The token is fresh, so `PUT /me/pin` needs
 * no current PIN. "Switch player" leaves without one (the profile stays "New" on the picker).
 *
 * Also "Choose a new PIN" after "Forgot PIN? → Sign in again" (`pinGate` "reset"): same pad, no
 * current PIN; saving (or Cancel) forgets the request and the guard opens Home.
 */
export function CreatePinScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe().data;
  const update = useUpdateMyPin();
  const short = useShortWindow();
  const { switchPlayer, isPending: leaving } = useSwitchPlayer();
  const resetPin = useSharedDevice((s) => s.resetPin);
  const resetting = !!me?.member?.pin?.set && resetPin?.memberId === me?.member?.id;
  const endReset = () => useSharedDevice.getState().setResetPin(null);
  const name = me?.member?.nickname ?? me?.user.display_name ?? '';
  const error = update.error;
  const ruleError = error instanceof ApiError && error.code === 'validation_failed' ? error : null;
  const otherError = error && !ruleError ? pinErrorMessage(t, error) : null;

  return (
    <Screen
      title={resetting ? t('pin.resetTitle') : t('pin.createTitle')}
      subtitle={resetting ? t('pin.resetSubtitle') : t('pin.createSubtitle')}>
      {/* Small phones: avatar and name in one row, so the whole pad fits. */}
      <View
        style={{
          alignItems: 'center',
          gap: theme.spacing.xs,
          flexDirection: short ? 'row' : 'column',
          justifyContent: 'center',
        }}>
        <Avatar avatar={me?.member?.avatar ?? me?.user.avatar} size={short ? 44 : 80} ring />
        <Text variant="heading" align="center">
          {name}
        </Text>
      </View>
      <Card padding={short ? 'md' : 'lg'} style={{ gap: theme.spacing.sm }}>
        <NewPinFlow
          busy={update.isPending}
          error={ruleError}
          onComplete={(pin) =>
            update.mutate(
              { pin, pin_confirmation: pin },
              { onSuccess: () => (resetting ? endReset() : undefined) },
            )
          }
          testID="create-pin"
        />
        {otherError ? (
          <Text tone="danger" align="center" accessibilityLiveRegion="polite">
            {otherError}
          </Text>
        ) : null}
      </Card>
      <HelpLink anchor="profile-pin" title={t('help.profilePin')} />
      {resetting ? (
        <Button title={t('common.cancel')} variant="ghost" onPress={endReset} />
      ) : (
        <Button
          title={t('sharedDevice.switchPlayer')}
          variant="ghost"
          icon="people-outline"
          loading={leaving}
          onPress={switchPlayer}
        />
      )}
    </Screen>
  );
}
