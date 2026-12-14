import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { RoundPayload } from '@/api/types';
import { useMe } from '@/features/auth/hooks';
import { useFamily } from '@/features/family/hooks';
import { seedRound, useAbandonRound, useCurrentRound } from '@/features/familyRound/api';
import { playedTurns, totalTurns } from '@/features/familyRound/components/RoundChrome';
import {
  activeMembers,
  canOfferRound,
  currentPlayer,
  roundNoun,
  type RoundNoun,
} from '@/features/familyRound/model';
import { errorMessage } from '@/lib/errorMessage';
import { Appear, Avatar, Button, Card, IconBubble, Icon, ProgressBar, Text, useTheme } from '@/ui';

/** How long "Tap again to stop" waits for the second tap. */
const CONFIRM_MS = 4_000;

function ContinueCard({ payload, noun }: { payload: RoundPayload; noun: RoundNoun }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { round } = payload;
  const abandon = useAbandonRound(round.id);
  const [confirming, setConfirming] = useState(false);
  const next = currentPlayer(round);
  const turn = round.current_turn?.turn ?? playedTurns(round) + 1;
  const of = totalTurns(round);
  const progress = next
    ? t('round.card.progress', { turn, of, name: next.nickname })
    : t('round.pass.turn', { turn, of });

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  const onContinue = () => {
    seedRound(payload);
    router.push({ pathname: '/family-round/[round]', params: { round: String(round.id) } });
  };
  const onStop = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    abandon.mutate();
  };

  return (
    <Appear>
      <Card
        variant="tinted"
        tint={theme.colors.accent}
        padding="md"
        style={{ gap: theme.spacing.sm }}>
        <Text variant="caption" tone="muted" weight="bold">
          {noun === 'class' ? t('round.classTitle') : t('round.familyTitle')}
        </Text>
        <View style={[styles.row, { gap: theme.spacing.xs }]}>
          {round.players.map((p) => (
            <Avatar
              key={p.member_id}
              avatar={p.avatar}
              size={36}
              ring={p.member_id === next?.member_id}
            />
          ))}
        </View>
        <ProgressBar value={of ? playedTurns(round) / of : 0} accessibilityLabel={progress} />
        <Text variant="caption" tone="muted">
          {progress}
        </Text>
        <Button
          title={noun === 'class' ? t('round.card.classContinue') : t('round.card.familyContinue')}
          icon="play"
          onPress={onContinue}
          disabled={abandon.isPending}
        />
        <Button
          title={confirming ? t('round.card.stopConfirm') : t('round.stop.button')}
          icon={confirming ? 'alert-circle-outline' : 'exit-outline'}
          variant={confirming ? 'danger' : 'ghost'}
          size="md"
          onPress={onStop}
          loading={abandon.isPending}
          accessibilityHint={confirming ? undefined : t('round.stop.body')}
        />
        {abandon.error ? <Text tone="danger">{errorMessage(abandon.error, t)}</Text> : null}
      </Card>
    </Appear>
  );
}

function StartCard({ noun }: { noun: RoundNoun }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const title = noun === 'class' ? t('round.classTitle') : t('round.familyTitle');
  return (
    <Appear>
      <Card padding="md" style={{ gap: theme.spacing.sm }}>
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <IconBubble size={48} color={theme.colors.accent}>
            <Icon name="people" size={24} color={theme.colors.accent} />
          </IconBubble>
          <View style={styles.flex}>
            <Text variant="title" accessibilityRole="header">
              {title}
            </Text>
            <Text variant="caption" tone="muted">
              {noun === 'class' ? t('round.card.classBody') : t('round.card.familyBody')}
            </Text>
          </View>
        </View>
        <Button
          title={t('round.card.setUp')}
          icon="people-outline"
          variant="secondary"
          onPress={() => router.push('/family-round')}
          testID="family-round-card"
        />
      </Card>
    </Appear>
  );
}

/**
 * Home / Play entry to the family round ("Class round" in a Classroom): "Continue the family
 * round" while I have an active one (`GET /family-rounds/current`), else a card to set one up —
 * only when the family has at least two active members.
 */
export function FamilyRoundCard() {
  const me = useMe().data;
  const family = useFamily();
  const current = useCurrentRound();
  const noun = roundNoun(me?.family?.tier);
  if (current.data) {
    return <ContinueCard key={current.data.round.id} payload={current.data} noun={noun} />;
  }
  const active = family.data
    ? activeMembers(family.data.members).length
    : (me?.family?.member_count ?? 0);
  if (!canOfferRound(active)) return null;
  return <StartCard noun={noun} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  flex: { flex: 1 },
});
