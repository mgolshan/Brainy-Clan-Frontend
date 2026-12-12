import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { PlaySession } from '@/api/types';
import { refreshAfterWarmup } from '@/features/onboarding/warmup';
import { Button, Celebration, Text, useTheme } from '@/ui';

/**
 * End of the FTUE warm-up: a short, friendly "well done" with the points earned (right or wrong,
 * the warm-up always completes), then a clear choice: a full game (category picker) or Home. No
 * confetti — the small celebration already respects reduced motion.
 */
export function WarmupFinish({
  session,
  avatar,
}: {
  session: Pick<PlaySession, 'points'>;
  avatar?: string | null;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  // `first_game` is now done on the server: refresh the checklist.
  useEffect(refreshAfterWarmup, []);

  return (
    <View style={[styles.center, { gap: theme.spacing.md }]} accessibilityLiveRegion="polite">
      <Celebration size={96} avatar={avatar} />
      <Text variant="heading" align="center" accessibilityRole="header">
        {t('onboarding.warmup.doneTitle')}
      </Text>
      <Text variant="bodyLarge" align="center">
        {session.points > 0
          ? t('onboarding.warmup.donePoints', { count: session.points })
          : t('onboarding.warmup.doneNoPoints')}
      </Text>
      <Text tone="muted" align="center">
        {t('onboarding.warmup.doneBody')}
      </Text>
      <Button
        title={t('onboarding.warmup.playFull')}
        icon="play"
        size="lg"
        onPress={() => router.replace('/play')}
      />
      <Button
        title={t('onboarding.warmup.backHome')}
        icon="home-outline"
        variant="outline"
        onPress={() => router.replace('/')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
});
