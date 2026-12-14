import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import type { Round, RoundPlayer } from '@/api/types';
import { useCompactScreen } from '@/challenges/playFit';
import { RoundTopBar } from '@/features/familyRound/components/RoundChrome';
import { Appear, Avatar, Button, Card, Text, useTheme, withAlpha } from '@/ui';

/** Small scoreboard on the pass screen: every player, the next one highlighted. */
function ScoreStrip({ round, nextId }: { round: Round; nextId: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useCompactScreen();
  const size = compact ? 34 : 42;
  return (
    <View
      accessible
      accessibilityLabel={`${t('round.pass.scores')}: ${round.players
        .map((p) => `${p.nickname} ${t('round.results.points', { count: p.points })}`)
        .join(', ')}`}
      style={[styles.strip, { gap: theme.spacing.sm }]}>
      {round.players.map((p) => (
        <View
          key={p.member_id}
          style={[styles.stripItem, { opacity: p.member_id === nextId ? 1 : 0.72 }]}>
          <Avatar avatar={p.avatar} size={size} ring={p.member_id === nextId} />
          <Text variant="caption" weight="bold" numberOfLines={1}>
            {t('round.results.points', { count: p.points })}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Between turns: the next player's big avatar in their world, "Pass to Sam!", the turn, and
 * "I'm Sam — show my question" (the question stays hidden until then, so nobody sees the last
 * answer or peeks at the next question). Announced to screen readers.
 */
export function PassView({
  round,
  player,
  onReveal,
  onClose,
  caughtUp,
}: {
  round: Round;
  player: RoundPlayer;
  onReveal: () => void;
  onClose: () => void;
  /** The round moved on without this device: say so. */
  caughtUp?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useCompactScreen();
  const turn = round.current_turn?.turn ?? 1;
  const of = round.current_turn?.of ?? round.players.length * round.turns_per_player;
  const name = player.nickname;
  const title = turn <= 1 ? t('round.pass.first', { name }) : t('round.pass.title', { name });
  const announcement = t('round.pass.a11y', { name, turn, of });

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);

  return (
    <View style={[styles.fill, { gap: compact ? theme.spacing.sm : theme.spacing.md }]}>
      <RoundTopBar round={round} turn={turn} onClose={onClose} />
      <View style={[styles.center, { gap: compact ? theme.spacing.sm : theme.spacing.md }]}>
        <Appear>
          <View
            style={[
              styles.halo,
              {
                padding: compact ? theme.spacing.sm : theme.spacing.md,
                backgroundColor: withAlpha(theme.colors.primary, 0.14),
              },
            ]}>
            <Avatar avatar={player.avatar} size={compact ? 112 : 156} ring />
          </View>
        </Appear>
        <Text variant="caption" tone="muted" weight="bold" align="center">
          {t('round.pass.turn', { turn, of })}
        </Text>
        <Text
          variant="display"
          align="center"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          numberOfLines={2}>
          {title}
        </Text>
        <Text tone="muted" align="center">
          {t('round.pass.hint', { name })}
        </Text>
        {caughtUp ? (
          <Card variant="tinted" tint={theme.colors.warning} padding="sm">
            <Text variant="caption" weight="bold" align="center" accessibilityLiveRegion="polite">
              {t('round.pass.caughtUp')}
            </Text>
          </Card>
        ) : null}
      </View>
      <ScoreStrip round={round} nextId={player.member_id} />
      <Button
        title={t('round.pass.show', { name })}
        icon="eye-outline"
        size="lg"
        onPress={onReveal}
        testID="round-reveal"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  halo: { borderRadius: 999 },
  strip: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  stripItem: { alignItems: 'center', gap: 2, maxWidth: 64 },
});
