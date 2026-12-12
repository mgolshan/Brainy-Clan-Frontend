import { useMutation } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useCallback } from 'react';

import { ApiError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type { PlaySession, SessionPayload, StartSessionBody } from '@/api/types';
import { postStartSession, seedStartedSession } from '@/features/play/api';

/**
 * The FTUE "first game" step starts a warm-up (API.md "Warm-up game (FTUE, 2026-12-12)"): a
 * couple of easy questions, picked by the server, that make a new member familiar with playing.
 * When the server can't give one, the step quietly falls back to the normal category picker.
 */

export type WarmupStart =
  | { kind: 'warmup'; payload: SessionPayload }
  /**
   * Open the category picker instead (no message):
   * - `unavailable`: 409 `warmup_unavailable` (first game already done, or no content fits);
   * - `oldServer`: 422 (a server without `mode` asks for `category_id`) or 404;
   * - `error`: anything else (offline, 5xx, rate limit) — the picker handles those itself.
   */
  | { kind: 'fallback'; reason: 'unavailable' | 'oldServer' | 'error' };

export const WARMUP_BODY: StartSessionBody = { mode: 'warmup' };

export function warmupFallbackReason(
  error: unknown,
): Extract<WarmupStart, { kind: 'fallback' }>['reason'] {
  if (error instanceof ApiError) {
    if (error.code === 'warmup_unavailable') return 'unavailable';
    if (error.status === 422 || error.status === 404) return 'oldServer';
  }
  return 'error';
}

/** `POST /play/sessions { mode: "warmup" }`; never throws (a failure means "fall back"). */
export async function startWarmup(
  post: (body: StartSessionBody) => Promise<SessionPayload> = postStartSession,
): Promise<WarmupStart> {
  try {
    return { kind: 'warmup', payload: await post(WARMUP_BODY) };
  } catch (error) {
    return { kind: 'fallback', reason: warmupFallbackReason(error) };
  }
}

/** Where the step goes next: the warm-up's play screen, or the normal category picker. */
export function warmupDestination(result: WarmupStart): Href {
  if (result.kind === 'warmup') {
    return { pathname: '/play/[session]', params: { session: String(result.payload.session.id) } };
  }
  return '/play';
}

export function isWarmup(session: Pick<PlaySession, 'mode'> | undefined): boolean {
  return session?.mode === 'warmup';
}

/**
 * Start the warm-up from the checklist and open it (or the category picker). `starting` is true
 * while the request runs; repeated taps are ignored.
 */
export function useStartWarmup() {
  const mutation = useMutation({
    mutationFn: () => startWarmup(),
    onSuccess: (result) => {
      if (result.kind === 'warmup') seedStartedSession(result.payload);
      router.push(warmupDestination(result));
    },
  });
  const { mutate, isPending } = mutation;
  const start = useCallback(() => {
    if (!isPending) mutate();
  }, [isPending, mutate]);
  return { start, starting: isPending };
}

/** The warm-up is over: the checklist's "first game" tick is now stale. */
export function refreshAfterWarmup() {
  void queryClient.invalidateQueries({ queryKey: queryKeys.onboarding });
}
