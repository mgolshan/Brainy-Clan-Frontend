import type { ClassroomSummaryPeriod, LeaderboardPeriod } from '@/api/types';

/** All TanStack Query keys in one place. */
export const queryKeys = {
  health: ['health'] as const,
  me: ['me'] as const,
  /** Public `GET /legal` (current terms/privacy versions + URLs). */
  legal: ['legal'] as const,
  meStats: ['me', 'stats'] as const,
  /** `GET /me/worlds`: the signed-in member's world unlock catalog. */
  myWorlds: ['me', 'worlds'] as const,
  /** `GET /me/onboarding` (FTUE progress; `null` data = older server without it). */
  onboarding: ['me', 'onboarding'] as const,
  deletionCheck: ['me', 'deletion-check'] as const,
  socialAccounts: ['me', 'social-accounts'] as const,
  notificationPreferences: ['me', 'notification-preferences'] as const,
  family: ['family'] as const,
  invites: ['family', 'invites'] as const,
  invitePreview: (birthYear: number, birthMonth: number) =>
    ['invite-preview', birthYear, birthMonth] as const,
  subscription: ['family', 'subscription'] as const,
  /** `GET /pricing` (public price list; the paywall reads only each tier's `min_owner_age`). */
  pricing: ['pricing'] as const,
  /** Storefront + `GET /family/web-checkout/availability` (admin): the in-app web link, if any. */
  webCheckout: (tier: string) => ['family', 'web-checkout', tier] as const,
  /** `GET /family/members/{member}/worlds` (admin): that member's world catalog. */
  memberWorlds: (memberId: number) => ['family', 'members', memberId, 'worlds'] as const,
  memberDevices: (memberId: number) => ['family', 'members', memberId, 'devices'] as const,
  /** `GET /family/shared-devices` (admin): the family's shared devices. */
  sharedDevices: ['family', 'shared-devices'] as const,
  /** `GET /shared-device` (device key): the "Who's playing?" picker of this shared device. */
  sharedDevicePicker: ['shared-device', 'picker'] as const,
  memberNotificationPreferences: (memberId: number) =>
    ['family', 'members', memberId, 'notification-preferences'] as const,
  leaderboard: (period: LeaderboardPeriod) => ['family', 'leaderboard', period] as const,
  /**
   * Classroom tools (B12 step 3, admin). Under `family`, so refreshing the family refreshes them
   * too. The setup state itself is the family's `classroom` object (`family` / `me`).
   */
  classroom: ['family', 'classroom'] as const,
  /** `GET /family/classroom/summary?period=` */
  classroomSummary: (period: ClassroomSummaryPeriod) =>
    ['family', 'classroom', 'summary', period] as const,
  /** Family chat (own root: refreshing `family` must not refetch every chat page). */
  chat: ['chat'] as const,
  /** `GET /family/chat/messages?before=` pages (infinite query, newest first). */
  chatMessages: ['chat', 'messages'] as const,
  /** `GET /family/chat/messages?after=` polling while the chat screen is open. */
  chatPoll: ['chat', 'poll'] as const,
  /**
   * Cursor for `GET /family/chat/reactions?since=` (an opaque string set by the history's first
   * page and the poll; no query function of its own).
   */
  chatReactionsCursor: ['chat', 'reactions-cursor'] as const,
  /** `GET /family/chat/unread` (tab badge). */
  chatUnread: ['chat', 'unread'] as const,
  /** `GET /support/messages` (admin): the caller's own support messages, newest first. */
  supportMessages: ['support', 'messages'] as const,
  categories: ['categories'] as const,
  goals: ['goals'] as const,
  goal: (id: number) => ['goals', id] as const,
  goalHistory: (id: number) => ['goals', id, 'history'] as const,
  playSession: (id: number) => ['play', 'session', id] as const,
  /** `GET /play/sessions/current` ("Continue your game"). */
  currentSession: ['play', 'current'] as const,
  /** `GET /family-rounds/current` ("Continue the family round"). */
  currentRound: ['family-rounds', 'current'] as const,
  /** `GET /family-rounds/{round}` (only the member who started it). */
  familyRound: (id: number) => ['family-rounds', id] as const,
  /** Lessons ("Watch & Learn"): everything under one root, refreshed together after a run. */
  lessonsRoot: ['lessons'] as const,
  /** `GET /lesson-categories` */
  lessonCategories: ['lessons', 'categories'] as const,
  /** `GET /lesson-categories/{category}/lessons` */
  categoryLessons: (categoryId: number) => ['lessons', 'category', categoryId] as const,
  /** `GET /lessons/featured` ("Today's video" on Home). */
  featuredLesson: ['lessons', 'featured'] as const,
  /** `GET /lessons/{lesson}` (with scenes). */
  lesson: (id: number) => ['lessons', 'detail', id] as const,
  /** `GET /family/members/{member}/lessons` ("Videos watched"). */
  memberLessons: (memberId: number) => ['family', 'members', memberId, 'lessons'] as const,
  /** Store data (RevenueCat), not our API: offering packages with store prices. */
  paywallPackages: (appUserId: string, tier: string) =>
    ['revenuecat', 'packages', appUserId, tier] as const,
};

/** Roots of queries that don't depend on who is signed in (kept across sign-in/sign-out). */
const PUBLIC_QUERY_ROOTS: readonly string[] = [queryKeys.health[0], queryKeys.legal[0]];

/** True for public, account-independent data (`GET /health`, `GET /legal`). */
export function isPublicQueryKey(queryKey: readonly unknown[]): boolean {
  return typeof queryKey[0] === 'string' && PUBLIC_QUERY_ROOTS.includes(queryKey[0]);
}
