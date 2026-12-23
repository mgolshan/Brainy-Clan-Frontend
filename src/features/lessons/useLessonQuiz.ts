import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import type { LessonAnswerResult, LessonSession, SessionItem } from '@/api/types';
import { getChallenge, isPlayable } from '@/challenges/registry';
import { invalidateAfterPoints, invalidateLessons, useLessonSource } from '@/features/lessons/api';
import { isLessonLocked, type LessonScore } from '@/features/lessons/model';
import { holdAutoLock } from '@/features/sharedDevice/autoLock';

export interface QuizFeedback {
  itemId: number;
  response: unknown;
  result: LessonAnswerResult;
  correctText: string | null;
}

/**
 * - `idle`: not started; `starting`: `POST /lessons/{id}/start`; `question` / `feedback`;
 * - `done`: every question answered (result screen); `locked`: 403 `lesson_locked`;
 * - `error`: the start failed (retry).
 */
export type QuizPhase = 'idle' | 'starting' | 'question' | 'feedback' | 'done' | 'locked' | 'error';

function describeCorrect(item: SessionItem | undefined, correct: unknown): string | null {
  if (!item) return null;
  const def = getChallenge(item.type);
  return def && def.isValidPayload(item.payload)
    ? def.describeCorrect(item.payload, correct)
    : null;
}

/**
 * The questions after a lesson (API.md "Lessons" → start): a lesson session of multiple-choice
 * items answered with the normal answer endpoint. No blunder cap and no second chance: it ends
 * when every question is answered. Points only on the first completion (`practice` later).
 */
export function useLessonQuiz(lessonId: number, memberId?: number) {
  const source = useLessonSource();
  const [phase, setPhase] = useState<QuizPhase>('idle');
  const [session, setSession] = useState<LessonSession | null>(null);
  const [items, setItems] = useState<SessionItem[]>([]);
  const [answered, setAnswered] = useState<Set<number>>(() => new Set());
  const [pending, setPending] = useState<{ itemId: number; response: unknown } | null>(null);
  const [feedback, setFeedback] = useState<QuizFeedback | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [score, setScore] = useState<LessonScore>({
    correct: 0,
    total: 0,
    points: 0,
    practice: false,
  });
  const shownAt = useRef<{ itemId: number; at: number } | null>(null);

  const playable = useMemo(() => items.filter(isPlayable), [items]);
  const currentItem = feedback
    ? playable.find((it) => it.id === feedback.itemId)
    : playable.find((it) => !answered.has(it.id));
  // Measure `time_ms` from when a question is first shown.
  useEffect(() => {
    if (currentItem && shownAt.current?.itemId !== currentItem.id) {
      shownAt.current = { itemId: currentItem.id, at: Date.now() };
    }
  }, [currentItem]);

  const start = useCallback(async () => {
    setPhase('starting');
    setError(null);
    setFeedback(null);
    setPending(null);
    setAnswered(new Set());
    try {
      const payload = await source.start(lessonId);
      const list = payload.items.filter((it) => !it.answered);
      const usable = list.filter(isPlayable);
      setSession(payload.session);
      setItems(list);
      setScore({
        correct: 0,
        total: usable.length,
        points: 0,
        practice: payload.session.practice === true,
      });
      setPhase(usable.length > 0 ? 'question' : 'done');
    } catch (e) {
      setError(e);
      setPhase(isLessonLocked(e) ? 'locked' : 'error');
    }
  }, [lessonId, source]);

  const finish = useCallback(() => {
    if (source.live) invalidateLessons(memberId);
    setPhase('done');
  }, [memberId, source.live]);

  const submit = useCallback(
    async (response: unknown) => {
      if (!session || !currentItem || pending || feedback) return;
      const itemId = currentItem.id;
      const timeMs = shownAt.current?.itemId === itemId ? Date.now() - shownAt.current.at : 0;
      setPending({ itemId, response });
      setError(null);
      const release = holdAutoLock();
      try {
        const result = await source.answer(session.id, {
          session_item_id: itemId,
          response,
          time_ms: Math.max(0, timeMs),
        });
        setSession(result.session);
        setAnswered((prev) => new Set(prev).add(itemId));
        setScore((prev) => ({
          ...prev,
          correct: prev.correct + (result.is_correct ? 1 : 0),
          points: prev.points + Math.max(0, result.points_awarded),
          practice: prev.practice || result.session.practice === true,
        }));
        if (source.live && result.points_awarded > 0) invalidateAfterPoints();
        setFeedback({
          itemId,
          response,
          result,
          correctText: describeCorrect(currentItem, result.correct_response),
        });
        setPhase('feedback');
      } catch (e) {
        if (e instanceof ApiError && e.code === 'item_already_answered') {
          // Scored before (a retried request): move on.
          setAnswered((prev) => new Set(prev).add(itemId));
          if (!playable.some((it) => it.id !== itemId && !answered.has(it.id))) finish();
        } else if (isLessonLocked(e)) {
          setPhase('locked');
        }
        setError(e);
      } finally {
        setPending(null);
        release();
      }
    },
    [session, currentItem, pending, feedback, source, playable, answered, finish],
  );

  /** Continue after the feedback: the next question, or the result. */
  const next = useCallback(() => {
    setFeedback(null);
    const left = playable.filter((it) => !answered.has(it.id));
    if (left.length === 0) finish();
    else setPhase('question');
  }, [playable, answered, finish]);

  const isLast = playable.filter((it) => !answered.has(it.id)).length === 0;

  return {
    phase,
    session,
    currentItem,
    pending,
    feedback,
    error,
    score,
    isLast,
    position: Math.min(playable.length, answered.size + (feedback ? 0 : 1)),
    count: playable.length,
    start,
    submit,
    next,
  };
}
