import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { useIsAdmin, useMe } from '@/features/auth/hooks';
import { canPostInMode, effectiveChatMode } from '@/features/chat/modes';
import { tipTextKey, tipVisible, type TipKey } from '@/features/onboarding/flows';
import { runId, useFtue, useFtueRun, useMarkSteps } from '@/features/onboarding/hooks';
import { Appear, Button, Card, Icon, Text, useTheme, type IconName } from '@/ui';

const TIP_VISUAL: Record<TipKey, { emoji: string; icon: IconName }> = {
  tip_play: { emoji: '🎮', icon: 'game-controller-outline' },
  tip_goals: { emoji: '🎯', icon: 'flag-outline' },
  tip_chat: { emoji: '👋', icon: 'chatbubbles-outline' },
};

/**
 * One-time coach mark at the top of Play, Goals and Chat (FTUE). It is marked as seen on the
 * server as soon as it shows (optimistic; a failure never brings it back in this run) and stays
 * on screen until "Got it" or the screen closes. Never blocks: it is a card in the page, not an
 * overlay. Hidden on older servers (404) and while the progress loads.
 */
export function CoachMark({ tip }: { tip: TipKey }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { onboarding, flow, variant, userId } = useFtue();
  const seen = useFtueRun((s) => s.shown.includes(runId(userId, tip)));
  const { mutate } = useMarkSteps();
  // Decided once per mount: once shown it stays until "Got it", even after the cache says done.
  const [showing, setShowing] = useState(false);
  const due = flow !== null && tipVisible(onboarding, tip, seen);
  if (due && !showing) setShowing(true);

  useEffect(() => {
    if (showing) mutate([tip]);
  }, [showing, mutate, tip]);

  const classroom = flow === 'teacher' || flow === 'student';
  const me = useMe().data;
  const canPost = canPostInMode(effectiveChatMode(me), useIsAdmin());
  const text = t(tipTextKey(tip, { kid: variant === 'kid', classroom, canPost }));
  if (!showing) return null;
  const visual = TIP_VISUAL[tip];

  return (
    <Appear>
      <Card variant="tinted" padding="md" accessibilityLabel={text}>
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          {theme.emojiIcons ? (
            <RNText style={styles.emoji} accessibilityElementsHidden>
              {visual.emoji}
            </RNText>
          ) : (
            <Icon name={visual.icon} color={theme.colors.primary} />
          )}
          <Text style={styles.flex} accessibilityLiveRegion="polite">
            {text}
          </Text>
        </View>
        <Button
          title={t('onboarding.tips.gotIt')}
          variant="ghost"
          size="sm"
          fullWidth={false}
          style={styles.end}
          onPress={() => setShowing(false)}
        />
      </Card>
    </Appear>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  emoji: { fontSize: 26 },
  end: { alignSelf: 'flex-end' },
});
