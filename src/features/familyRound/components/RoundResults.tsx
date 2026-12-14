import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text as RNText, View } from 'react-native';

import type { Round } from '@/api/types';
import {
  joinNames,
  podium,
  rankPlayers,
  winners,
  type RankedPlayer,
} from '@/features/familyRound/model';
import {
  Appear,
  Avatar,
  Badge,
  Button,
  Card,
  Celebration,
  Divider,
  Text,
  useTheme,
  withAlpha,
} from '@/ui';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Podium step heights by rank (tied players stand on the same height). */
const STEP = { 1: 76, 2: 54, 3: 40 } as const;

function medal(rank: number): string | null {
  return rank <= 3 ? MEDALS[rank - 1] : null;
}

/** One podium place: avatar, name, points, a step with the medal (and "Tie!" when shared). */
function Place({ player }: { player: RankedPlayer }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const height = STEP[Math.min(3, player.rank) as 1 | 2 | 3];
  const first = player.rank === 1;
  return (
    <View style={[styles.place, { gap: 4 }]}>
      {player.tied ? <Badge label={t('round.results.tie')} tone="accent" sticker /> : null}
      <Avatar avatar={player.avatar} size={first ? 64 : 52} ring={first} />
      <Text variant="label" weight="bold" align="center" numberOfLines={1}>
        {player.nickname}
      </Text>
      <Text variant="caption" tone="muted" align="center">
        {t('round.results.points', { count: player.points })}
      </Text>
      <View
        style={[
          styles.step,
          {
            height,
            backgroundColor: first ? c.primary : withAlpha(c.primary, 0.22),
            borderTopLeftRadius: theme.radius.md,
            borderTopRightRadius: theme.radius.md,
          },
        ]}>
        <RNText style={styles.stepMedal}>{medal(player.rank)}</RNText>
      </View>
    </View>
  );
}

function ScoreRow({ player }: { player: RankedPlayer }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = `${t('round.results.rankA11y', {
    name: player.nickname,
    rank: player.rank,
    count: player.points,
    correct: player.correct,
    answered: player.answered,
  })}${player.tied ? ` ${t('round.results.tieA11y')}` : ''}`;
  const m = medal(player.rank);
  return (
    <View
      style={[styles.row, { minHeight: theme.touchTarget, gap: theme.spacing.sm }]}
      accessible
      accessibilityLabel={label}>
      <View style={styles.rank}>
        {m ? (
          <RNText style={styles.rowMedal}>{m}</RNText>
        ) : (
          <Text weight="bold" tone="muted">
            {player.rank}
          </Text>
        )}
      </View>
      <Avatar avatar={player.avatar} size={40} />
      <View style={styles.flex}>
        <Text weight="bold" numberOfLines={1}>
          {player.nickname}
        </Text>
        <Text variant="caption" tone="muted">
          {t('round.results.right', { correct: player.correct, answered: player.answered })}
          {player.tied ? ` · ${t('round.results.tie')}` : ''}
        </Text>
      </View>
      <Text weight="bold">{t('round.results.points', { count: player.points })}</Text>
    </View>
  );
}

/** "Sam takes first place!", "Sam and Léa share first place!" or "It's a tie!". */
function headline(t: TFunction, ranked: RankedPlayer[], language: string): string {
  const top = winners(ranked);
  if (top.length === ranked.length) return t('round.results.allTied');
  if (top.length === 1) return t('round.results.winner', { name: top[0].nickname });
  return t('round.results.sharedWin', {
    names: joinNames(
      top.map((p) => p.nickname),
      language,
    ),
  });
}

/**
 * The family scoreboard: a podium for the top three (shared places stand on the same step and
 * say "Tie!"), then every player's points and right answers. Warm copy for everyone; the
 * celebration (and the confetti the screen adds) follows the world and reduced motion.
 * `stopped`: the round was stopped early (no podium, no celebration).
 */
export function RoundResults({
  round,
  onPlayAgain,
  onDone,
  starting,
  stopped,
}: {
  round: Round;
  onPlayAgain: () => void;
  onDone: () => void;
  starting?: boolean;
  stopped?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const ranked = rankPlayers(round.players);
  const top = winners(ranked);
  const places = podium(ranked);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={[styles.center, { gap: theme.spacing.xs }]}>
        {stopped ? null : (
          <Celebration size={96} avatar={top.length === 1 ? top[0].avatar : undefined} />
        )}
        <Text variant="display" align="center" accessibilityRole="header">
          {stopped ? t('round.results.stoppedTitle') : t('round.results.title')}
        </Text>
        <Text variant="bodyLarge" tone="muted" align="center" accessibilityLiveRegion="polite">
          {stopped ? t('round.results.stoppedBody') : headline(t, ranked, i18n.language)}
        </Text>
      </View>

      {stopped ? null : (
        <Appear>
          <View
            style={[styles.podium, { gap: theme.spacing.sm }]}
            accessibilityLabel={t('round.results.podium')}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden>
            {places.map((p) => (
              <Place key={p.member_id} player={p} />
            ))}
          </View>
        </Appear>
      )}

      <Card padding="sm">
        {ranked.map((p, i) => (
          <View key={p.member_id}>
            {i > 0 ? <Divider /> : null}
            <ScoreRow player={p} />
          </View>
        ))}
      </Card>

      {stopped ? null : (
        <Text tone="muted" align="center">
          {t('round.results.kind')}
        </Text>
      )}

      <Button
        title={t('round.results.playAgain')}
        icon="refresh"
        size="lg"
        onPress={onPlayAgain}
        loading={starting}
      />
      <Button title={t('common.done')} variant="outline" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  place: { flex: 1, maxWidth: 140, alignItems: 'center' },
  step: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  stepMedal: { fontSize: 26 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rank: { width: 32, alignItems: 'center' },
  rowMedal: { fontSize: 22 },
  flex: { flex: 1 },
});
