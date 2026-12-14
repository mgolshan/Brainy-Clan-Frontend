import { useMutation, useQuery } from '@tanstack/react-query';

import { ApiError, api } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type {
  Envelope,
  Round,
  RoundAnswerBody,
  RoundAnswerResult,
  RoundPayload,
  StartRoundBody,
} from '@/api/types';
import { useMe } from '@/features/auth/hooks';
import { applyRoundAnswer } from '@/features/familyRound/model';
import { invalidateWorlds } from '@/features/worlds/hooks';

/**
 * Family round endpoints (API.md "Family round"): start, current, show, answer, abandon. Only the
 * member who started a round may show, answer or abandon it.
 */

// ---------------------------------------------------------------------------
// Raw calls
// ---------------------------------------------------------------------------

export async function postStartRound(body: StartRoundBody): Promise<RoundPayload> {
  return (await api.post<Envelope<RoundPayload>>('/family-rounds', body)).data;
}

export async function fetchCurrentRound(signal?: AbortSignal): Promise<RoundPayload | null> {
  return (await api.get<Envelope<RoundPayload | null>>('/family-rounds/current', { signal })).data;
}

export async function fetchRound(id: number, signal?: AbortSignal): Promise<RoundPayload> {
  return (await api.get<Envelope<RoundPayload>>(`/family-rounds/${id}`, { signal })).data;
}

export async function postRoundAnswer(
  id: number,
  body: RoundAnswerBody,
): Promise<RoundAnswerResult> {
  return (
    await api.post<Envelope<RoundAnswerResult>>(`/family-rounds/${id}/answers`, body, {
      timeoutMs: 10_000,
    })
  ).data;
}

export async function postAbandonRound(id: number): Promise<Round> {
  return (await api.post<Envelope<Round>>(`/family-rounds/${id}/abandon`)).data;
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

/** Keep "Continue the family round" in step with the round on screen. */
function syncCurrentRound(payload: RoundPayload) {
  queryClient.setQueryData<RoundPayload | null>(queryKeys.currentRound, (prev) => {
    if (payload.round.status !== 'active') {
      return prev && prev.round.id === payload.round.id ? null : prev;
    }
    // Starting a round abandons my previous one: the new one is now the current round.
    return prev === undefined || prev === null || prev.round.id <= payload.round.id
      ? payload
      : prev;
  });
}

/** Put a round (just started, or opened from "Continue") into the cache. */
export function seedRound(payload: RoundPayload) {
  queryClient.setQueryData<RoundPayload>(queryKeys.familyRound(payload.round.id), payload);
  syncCurrentRound(payload);
}

/** Write an answer's result into the cached round (and the "Continue" card). */
export function applyRoundAnswerResult(roundId: number, itemId: number, result: RoundAnswerResult) {
  const prev = queryClient.getQueryData<RoundPayload>(queryKeys.familyRound(roundId));
  if (prev) {
    const next = applyRoundAnswer(prev, itemId, result);
    queryClient.setQueryData<RoundPayload>(queryKeys.familyRound(roundId), next);
    syncCurrentRound(next);
  }
  // Points went to that player's own account: my stats, the leaderboard and goals may change.
  if (result.points_awarded > 0) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.meStats });
    void queryClient.invalidateQueries({ queryKey: ['family', 'leaderboard'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.goals });
  }
  if (result.round.status !== 'active') {
    void queryClient.invalidateQueries({ queryKey: queryKeys.goals });
    void invalidateWorlds();
  }
}

/** Write a round the server returned on its own (abandon) into the cache. */
export function applyRound(round: Round) {
  const prev = queryClient.getQueryData<RoundPayload>(queryKeys.familyRound(round.id));
  const next: RoundPayload = { round, items: prev?.items ?? [] };
  queryClient.setQueryData<RoundPayload>(queryKeys.familyRound(round.id), next);
  syncCurrentRound(next);
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/**
 * `GET /family-rounds/current`: my latest active round, or `null`. A 404 (backend without family
 * rounds yet) counts as "no round".
 */
export function useCurrentRound() {
  const hasFamily = !!useMe().data?.family;
  return useQuery({
    queryKey: queryKeys.currentRound,
    queryFn: async ({ signal }): Promise<RoundPayload | null> => {
      try {
        const payload = await fetchCurrentRound(signal);
        return payload && payload.round.status === 'active' ? payload : null;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: hasFamily,
    staleTime: 60_000,
  });
}

/** `GET /family-rounds/{id}`; seeded by start and "Continue". */
export function useRound(id: number) {
  return useQuery({
    queryKey: queryKeys.familyRound(id),
    queryFn: ({ signal }) => fetchRound(id, signal),
    enabled: Number.isFinite(id) && id > 0,
    staleTime: Infinity,
  });
}

/** `POST /family-rounds` → the new round (seeded into the cache). */
export function useStartRound() {
  return useMutation({
    mutationFn: postStartRound,
    onSuccess: (payload) => seedRound(payload),
  });
}

/** `POST /family-rounds/{id}/abandon`: points already earned stay. */
export function useAbandonRound(id: number) {
  return useMutation({
    mutationFn: () => postAbandonRound(id),
    onSuccess: (round) => applyRound(round),
  });
}
