import '@/i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavThemeProvider,
  type Href,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { queryClient, wireQueryClientToDevice } from '@/api/queryClient';
import { AppThemeProvider } from '@/features/app/AppThemeProvider';
import { resetMemberState } from '@/features/app/resetMemberState';
import { useMinVersionGate } from '@/features/app/useHealth';
import { useBootCardGate } from '@/features/app/welcomeCard/bootCardGate';
import { BootWelcomeCard } from '@/features/app/welcomeCard/WelcomeCard';
import { initMonitoring, setMonitoringMember, withMonitoring } from '@/features/app/sentry';
import { useLocaleSync } from '@/features/app/useLocaleSync';
import { useMe } from '@/features/auth/hooks';
import { configureNotifications } from '@/features/notifications/push';
import { useNotificationDeepLinks, usePushRegistration } from '@/features/notifications/usePush';
import { useAnswerQueueSync } from '@/features/play/answerQueue';
import { noteActivity, useAutoLock } from '@/features/sharedDevice/autoLock';
import { useSwitchPlayer } from '@/features/sharedDevice/hooks';
import { pinGate } from '@/features/sharedDevice/pinGate';
import { SwitchingScreen } from '@/features/sharedDevice/screens/SwitchingScreen';
import { useAppStatus } from '@/store/appStatus';
import { useSession } from '@/store/session';
import { useSharedDevice } from '@/store/sharedDevice';
import { ErrorState, Loading, useTheme } from '@/ui';
import { themeFonts } from '@/ui/themes/fonts';

// Error monitoring first, so startup errors are caught (no-op without EXPO_PUBLIC_SENTRY_DSN).
initMonitoring();

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Web social sign-in: when this page is the provider's popup returning to /oauth-callback, hand
// the result to the opener window and close (no-op otherwise).
if (Platform.OS === 'web') WebBrowser.maybeCompleteAuthSession();

// Foreground banners for pushes (no-op on web, in Expo Go and without an EAS project).
configureNotifications();

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(themeFonts);

  useEffect(() => {
    wireQueryClientToDevice();
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hide();
  }, [fontsLoaded, fontError]);

  // Keep the native splash up until the fonts are ready (falls back to system fonts on error).
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <QueryClientProvider client={queryClient}>
        <AppThemeProvider>
          <RootNavigator />
        </AppThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/** Auto-lock falls back to this many minutes when neither the policy nor the picker says. */
const DEFAULT_AUTO_LOCK_MINUTES = 5;

/** Any touch counts as activity for the shared-device auto-lock (never takes the touch). */
const markActivity = () => {
  noteActivity();
  return false;
};

/**
 * Auth guard routing. Exactly one group is reachable at a time:
 * update required → update screen; signed out → (auth) (on a shared device: the "Who's playing?"
 * picker); signed in without a family → (onboarding); on a shared device without the PIN the
 * member needs → create-pin; signed in with a family → tabs + play/family screens.
 */
function RootNavigator() {
  const theme = useTheme();
  const { t } = useTranslation();
  const sessionHydrated = useSession((s) => s.hydrated);
  const token = useSession((s) => s.token);
  const sharedKey = useSharedDevice((s) => s.key);
  const sharedHydrated = useSharedDevice((s) => s.hydrated);
  const switchingTo = useSharedDevice((s) => s.switchingTo);
  const pickerAutoLock = useSharedDevice((s) => s.pickerAutoLockMinutes);
  const resetPin = useSharedDevice((s) => s.resetPin);
  const signedInAt = useSession((s) => s.signedInAt);
  const hydrated = sessionHydrated && sharedHydrated;
  const me = useMe();
  const { switchPlayer } = useSwitchPlayer();
  const updateFlag = useAppStatus((s) => s.updateRequired);
  const minVersionGate = useMinVersionGate();

  useLocaleSync(me.data?.user.locale);

  // Monitoring knows only the member id (never names), and forgets it on sign-out.
  const memberId = token ? (me.data?.member?.id ?? null) : null;
  useEffect(() => setMonitoringMember(memberId), [memberId]);
  useAnswerQueueSync(!!token);

  // Drop everything of the account (cached server responses, queued answers, drafts...) once the
  // token disappears (sign-out, switch player, auto-lock, expired token). Nothing to drop on a
  // signed-out start: clearing then would also cancel the public `/health` and `/legal`
  // requests already in flight (see `clearPrivateQueries`). A switch resets before it stores the
  // next member's token (`beginSwitch`).
  const hadToken = useRef(false);
  useEffect(() => {
    if (token) {
      hadToken.current = true;
      return;
    }
    if (!hadToken.current) return;
    hadToken.current = false;
    resetMemberState(queryClient);
  }, [token]);

  const navTheme = useMemo(() => {
    const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.tabBar,
        text: theme.colors.text,
        border: theme.colors.border,
        notification: theme.colors.danger,
      },
    };
  }, [theme]);

  const updateRequired = updateFlag || minVersionGate;
  const signedIn = !!token;
  const hasFamily = !!me.data?.family;
  // On a shared device the member is signed in through it (`me.shared_device`).
  const onSharedDevice = signedIn && !!sharedKey && !!me.data?.shared_device;
  const memberPin = me.data?.member?.pin;
  // An adult or Classroom member without a PIN creates one before playing here; after "Forgot
  // PIN? → Sign in again" the member chooses a new one first (`pinGate`).
  const signedInMemberId = signedIn ? me.data?.member?.id : undefined;
  const needsPin =
    pinGate({
      onSharedDevice,
      hasFamily,
      memberId: signedInMemberId,
      pin: memberPin,
      resetRequest: resetPin,
      signedInAt,
    }) !== null;
  // Someone else signed in after "Forgot PIN?": that reset is not theirs.
  useEffect(() => {
    if (resetPin && signedInMemberId !== undefined && signedInMemberId !== resetPin.memberId) {
      useSharedDevice.getState().setResetPin(null);
    }
  }, [resetPin, signedInMemberId]);
  const waitingForMe = signedIn && !me.data;
  // B9: adults re-accept updated Terms / Privacy Policy before anything else (`me.legal` is
  // absent on older backends = nothing to accept; children never see it).
  const needsLegal =
    signedIn && me.data?.legal?.needs_acceptance === true && !me.data.policy.is_child;

  // Where a guarded route sends the user. Explicit, because expo-router's own fallback is the
  // first unguarded route in its internal sort order, which in dev can be a /dev preview screen.
  const landing: Href = updateRequired
    ? '/update-required'
    : !signedIn
      ? sharedKey
        ? '/who'
        : '/welcome'
      : needsLegal
        ? '/legal-update'
        : !hasFamily
          ? '/create-family'
          : needsPin
            ? '/create-pin'
            : '/';

  usePushRegistration(token);
  useAutoLock({
    enabled: onSharedDevice && !switchingTo,
    minutes:
      me.data?.policy.shared_devices?.auto_lock_minutes ??
      pickerAutoLock ??
      DEFAULT_AUTO_LOCK_MINUTES,
    onLock: switchPlayer,
    isBusy: () => queryClient.isMutating() > 0,
  });
  useNotificationDeepLinks(hydrated && !updateRequired && signedIn && hasFamily && !needsLegal);

  const loading = !hydrated || (waitingForMe && me.isPending);
  // App start only: plain background for the first 400 ms, then the welcome card (kept ≥ 1.2 s
  // once shown) until loading is done; a fast boot never sees it (rule in `bootCardGate.ts`).
  const bootPhase = useBootCardGate(loading);
  let blocking: ReactNode = null;
  if (loading) {
    blocking = <Loading label={t('common.loading')} />;
  } else if (waitingForMe && me.isError && !updateRequired) {
    blocking = <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  }
  // "Loading Sam's world…" after a switch (replaces the stack, so the next member starts fresh).
  const switching = signedIn && !!switchingTo && !updateRequired;

  return (
    <NavThemeProvider value={navTheme}>
      {switching && switchingTo ? (
        <SwitchingScreen key={switchingTo.memberId} member={switchingTo} />
      ) : bootPhase === 'card' ? (
        <BootWelcomeCard />
      ) : bootPhase === 'blank' ? (
        <View style={[styles.flex, { backgroundColor: theme.colors.background }]} />
      ) : blocking ? (
        <View style={[styles.flex, styles.center, { backgroundColor: theme.colors.background }]}>
          {blocking}
        </View>
      ) : (
        <View style={styles.flex} onStartShouldSetResponderCapture={markActivity}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.background },
              animation: theme.reducedMotion ? 'none' : 'default',
            }}>
            <Stack.Protected guard={updateRequired} redirectTo={landing}>
              <Stack.Screen name="update-required" />
            </Stack.Protected>
            <Stack.Protected guard={!updateRequired && !signedIn} redirectTo={landing}>
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Protected guard={!updateRequired && needsLegal} redirectTo={landing}>
              <Stack.Screen name="legal-update" />
            </Stack.Protected>
            <Stack.Protected
              guard={!updateRequired && signedIn && !needsLegal && !hasFamily}
              redirectTo={landing}>
              <Stack.Screen name="(onboarding)" />
            </Stack.Protected>
            <Stack.Protected
              guard={!updateRequired && signedIn && !needsLegal && hasFamily && needsPin}
              redirectTo={landing}>
              <Stack.Screen name="create-pin" />
            </Stack.Protected>
            <Stack.Protected
              guard={!updateRequired && signedIn && !needsLegal && hasFamily && !needsPin}
              redirectTo={landing}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="play/[session]" options={{ gestureEnabled: false }} />
              <Stack.Screen name="family-round/index" />
              <Stack.Screen name="family-round/[round]" options={{ gestureEnabled: false }} />
              <Stack.Screen name="category/[id]" />
              <Stack.Screen name="lessons/[id]" />
              <Stack.Screen
                name="lesson/[id]"
                options={{
                  gestureEnabled: false,
                  animation: theme.reducedMotion ? 'none' : 'fade',
                }}
              />
              <Stack.Screen name="member/[id]" />
              <Stack.Screen name="invite" options={{ presentation: 'modal' }} />
              <Stack.Screen name="sign-in-code/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="goals/index" />
              <Stack.Screen name="goals/[id]" />
              <Stack.Screen name="goals/new" options={{ presentation: 'modal' }} />
              <Stack.Screen name="goals/edit/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="notifications" />
              <Stack.Screen name="member-notifications/[id]" />
              <Stack.Screen name="delete-account" />
              <Stack.Screen name="delete-family" />
              <Stack.Screen name="family-plan" />
              <Stack.Screen name="support" />
              <Stack.Screen name="classroom/index" />
              <Stack.Screen name="classroom/consent" />
              <Stack.Screen name="classroom/roster" />
              <Stack.Screen name="classroom/codes" />
              <Stack.Screen name="classroom/summary" />
              <Stack.Screen name="classroom/new-year" />
            </Stack.Protected>
            <Stack.Screen name="oauth-callback" />
            <Stack.Protected guard={__DEV__} redirectTo={landing}>
              <Stack.Screen name="dev/themes" />
              <Stack.Screen name="dev/sounds" />
              <Stack.Screen name="dev/games" />
              <Stack.Screen name="dev/play" />
              <Stack.Screen name="dev/shared" />
              <Stack.Screen name="dev/round" />
              <Stack.Screen name="dev/welcome" />
              <Stack.Screen name="dev/lessons" />
            </Stack.Protected>
          </Stack>
        </View>
      )}
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
    </NavThemeProvider>
  );
}

export default withMonitoring(RootLayout);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
});
