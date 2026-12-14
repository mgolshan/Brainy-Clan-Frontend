import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import type { RoundAnswerResult, RoundItem, RoundPlayer } from '@/api/types';
import { getChallenge, isPlayable } from '@/challenges/registry';
import {
  applyRoundAnswerResult,
  postRoundAnswer,
  useAbandonRound,
  useRound,
} from '@/features/familyRound/api';
import {
  asSessionItem,
  currentPlayer,
  currentRoundItem,
  findPlayer,
} from '@/features/familyRound/model';
import { holdAutoLock } from '@/features/sharedDevice/autoLock';

export interface RoundFeedback {
  itemId: number;
  response: unknown;
  result: RoundAnswerResult;
  correctText: string | null;
  /** Who answered. */
  player: RoundPlayer | undefined;
  /** Who plays next (undefined when that was the last turn). */
  next: RoundPlayer | undefined;
}

/**
 * What the round screen shows:
 * - `pass`: "Pass to Sam!" — the next player's question stays hidden until they tap
 * - `question`: the current turn's question, in that player's world
 * - `feedback`: the verdict of the answer just given
 * - `results`: the family scoreboard (round completed)
 * - `abandoned`: stopped early (points already won stay)
 * - `stuck`: active, but the current item is missing or can't be shown here (refresh)
 */
export type RoundPhase =
  'loading' | 'error' | 'pass' | 'question' | 'feedback' | 'results' | 'abandoned' | 'stuck';

function describeCorrect(item: RoundItem | undefined, correct: unknown): string | null {
  if (!item) return null;
  const def = getChallenge(item.type);
  return def && def.isValidPayload(item.payload)
    ? def.describeCorrect(item.payload, correct)
    : null;
}

/**
 * Turn logic for one family round, kept out of components: pass screen ↔ question ↔ feedback,
 * answers (one at a time, never queued offline: the family is right there to try again),
 * recovery when the device and the server disagree about the turn (`round_turn_mismatch`:
 * reload and continue at the server's `current_turn`; `round_not_active`: reload and show the
 * scoreboard), and abandon.
 */
export function useFamilyRound(
  roundId: number,
  { revealCurrent = false }: { revealCurrent?: boolean } = {},
) {
  const query = useRound(roundId);
  const abandonMutation = useAbandonRound(roundId);
  const payload = query.data;
  const round = payload?.round;

  /**
   * The item whose question the player asked to see ("I'm Sam — show my question").
   * `revealCurrent` (dev preview) starts on the current question.
   */
  const [revealedId, setRevealedId] = useState<number | null>(() =>
    revealCurrent ? (currentRoundItem(payload)?.id ?? null) : null,
  );
  const [pending, setPending] = useState<{ itemId: number; response: unknown } | null>(null);
  const [feedback, setFeedback] = useState<RoundFeedback | null>(null);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);
  /** The round moved on without this device (another answer got there first): say so once. */
  const [caughtUp, setCaughtUp] = useState(false);
  const shownAt = useRef<{ itemId: number; at: number } | null>(null);

  const item = feedback
    ? payload?.items.find((it) => it.id === feedback.itemId)
    : currentRoundItem(payload);
  const player = feedback ? feedback.player : round ? currentPlayer(round) : undefined;

  let phase: RoundPhase;
  if (query.isPending) phase = 'loading';
  else if (!payload || !round) phase = 'error';
  else if (feedback) phase = 'feedback';
  else if (round.status === 'completed') phase = 'results';
  else if (round.status === 'abandoned') phase = 'abandoned';
  else if (!item || !isPlayable(asSessionItem(item))) phase = 'stuck';
  else if (revealedId !== item.id) phase = 'pass';
  else phase = 'question';

  // Measure time_ms from when the question is shown (not from the pass screen).
  const questionId = phase === 'question' ? item?.id : undefined;
  useEffect(() => {
    if (questionId !== undefined && shownAt.current?.itemId !== questionId) {
      shownAt.current = { itemId: questionId, at: Date.now() };
    }
  }, [questionId]);

  const reveal = useCallback(() => {
    const current = currentRoundItem(payload);
    if (!current) return;
    setCaughtUp(false);
    setSubmitError(null);
    setRevealedId(current.id);
  }, [payload]);

  const reload = useCallback(() => void query.refetch(), [query]);

  const submit = useCallback(
    async (response: unknown) => {
      if (!item || !round || pending || feedback || phase !== 'question') return;
      const itemId = item.id;
      const timeMs = shownAt.current?.itemId === itemId ? Date.now() - shownAt.current.at : 0;
      const body = { round_item_id: itemId, response, time_ms: Math.max(0, timeMs) };
      const answering = currentPlayer(round);
      setPending({ itemId, response });
      setSubmitError(null);
      // A shared device must not go back to the picker while the answer is being scored.
      const release = holdAutoLock();
      try {
        const result = await postRoundAnswer(roundId, body);
        applyRoundAnswerResult(roundId, itemId, result);
        setFeedback({
          itemId,
          response,
          result,
          correctText: describeCorrect(item, result.correct_response),
          player: answering,
          next: findPlayer(result.round, result.round.current_turn?.member_id ?? undefined),
        });
        setPending(null);
      } catch (error) {
        setPending(null);
        if (error instanceof ApiError && error.code === 'round_turn_mismatch') {
          // The server is on another turn: reload and continue there, from its pass screen
          // (whoever's turn it is now must not see this player's question).
          setRevealedId(null);
          setCaughtUp(true);
          void query.refetch();
          return;
        }
        if (error instanceof ApiError && error.code === 'round_not_active') {
          // Completed or stopped meanwhile: the reload shows the scoreboard.
          setRevealedId(null);
          void query.refetch();
          return;
        }
        setSubmitError(error instanceof ApiError ? error : null);
      } finally {
        release();
      }
    },
    [item, round, pending, feedback, phase, roundId, query],
  );

  /** "Next: Alex" / "See the scores": back to the pass screen (or the scoreboard). */
  const next = useCallback(() => {
    setFeedback(null);
    setRevealedId(null);
  }, []);

  const abandon = useCallback(() => abandonMutation.mutateAsync(), [abandonMutation]);

  return {
    query,
    round,
    items: payload?.items ?? [],
    phase,
    item,
    sessionItem: item ? asSessionItem(item) : undefined,
    player,
    pending,
    feedback,
    submitError,
    caughtUp,
    reveal,
    submit,
    next,
    reload,
    abandon,
    abandonState: abandonMutation,
  };
}
