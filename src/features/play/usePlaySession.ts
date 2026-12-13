import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import type { AnswerResult, SessionItem } from '@/api/types';
import { getChallenge, isPlayable } from '@/challenges/registry';
import { useMe } from '@/features/auth/hooks';
import { holdAutoLock } from '@/features/sharedDevice/autoLock';
import {
  applyAnswerResult,
  postAnswer,
  useAdSecondChance,
  useAbandonSession,
  usePlaySessionQuery,
  useRedemption,
  useSecondChance,
} from '@/features/play/api';
import { flushAnswerQueue, subscribeToFlush, useAnswerQueue } from '@/features/play/answerQueue';
import { rewardedAds } from '@/features/play/rewardedAd';

/** How long a correct quick-flow answer (Math Sprint) stays on screen before the next item. */
export const QUICK_FLOW_DELAY_MS = 1200;

export interface AnswerFeedback {
  itemId: number;
  response: unknown;
  result: AnswerResult;
  correctText: string | null;
}

/**
 * What the play screen should show:
 * - `question`: render `currentItem`
 * - `feedback`: the last answer's verdict (`feedback`)
 * - `waitingOffline`: answer queued, will be scored when back online
 * - `completed` / `failed` / `abandoned`: end states
 * - `outOfItems`: active but no playable item left (unknown types skipped) → refresh or leave
 */
export type PlayPhase =
  | 'loading'
  | 'error'
  | 'question'
  | 'feedback'
  | 'waitingOffline'
  | 'completed'
  | 'failed'
  | 'abandoned'
  | 'outOfItems';

function describeCorrect(item: SessionItem | undefined, correct: unknown): string | null {
  if (!item) return null;
  const def = getChallenge(item.type);
  return def && def.isValidPayload(item.payload)
    ? def.describeCorrect(item.payload, correct)
    : null;
}

/**
 * Session logic for one play session, kept out of components: current item selection (unknown
 * challenge types skipped), answer submission with offline queueing, feedback, second chances,
 * redemption round and abandon.
 */
export function usePlaySession(sessionId: number) {
  const query = usePlaySessionQuery(sessionId);
  const secondChance = useSecondChance(sessionId);
  const me = useMe().data;
  const adChance = useAdSecondChance(sessionId, me?.member?.id);
  const redemption = useRedemption(sessionId);
  const abandon = useAbandonSession(sessionId);

  const [pending, setPending] = useState<{ itemId: number; response: unknown } | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);
  const shownAt = useRef<{ itemId: number; at: number } | null>(null);

  const allQueued = useAnswerQueue((s) => s.items);
  const queued = useMemo(
    () => allQueued.filter((q) => q.sessionId === sessionId),
    [allQueued, sessionId],
  );
  const session = query.data?.session;
  const items = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  const inRedemption = session?.status === 'redemption';
  const queuedIds = useMemo(() => new Set(queued.map((q) => q.body.session_item_id)), [queued]);

  /** Items for the current phase (normal vs redemption round), playable ones only. */
  const phaseItems = useMemo(
    () => items.filter((it) => it.is_redemption === inRedemption && isPlayable(it)),
    [items, inRedemption],
  );
  const skippedCount = useMemo(
    () => items.filter((it) => it.is_redemption === inRedemption && !isPlayable(it)).length,
    [items, inRedemption],
  );

  const currentItem = useMemo(() => {
    if (feedback) return items.find((it) => it.id === feedback.itemId);
    // While an answer is pending (or queued offline) keep showing that item, locked.
    if (pending) return items.find((it) => it.id === pending.itemId);
    return phaseItems.find((it) => !it.answered && !queuedIds.has(it.id));
  }, [feedback, pending, items, phaseItems, queuedIds]);

  // Measure time_ms from when an item is first shown.
  useEffect(() => {
    if (currentItem && shownAt.current?.itemId !== currentItem.id) {
      shownAt.current = { itemId: currentItem.id, at: Date.now() };
    }
  }, [currentItem]);

  // Results for answers that were queued offline arrive here once flushed.
  useEffect(
    () =>
      subscribeToFlush((event) => {
        if (event.answer.sessionId !== sessionId) return;
        setPending((p) => (p?.itemId === event.answer.body.session_item_id ? null : p));
        if (event.kind === 'scored') {
          const item = items.find((it) => it.id === event.answer.body.session_item_id);
          setFeedback({
            itemId: event.answer.body.session_item_id,
            response: event.answer.body.response,
            result: event.result,
            correctText: describeCorrect(item, event.result.correct_response),
          });
        }
      }),
    [sessionId, items],
  );

  const submit = useCallback(
    async (response: unknown) => {
      if (!currentItem || pending || feedback) return;
      const itemId = currentItem.id;
      const timeMs = shownAt.current?.itemId === itemId ? Date.now() - shownAt.current.at : 0;
      const body = { session_item_id: itemId, response, time_ms: Math.max(0, timeMs) };
      setPending({ itemId, response });
      setSubmitError(null);
      // A shared device must not go back to the picker while a timed answer is being scored.
      const release = holdAutoLock();
      try {
        const result = await postAnswer(sessionId, body);
        applyAnswerResult(sessionId, itemId, result);
        setFeedback({
          itemId,
          response,
          result,
          correctText: describeCorrect(currentItem, result.correct_response),
        });
        setPending(null);
      } catch (error) {
        if (error instanceof ApiError && error.isNetworkError) {
          // Keep `pending` so the screen shows "waiting for connection".
          useAnswerQueue.getState().enqueue({ sessionId, body, queuedAt: Date.now() });
          return;
        }
        setPending(null);
        if (error instanceof ApiError) {
          setSubmitError(error);
          if (error.status === 409) void query.refetch();
        }
      } finally {
        release();
      }
    },
    [currentItem, pending, feedback, sessionId, query],
  );

  const next = useCallback(() => setFeedback(null), []);

  // Quick-flow challenges (Math Sprint): a correct answer moves on by itself while the session
  // keeps going; wrong answers wait for "Continue" so the correct answer can be read.
  const feedbackItem = feedback ? items.find((it) => it.id === feedback.itemId) : undefined;
  const autoAdvance =
    !!feedback &&
    feedback.result.is_correct &&
    !!feedbackItem &&
    !!getChallenge(feedbackItem.type)?.quickFlow &&
    (session?.status === 'active' || session?.status === 'redemption');
  useEffect(() => {
    if (!autoAdvance) return;
    const timer = setTimeout(() => setFeedback(null), QUICK_FLOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, feedback]);

  const retryQueued = useCallback(() => void flushAnswerQueue(), []);

  const takeFreeSecondChance = useCallback(
    () => secondChance.mutateAsync({ method: 'free' }),
    [secondChance],
  );

  // Rewarded ad: only when the server allows it for this member and session (never children),
  // and this build can show ads (not web / Expo Go / without an ad unit).
  const adAllowed = me?.policy.second_chance.ad_allowed === true && rewardedAds.available;
  const adAvailable = adAllowed && session?.second_chance.ad_available === true;

  // Forget the last ad attempt (error / "watch to the end") once the game is running again.
  const resetAd = adChance.mutation.reset;
  const adPending = adChance.mutation.isPending;
  useEffect(() => {
    if (session?.status === 'active' && !adPending) resetAd();
  }, [session?.status, adPending, resetAd]);

  let phase: PlayPhase;
  if (query.isPending) phase = 'loading';
  else if (!session) phase = 'error';
  else if (feedback) phase = 'feedback';
  else if (pending && queuedIds.has(pending.itemId)) phase = 'waitingOffline';
  else if (session.status === 'completed') phase = 'completed';
  else if (session.status === 'failed') phase = 'failed';
  else if (session.status === 'abandoned') phase = 'abandoned';
  else if (currentItem) phase = 'question';
  else phase = 'outOfItems';

  const redemptionItems = items.filter((it) => it.is_redemption);
  const redemptionProgress = {
    answered: redemptionItems.filter((it) => it.answered).length,
    total: redemptionItems.length,
  };

  return {
    query,
    session,
    phase,
    currentItem,
    pending,
    feedback,
    submitError,
    skippedCount,
    inRedemption,
    redemptionProgress,
    submit,
    next,
    retryQueued,
    freeSecondChance: takeFreeSecondChance,
    secondChanceState: secondChance,
    adAvailable,
    watchAd: adChance.mutation.mutateAsync,
    adState: adChance.mutation,
    adStage: adChance.stage,
    startRedemption: redemption.mutateAsync,
    redemptionState: redemption,
    abandon: abandon.mutateAsync,
    abandonState: abandon,
  };
}
