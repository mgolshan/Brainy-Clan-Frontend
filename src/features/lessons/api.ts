import { useQuery } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

import { ApiError, api } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type {
  AnswerBody,
  Envelope,
  Lesson,
  LessonAnswerResult,
  LessonCategory,
  LessonDetail,
  LessonSessionPayload,
  MemberLessonEntry,
} from '@/api/types';
import {
  parseLesson,
  parseLessonCategory,
  parseLessonDetail,
  parseList,
  parseMemberLessonEntry,
} from '@/features/lessons/model';
import { invalidateWorlds } from '@/features/worlds/hooks';

/**
 * Lessons endpoints (API.md "Lessons", contract 2026-12-22). Lists and the featured lesson are
 * plain queries; the player talks to a `LessonSource` (the API, or local fixtures in the dev
 * preview `/dev/lessons`) so the whole watch → questions → result flow runs without a backend.
 */

// ---------------------------------------------------------------------------
// Raw calls
// ---------------------------------------------------------------------------

export async function fetchLessonCategories(signal?: AbortSignal): Promise<LessonCategory[]> {
  const body = await api.get<Envelope<unknown>>('/lesson-categories', { signal });
  return parseList(body.data, parseLessonCategory).sort((a, b) => a.sort - b.sort || a.id - b.id);
}

export async function fetchCategoryLessons(
  categoryId: number,
  signal?: AbortSignal,
): Promise<Lesson[]> {
  const body = await api.get<Envelope<unknown>>(`/lesson-categories/${categoryId}/lessons`, {
    signal,
  });
  return parseList(body.data, parseLesson);
}

export async function fetchFeaturedLesson(signal?: AbortSignal): Promise<Lesson | null> {
  const body = await api.get<Envelope<unknown>>('/lessons/featured', { signal });
  return body.data ? parseLesson(body.data) : null;
}

export async function fetchLesson(id: number, signal?: AbortSignal): Promise<LessonDetail> {
  const body = await api.get<Envelope<unknown>>(`/lessons/${id}`, { signal });
  const detail = parseLessonDetail(body.data);
  if (!detail) throw new ApiError(500, 'Malformed lesson', 'unknown', body);
  return detail;
}

export async function postStartLesson(id: number): Promise<LessonSessionPayload> {
  const body = await api.post<Envelope<LessonSessionPayload>>(`/lessons/${id}/start`);
  return {
    session: body.data.session,
    items: [...(body.data.items ?? [])].sort((a, b) => a.position - b.position),
  };
}

export async function postLessonAnswer(
  sessionId: number,
  answer: AnswerBody,
): Promise<LessonAnswerResult> {
  return (
    await api.post<Envelope<LessonAnswerResult>>(`/play/sessions/${sessionId}/answers`, answer, {
      timeoutMs: 10_000,
    })
  ).data;
}

export async function fetchMemberLessons(
  memberId: number,
  signal?: AbortSignal,
): Promise<MemberLessonEntry[]> {
  const body = await api.get<Envelope<unknown>>(`/family/members/${memberId}/lessons`, { signal });
  return parseList(body.data, parseMemberLessonEntry);
}

// ---------------------------------------------------------------------------
// Source for the player (API, or fixtures in the dev preview)
// ---------------------------------------------------------------------------

export interface LessonSource {
  detail: (id: number, signal?: AbortSignal) => Promise<LessonDetail>;
  start: (id: number) => Promise<LessonSessionPayload>;
  answer: (sessionId: number, body: AnswerBody) => Promise<LessonAnswerResult>;
  /** Real server data: refresh points, goals and lesson lists after answers. */
  live: boolean;
}

export const apiLessonSource: LessonSource = {
  detail: fetchLesson,
  start: postStartLesson,
  answer: postLessonAnswer,
  live: true,
};

const LessonSourceContext = createContext<LessonSource>(apiLessonSource);
export const LessonSourceProvider = LessonSourceContext.Provider;
export const useLessonSource = () => useContext(LessonSourceContext);

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

/** A run finished: "Watched ✓", best scores, progress and "Today's video" change. */
export function invalidateLessons(memberId?: number) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.lessonsRoot });
  if (memberId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.memberLessons(memberId) });
  }
}

/** Points were awarded: the same refreshes as a game answer (stats, leaderboard, goals, worlds). */
export function invalidateAfterPoints() {
  void queryClient.invalidateQueries({ queryKey: queryKeys.meStats });
  void queryClient.invalidateQueries({ queryKey: ['family', 'leaderboard'] });
  void queryClient.invalidateQueries({ queryKey: queryKeys.goals });
  void invalidateWorlds();
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** 404 = a backend without lessons yet: treated as "nothing here". */
const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

export function useLessonCategories() {
  return useQuery({
    queryKey: queryKeys.lessonCategories,
    queryFn: async ({ signal }) => {
      try {
        return await fetchLessonCategories(signal);
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export function useCategoryLessons(categoryId: number) {
  return useQuery({
    queryKey: queryKeys.categoryLessons(categoryId),
    queryFn: ({ signal }) => fetchCategoryLessons(categoryId, signal),
    enabled: Number.isFinite(categoryId) && categoryId > 0,
    staleTime: 5 * 60_000,
  });
}

/** "Today's video": `null` when there is none (or the server has no lessons yet). */
export function useFeaturedLesson(enabled = true) {
  return useQuery({
    queryKey: queryKeys.featuredLesson,
    queryFn: async ({ signal }) => {
      try {
        return await fetchFeaturedLesson(signal);
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    enabled,
    staleTime: 10 * 60_000,
  });
}

/** `GET /lessons/{id}` through the current source; 403 `lesson_locked` is not retried. */
export function useLessonDetail(id: number) {
  const source = useLessonSource();
  return useQuery({
    queryKey: queryKeys.lesson(id),
    queryFn: ({ signal }) => source.detail(id, signal),
    enabled: Number.isFinite(id) && id > 0,
    staleTime: 10 * 60_000,
  });
}

/** "Videos watched" of a member (admins, and the member themself). `null` = not served. */
export function useMemberLessons(memberId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.memberLessons(memberId ?? 0),
    queryFn: async ({ signal }): Promise<MemberLessonEntry[] | null> => {
      try {
        return await fetchMemberLessons(memberId as number, signal);
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    enabled: memberId !== undefined,
  });
}
