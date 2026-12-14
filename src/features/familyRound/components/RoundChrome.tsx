import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Round, RoundPlayer } from '@/api/types';
import { MIN_TOUCH } from '@/challenges/fit';
import { useCompactScreen } from '@/challenges/playFit';
import { usePreferences } from '@/store/preferences';
import {
  Avatar,
  Badge,
  Icon,
  PressableScale,
  ProgressBar,
  Text,
  ThemeProvider,
  isThemeKey,
  useTheme,
} from '@/ui';

/**
 * Shows its children in a player's own world (scene, colours, card look, type). Text scale and
 * reduced motion stay the device member's (the person holding the device set them up).
 */
export function PlayerWorld({ theme, children }: { theme: string; children: ReactNode }) {
  const outer = useTheme();
  const scheme = usePreferences((s) => s.colorScheme);
  return (
    <ThemeProvider
      themeKey={isThemeKey(theme) ? theme : 'modern'}
      schemePreference={scheme}
      textScale={outer.textScale}
      reducedMotion={outer.reducedMotion}
      calmTimers={outer.calmTimers}>
      {children}
    </ThemeProvider>
  );
}

/** Turns in the whole round (players × turns per player). */
export function totalTurns(round: Round): number {
  return round.current_turn?.of ?? round.players.length * round.turns_per_player;
}

/** Turns already played. */
export function playedTurns(round: Round): number {
  return round.players.reduce((sum, p) => sum + p.answered, 0);
}

/** Round close button (opens "Stop the round?"), 44 pt even on small phones. */
export function CloseButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useCompactScreen();
  const size = compact ? Math.max(MIN_TOUCH, theme.touchTarget - 16) : theme.touchTarget - 8;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('round.stop.button')}
      hitSlop={8}
      style={[
        styles.close,
        {
          width: Math.max(MIN_TOUCH, size),
          height: Math.max(MIN_TOUCH, size),
          borderRadius: theme.key === 'classic' ? theme.radius.md : size / 2,
          backgroundColor: theme.colors.surface,
          borderColor: theme.key === 'classic' ? theme.colors.borderStrong : theme.colors.border,
          borderWidth: theme.borderWidth,
        },
      ]}>
      <Icon name="close" color={theme.colors.text} />
    </PressableScale>
  );
}

/**
 * Top of a turn: close (stop the round), progress through all turns, "4/9"; on the question
 * also whose turn it is and what the question is worth.
 */
export function RoundTopBar({
  round,
  turn,
  onClose,
  player,
  points,
}: {
  round: Round;
  /** The turn on screen (1-based). */
  turn: number;
  onClose: () => void;
  /** Whose question is shown (question and feedback only). */
  player?: RoundPlayer;
  points?: number;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useCompactScreen();
  const of = totalTurns(round);
  const caption = t('round.pass.turn', { turn, of });
  return (
    <View style={{ gap: compact ? theme.spacing.xs : theme.spacing.sm }}>
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <CloseButton onPress={onClose} />
        <View style={styles.flex}>
          <ProgressBar value={of ? playedTurns(round) / of : 0} accessibilityLabel={caption} />
        </View>
        <Badge label={`${turn}/${of}`} tone="accent" />
      </View>
      {player ? (
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <Avatar avatar={player.avatar} size={compact ? 28 : 34} ring />
          <Text weight="bold" style={styles.flex} numberOfLines={1}>
            {t('round.turnOf', { name: player.nickname })}
          </Text>
          {(points ?? 1) > 1 ? (
            <View accessible accessibilityLabel={t('play.worth', { count: points })}>
              <Badge label={`+${points}`} tone="accent" icon="star" sticker />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  close: { alignItems: 'center', justifyContent: 'center' },
});
