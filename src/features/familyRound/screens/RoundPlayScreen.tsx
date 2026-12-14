import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { cardPaddingFor } from '@/challenges/fit';
import { PlayFitProvider, useCompactScreen } from '@/challenges/playFit';
import { getChallenge } from '@/challenges/registry';
import { ConfirmSheet } from '@/features/chat/components/ConfirmSheet';
import { PassView } from '@/features/familyRound/components/PassView';
import { PlayerWorld, RoundTopBar } from '@/features/familyRound/components/RoundChrome';
import { RoundResults } from '@/features/familyRound/components/RoundResults';
import { presetParams } from '@/features/familyRound/model';
import { useFamilyRound } from '@/features/familyRound/useFamilyRound';
import { FeedbackPanel } from '@/features/play/components/FeedbackPanel';
import { usePlayScreenFit } from '@/features/play/usePlayScreenFit';
import { useAutoLockStretch } from '@/features/sharedDevice/autoLock';
import { useSoundEffects } from '@/features/sound';
import { errorMessage } from '@/lib/errorMessage';
import { Card, Confetti, EmptyState, ErrorState, Loading, Screen, Text, useTheme } from '@/ui';

type RoundPlay = ReturnType<typeof useFamilyRound>;

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** The question and its feedback, in the answering player's world. */
function TurnView({ play, onClose }: { play: RoundPlay; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const sound = useSoundEffects();
  const playSound = sound.play;
  const { round, item, sessionItem, player, feedback, phase } = play;
  const fitting = usePlayScreenFit({
    itemKey: item?.id,
    measuring: phase === 'question',
    feedback: phase === 'feedback',
  });

  // Verdict sound + haptic (the device member's sound setting, the player's world pack).
  useEffect(() => {
    if (feedback) playSound(feedback.result.is_correct ? 'correct' : 'wrong');
  }, [feedback, playSound]);

  const definition = sessionItem ? getChallenge(sessionItem.type) : undefined;
  const Challenge = definition?.component;
  if (!round || !item || !sessionItem || !Challenge) return null;

  return (
    <Screen width="reading" plain edges={['top', 'bottom']} {...fitting.screenProps}>
      <RoundTopBar
        round={round}
        turn={item.turn}
        onClose={onClose}
        player={player}
        points={item.points}
      />
      <Card
        key={item.id}
        padding={cardPaddingFor(fitting.fit.compact, fitting.fit.level)}
        style={{ gap: theme.spacing.sm }}>
        <PlayFitProvider value={fitting.fit}>
          <View onLayout={fitting.onChallengeLayout}>
            <Challenge
              item={sessionItem}
              avatar={player?.avatar}
              onSubmit={(response) => void play.submit(response)}
              pending={play.pending?.itemId === item.id ? play.pending.response : null}
              result={
                feedback && feedback.itemId === item.id
                  ? {
                      isCorrect: feedback.result.is_correct,
                      correctResponse: feedback.result.correct_response,
                      submitted: feedback.response,
                    }
                  : null
              }
            />
          </View>
        </PlayFitProvider>
      </Card>

      {phase === 'question' && play.submitError ? (
        <Text tone="danger" accessibilityLiveRegion="polite">
          {errorMessage(play.submitError, t)}
        </Text>
      ) : null}

      {phase === 'feedback' && feedback ? (
        <FeedbackPanel
          isCorrect={feedback.result.is_correct}
          correctText={feedback.correctText}
          explanation={feedback.result.explanation}
          pointsAwarded={feedback.result.points_awarded}
          onContinue={play.next}
          avatar={player?.avatar}
          continueLabel={
            feedback.next && feedback.result.round.status === 'active'
              ? t('round.next', { name: feedback.next.nickname })
              : t('round.seeScores')
          }
        />
      ) : null}

      {phase === 'question' ? (
        <View
          onLayout={fitting.onSlackLayout}
          style={{
            flexGrow: 1,
            marginTop: -(fitting.fit.compact ? theme.spacing.sm : theme.spacing.md),
          }}
        />
      ) : null}
    </Screen>
  );
}

/** Pass screen in the next player's world. */
function PassScreen({ play, onClose }: { play: RoundPlay; onClose: () => void }) {
  const compact = useCompactScreen();
  const { round, player } = play;
  if (!round || !player) return null;
  return (
    <Screen width="reading" edges={['top', 'bottom']} compact={compact}>
      <PassView
        round={round}
        player={player}
        onReveal={play.reveal}
        onClose={onClose}
        caughtUp={play.caughtUp}
      />
    </Screen>
  );
}

/**
 * A family round on one device: pass screen ("Pass to Sam!") → Sam's question in Sam's world →
 * feedback ("Next: Alex") → pass screen … → the family scoreboard. The X stops the round
 * ("Points already won stay."). While the round is on screen a shared device waits longer before
 * locking (`useAutoLockStretch`).
 */
export function RoundPlayScreen({
  roundId,
  revealCurrent,
}: {
  roundId: number;
  /** Dev preview: open on the current question instead of the pass screen. */
  revealCurrent?: boolean;
}) {
  const { t } = useTranslation();
  const play = useFamilyRound(roundId, { revealCurrent });
  const sound = useSoundEffects();
  const playSound = sound.play;
  const [confirmStop, setConfirmStop] = useState(false);
  const { phase, round } = play;

  const playing = phase === 'pass' || phase === 'question' || phase === 'feedback';
  useAutoLockStretch(playing && round?.status === 'active');

  useEffect(() => {
    if (phase === 'results') playSound('celebrate');
  }, [phase, playSound]);

  if (phase === 'loading') return <Loading />;
  if (phase === 'error' || !round) {
    return (
      <Screen back>
        <ErrorState error={play.query.error} onRetry={play.reload} />
      </Screen>
    );
  }

  const playAgain = () =>
    router.replace({ pathname: '/family-round', params: { ...presetParams(round), again: '1' } });

  const stop = confirmStop ? (
    <ConfirmSheet
      title={t('round.stop.title')}
      body={
        play.abandonState.error
          ? `${t('round.stop.body')}
${errorMessage(play.abandonState.error, t)}`
          : t('round.stop.body')
      }
      confirmLabel={t('round.stop.button')}
      cancelLabel={t('round.stop.keep')}
      confirmIcon="exit-outline"
      busy={play.abandonState.isPending}
      onCancel={() => setConfirmStop(false)}
      onConfirm={() =>
        void play
          .abandon()
          .then(() => setConfirmStop(false))
          .catch(() => undefined)
      }
    />
  ) : null;
  const openStop = () => {
    play.abandonState.reset();
    setConfirmStop(true);
  };

  if (phase === 'results' || phase === 'abandoned') {
    return (
      <Screen width="reading" edges={['top', 'bottom']}>
        <RoundResults
          round={round}
          stopped={phase === 'abandoned'}
          onPlayAgain={playAgain}
          onDone={leave}
        />
        {phase === 'results' ? <Confetti /> : null}
      </Screen>
    );
  }

  if (phase === 'stuck') {
    return (
      <Screen back onBack={openStop}>
        <EmptyState
          title={t('round.stuck.title')}
          body={t('round.stuck.body')}
          emoji="📭"
          icon="file-tray-outline"
          actionLabel={t('common.retry')}
          onAction={play.reload}
        />
        {stop}
      </Screen>
    );
  }

  const world = play.player?.theme ?? 'modern';
  return (
    <PlayerWorld theme={world}>
      {phase === 'pass' ? (
        <PassScreen play={play} onClose={openStop} />
      ) : (
        <TurnView play={play} onClose={openStop} />
      )}
      {stop}
    </PlayerWorld>
  );
}
