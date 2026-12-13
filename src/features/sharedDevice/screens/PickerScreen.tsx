import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import type { PickerProfile, SharedDevicePicker } from '@/api/types';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { HelpLink } from '@/features/help/HelpLink';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { PinPad, useShortWindow } from '@/features/sharedDevice/components/PinPad';
import { ProfileTile } from '@/features/sharedDevice/components/ProfileTile';
import {
  deviceNoun,
  usePicker,
  useSetupPin,
  useSwitchProfile,
  type DeviceNoun,
} from '@/features/sharedDevice/hooks';
import {
  isWrongPin,
  pinErrorMessage,
  pinLockEndsAt,
  usePinLock,
  wrongPinMessage,
} from '@/features/sharedDevice/pinLock';
import {
  filterProfiles,
  isLockedNow,
  unlockers,
  SEARCH_FROM,
} from '@/features/sharedDevice/picker';
import { errorMessage } from '@/lib/errorMessage';
import { usePreferences } from '@/store/preferences';
import { useSharedDevice } from '@/store/sharedDevice';
import {
  Avatar,
  Button,
  Card,
  ErrorState,
  Loading,
  Screen,
  Text,
  TextField,
  ThemeProvider,
  gridColumns,
  isThemeKey,
  useTheme,
} from '@/ui';

/** Where the picker is: the grid, or one of the steps for the chosen profile. */
export type PickerStep =
  | { kind: 'list' }
  | { kind: 'pin'; profile: PickerProfile }
  | { kind: 'pickParent'; profile: PickerProfile }
  | { kind: 'parentPin'; profile: PickerProfile; parent: PickerProfile }
  | { kind: 'setup'; profile: PickerProfile }
  | { kind: 'pickTeacher'; profile: PickerProfile }
  | { kind: 'teacherPin'; profile: PickerProfile; teacher: PickerProfile }
  | { kind: 'newPin'; profile: PickerProfile; teacher: PickerProfile; teacherPin: string };

/** Shows a step in the chosen member's world (their scene, colours and look). */
function InWorld({ theme, children }: { theme: string; children: ReactNode }) {
  const outer = useTheme();
  const scheme = usePreferences((s) => s.colorScheme);
  return (
    <ThemeProvider
      themeKey={isThemeKey(theme) ? theme : 'modern'}
      schemePreference={scheme}
      textScale={outer.textScale}
      reducedMotion={outer.reducedMotion}>
      {children}
    </ThemeProvider>
  );
}

/** Avatar + greeting over a PIN step. */
function StepHeader({
  profile,
  title,
  body,
}: {
  profile: PickerProfile;
  title: string;
  body?: string;
}) {
  const theme = useTheme();
  const short = useShortWindow();
  return (
    <View style={[styles.stepHeader, { gap: theme.spacing.xs }]}>
      <Avatar avatar={profile.avatar} size={short ? 56 : 80} ring />
      <Text variant={short ? 'heading' : 'title'} align="center" accessibilityRole="header">
        {title}
      </Text>
      {body ? (
        <Text tone="muted" align="center">
          {body}
        </Text>
      ) : null}
    </View>
  );
}

/** Small grid of adult admins (a parent's or teacher's PIN). */
function UnlockerGrid({
  profiles,
  onPick,
}: {
  profiles: PickerProfile[];
  onPick: (profile: PickerProfile) => void;
}) {
  const theme = useTheme();
  const [width, onLayout] = useMeasuredWidth();
  const gap = theme.spacing.sm;
  const columns = gridColumns(width, 96, gap, 4);
  const tileWidth = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  return (
    <View onLayout={onLayout} style={[styles.grid, { gap }]}>
      {tileWidth > 0
        ? profiles.map((p) => (
            <ProfileTile
              key={p.member_id}
              profile={p}
              width={tileWidth}
              onPress={() => onPick(p)}
            />
          ))
        : null}
    </View>
  );
}

/** Type a PIN (own, a parent's or a teacher's). */
function PinStep({
  profile,
  owner,
  title,
  prompt,
  busy,
  error,
  onSubmit,
  onBack,
  children,
}: {
  /** Whose screen this is (tile, world). */
  profile: PickerProfile;
  /** Whose PIN is typed (lock state). */
  owner: PickerProfile;
  title: string;
  prompt: string;
  busy: boolean;
  error: unknown;
  onSubmit: (pin: string) => void;
  onBack: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [value, setValue] = useState('');
  const [shake, setShake] = useState(0);
  const [seenError, setSeenError] = useState<unknown>(error);
  const lock = usePinLock(error, owner.locked_until);
  const short = useShortWindow();

  if (error !== seenError) {
    setSeenError(error);
    if (error) {
      setValue('');
      if (isWrongPin(error)) setShake((n) => n + 1);
    }
  }

  const message = lock.locked
    ? `${t('pin.lockedTitle')} ${lock.countdown}`
    : error
      ? isWrongPin(error)
        ? wrongPinMessage(t, error)
        : pinErrorMessage(t, error)
      : null;

  return (
    <InWorld theme={profile.theme}>
      <Screen back onBack={onBack} width="reading">
        {/* Small phones: the prompt goes under the greeting, so the whole pad fits. */}
        <StepHeader profile={profile} title={title} body={short ? prompt : undefined} />
        <Card padding={short ? 'md' : 'lg'} style={{ gap: theme.spacing.xs }}>
          {short ? null : (
            <Text variant="heading" align="center">
              {prompt}
            </Text>
          )}
          <PinPad
            value={value}
            onChange={setValue}
            onSubmit={onSubmit}
            disabled={busy || lock.locked}
            message={message}
            messageTone={lock.locked ? 'warning' : 'danger'}
            shakeKey={shake}
            label={prompt}
            testID="unlock-pad"
          />
        </Card>
        {children}
      </Screen>
    </InWorld>
  );
}

function forgotHint(
  profile: PickerProfile,
  noun: DeviceNoun,
): 'forgotChild' | 'forgotStudent' | 'forgotAdult' {
  if (profile.admin_pin_unlocks) return 'forgotChild';
  if (noun === 'class' && profile.role !== 'admin') return 'forgotStudent';
  return 'forgotAdult';
}

/**
 * "Who's playing?" on a shared device: a grid of the family's (or class's) profiles, each tile in
 * the member's own world, with a lock badge for PIN profiles. Open profiles switch with a tap;
 * PIN profiles ask for the PIN (or a parent's PIN when an admin set it); profiles without a PIN
 * yet are set up first (adults sign in once; Classroom students use their code card or a
 * teacher's PIN). A search field helps from 13 profiles on (a class).
 */
export function PickerScreen({
  preview,
}: {
  /** Dev preview (`/dev/shared`): fixed picker data and step instead of the device's. */
  preview?: { data: SharedDevicePicker; step?: PickerStep };
} = {}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const picker = usePicker();
  const switchProfile = useSwitchProfile();
  const setupPin = useSetupPin();
  const [step, setStepState] = useState<PickerStep>(preview?.step ?? { kind: 'list' });
  const [query, setQuery] = useState('');
  const [width, onLayout] = useMeasuredWidth();
  const signInNext = useSharedDevice((s) => s.signInNext);

  // "Forgot PIN?" signed out to sign in again: open the sign-in screen once.
  useEffect(() => {
    if (!signInNext) return;
    useSharedDevice.getState().setSignInNext(false);
    router.push('/login');
  }, [signInNext]);

  const autoLock = picker.data?.auto_lock_minutes;
  useEffect(() => {
    if (autoLock) useSharedDevice.setState({ pickerAutoLockMinutes: autoLock });
  }, [autoLock]);

  const setStep = (next: PickerStep) => {
    switchProfile.reset();
    setupPin.reset();
    setStepState(next);
  };
  const toList = () => {
    setStep({ kind: 'list' });
    void picker.refetch();
  };

  // A failed refetch keeps showing the last picker.
  const data: SharedDevicePicker | undefined = preview?.data ?? picker.data;
  const profiles = useMemo(() => data?.profiles ?? [], [data]);
  const visible = useMemo(() => filterProfiles(profiles, query), [profiles, query]);

  // A profile that needs a PIN first now (changed since the picker loaded): show its setup.
  const switchError = switchProfile.error;
  useEffect(() => {
    if (switchError instanceof ApiError && switchError.code === 'pin_setup_required') {
      void picker.refetch();
    }
  }, [switchError, picker]);

  if (!data && picker.isPending) return <Loading label={t('common.loading')} />;
  if (!data) {
    return (
      <Screen title={t('picker.title')}>
        <ErrorState error={picker.error} onRetry={() => void picker.refetch()} />
      </Screen>
    );
  }

  const noun = deviceNoun(data.family.tier);
  const parents = unlockers(profiles);

  const choose = (profile: PickerProfile) => {
    if (profile.lock === 'setup') {
      setStep({ kind: 'setup', profile });
    } else if (profile.lock === 'pin' || isLockedNow(profile)) {
      setStep({ kind: 'pin', profile });
    } else {
      switchProfile.mutate({ profile });
    }
  };

  // An open profile is switching: "Loading Sam's world…" right away.
  if (switchProfile.isPending && step.kind === 'list') {
    const profile = switchProfile.variables?.profile;
    return (
      <InWorld theme={profile?.theme ?? 'modern'}>
        <Screen contentStyle={styles.center}>
          {profile ? <Avatar avatar={profile.avatar} size={96} ring /> : null}
          <Loading
            fill={false}
            label={t('sharedDevice.loadingWorld', { name: profile?.nickname ?? '' })}
          />
        </Screen>
      </InWorld>
    );
  }

  switch (step.kind) {
    case 'pin': {
      const { profile } = step;
      return (
        <PinStep
          profile={profile}
          owner={profile}
          title={t('unlock.title', { name: profile.nickname })}
          prompt={t('unlock.prompt')}
          busy={switchProfile.isPending}
          error={switchProfile.error}
          onSubmit={(pin) => switchProfile.mutate({ profile, pin })}
          onBack={toList}>
          {profile.admin_pin_unlocks && parents.length > 0 ? (
            <Button
              title={t('unlock.parentButton')}
              variant="outline"
              icon="people-outline"
              onPress={() =>
                parents.length === 1
                  ? setStep({ kind: 'parentPin', profile, parent: parents[0] })
                  : setStep({ kind: 'pickParent', profile })
              }
            />
          ) : null}
          <Text variant="caption" tone="muted" align="center">
            {t(`unlock.${forgotHint(profile, noun)}`)}
          </Text>
          {forgotHint(profile, noun) === 'forgotAdult' ? (
            <Button
              title={t('pin.signInAgain')}
              variant="ghost"
              size="sm"
              icon="log-in-outline"
              onPress={() => router.push('/login')}
            />
          ) : null}
        </PinStep>
      );
    }
    case 'pickParent': {
      const { profile } = step;
      return (
        <InWorld theme={profile.theme}>
          <Screen back onBack={() => setStep({ kind: 'pin', profile })} width="wide">
            <StepHeader profile={profile} title={t('unlock.pickParent')} />
            <UnlockerGrid
              profiles={parents}
              onPick={(parent) => setStep({ kind: 'parentPin', profile, parent })}
            />
          </Screen>
        </InWorld>
      );
    }
    case 'parentPin': {
      const { profile, parent } = step;
      return (
        <PinStep
          profile={profile}
          owner={parent}
          title={t('unlock.title', { name: profile.nickname })}
          prompt={t('unlock.parentPrompt', { name: parent.nickname })}
          busy={switchProfile.isPending}
          error={switchProfile.error}
          onSubmit={(pin) =>
            switchProfile.mutate({ profile, pin, unlockMemberId: parent.member_id })
          }
          onBack={() => setStep({ kind: 'pin', profile })}
        />
      );
    }
    case 'setup': {
      const { profile } = step;
      const adult = profile.setup_with.includes('sign_in');
      const withCode = profile.setup_with.includes('sign_in_code');
      const withTeacher = profile.setup_with.includes('admin_pin') && parents.length > 0;
      return (
        <InWorld theme={profile.theme}>
          <Screen back onBack={toList} width="reading">
            <StepHeader
              profile={profile}
              title={
                adult
                  ? t('setup.adultTitle', { name: profile.nickname })
                  : t('setup.studentTitle', { name: profile.nickname })
              }
              body={adult ? t('setup.adultBody') : t('setup.studentBody')}
            />
            <Card padding="lg" style={{ gap: theme.spacing.sm }}>
              {adult ? (
                <>
                  <Button
                    title={t('setup.signIn')}
                    icon="log-in-outline"
                    size="lg"
                    onPress={() => router.push('/login')}
                  />
                  <Button
                    title={t('setup.signInCode')}
                    variant="outline"
                    icon="phone-portrait-outline"
                    onPress={() => router.push('/code')}
                  />
                </>
              ) : null}
              {!adult && withCode ? (
                <Button
                  title={t('setup.codeCard')}
                  icon="card-outline"
                  size="lg"
                  onPress={() => router.push('/code')}
                />
              ) : null}
              {!adult && withTeacher ? (
                <Button
                  title={t('setup.teacherPin')}
                  variant="outline"
                  icon="school-outline"
                  onPress={() =>
                    parents.length === 1
                      ? setStep({ kind: 'teacherPin', profile, teacher: parents[0] })
                      : setStep({ kind: 'pickTeacher', profile })
                  }
                />
              ) : null}
            </Card>
            <HelpLink anchor="profile-pin" title={t('help.profilePin')} />
          </Screen>
        </InWorld>
      );
    }
    case 'pickTeacher': {
      const { profile } = step;
      return (
        <InWorld theme={profile.theme}>
          <Screen back onBack={() => setStep({ kind: 'setup', profile })} width="wide">
            <StepHeader profile={profile} title={t('setup.pickTeacher')} />
            <UnlockerGrid
              profiles={parents}
              onPick={(teacher) => setStep({ kind: 'teacherPin', profile, teacher })}
            />
          </Screen>
        </InWorld>
      );
    }
    case 'teacherPin': {
      const { profile, teacher } = step;
      return (
        <PinStep
          profile={profile}
          owner={teacher}
          title={t('setup.studentTitle', { name: profile.nickname })}
          prompt={t('setup.teacherPrompt', { name: teacher.nickname })}
          busy={setupPin.isPending}
          error={setupPin.error}
          onSubmit={(teacherPin) => setStep({ kind: 'newPin', profile, teacher, teacherPin })}
          onBack={() => setStep({ kind: 'setup', profile })}>
          <Text variant="caption" tone="muted" align="center">
            {t('setup.teacherHint', { name: profile.nickname })}
          </Text>
        </PinStep>
      );
    }
    case 'newPin': {
      const { profile, teacher, teacherPin } = step;
      const error = setupPin.error;
      // The teacher's PIN was wrong or is locked: back to it (with the message).
      if (
        error instanceof ApiError &&
        (error.code === 'pin_incorrect' || error.code === 'pin_locked')
      ) {
        setStepState({ kind: 'teacherPin', profile, teacher });
        return null;
      }
      const otherError =
        error && !(error instanceof ApiError && error.code === 'validation_failed')
          ? errorMessage(error, t)
          : null;
      return (
        <InWorld theme={profile.theme}>
          <Screen back onBack={() => setStep({ kind: 'teacherPin', profile, teacher })}>
            <StepHeader
              profile={profile}
              title={t('setup.studentNew', { name: profile.nickname })}
            />
            <Card padding="lg">
              <NewPinFlow
                busy={setupPin.isPending}
                error={
                  error instanceof ApiError && error.code === 'validation_failed' ? error : null
                }
                onComplete={(pin) =>
                  setupPin.mutate({ profile, teacherId: teacher.member_id, teacherPin, pin })
                }
                testID="student-new-pin"
              />
              {otherError ? (
                <Text tone="danger" align="center" accessibilityLiveRegion="polite">
                  {otherError}
                </Text>
              ) : null}
            </Card>
          </Screen>
        </InWorld>
      );
    }
    case 'list':
      break;
  }

  const gap = theme.spacing.sm;
  // Bigger text needs wider tiles (two per row on a phone at 1.6).
  const columns = gridColumns(width, Math.round(96 * Math.max(1, theme.textScale * 0.85)), gap, 6);
  const tileWidth = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  const openError =
    switchProfile.error && !pinLockEndsAt(switchProfile.error)
      ? errorMessage(switchProfile.error, t)
      : null;

  return (
    <Screen
      title={t('picker.title')}
      subtitle={`${data.family.name} · ${data.shared_device.name}`}
      width="wide"
      onRefresh={() => void picker.refetch()}
      refreshing={picker.isRefetching}>
      {profiles.length >= SEARCH_FROM ? (
        <TextField
          label={t('picker.search')}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      ) : (
        <Text tone="muted">{t('picker.hint')}</Text>
      )}
      {openError ? (
        <Text tone="danger" accessibilityLiveRegion="polite">
          {openError}
        </Text>
      ) : null}
      <View onLayout={onLayout} style={[styles.grid, { gap }]}>
        {tileWidth > 0
          ? visible.map((p) => (
              <ProfileTile
                key={p.member_id}
                profile={p}
                width={tileWidth}
                onPress={() => choose(p)}
              />
            ))
          : null}
      </View>
      {visible.length === 0 ? (
        <Text tone="muted" align="center">
          {profiles.length === 0 ? t('picker.empty') : t('picker.noMatch')}
        </Text>
      ) : null}
      <HelpLink anchor="shared-device" title={t(`sharedDevice.${noun}.help`)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  stepHeader: { alignItems: 'center' },
  center: { justifyContent: 'center', alignItems: 'center' },
});
