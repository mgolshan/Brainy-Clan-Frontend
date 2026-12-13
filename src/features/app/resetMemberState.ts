import type { QueryClient } from '@tanstack/react-query';

import { clearPrivateQueries } from '@/api/clearPrivateQueries';
import { useChallengeDrafts } from '@/challenges/drafts';
import { useReferralStore } from '@/features/billing/referral';
import { useChatDraft } from '@/features/chat/draft';
import { useChatOutbox } from '@/features/chat/outbox';
import { forgetSentPushToken } from '@/features/notifications/push';
import { useFtueRun } from '@/features/onboarding/hooks';
import { useSignupIntent } from '@/features/onboarding/signupIntent';
import { useAnswerQueue } from '@/features/play/answerQueue';
import { clearSupportDraft } from '@/features/support/draft';

/**
 * Forget everything that belongs to the signed-in member, so nothing of theirs is seen by the
 * next one (sign-out, and every player switch on a shared device): cached server data (`me`,
 * so also their world/theme and onboarding state), pending mutations, queued answers, game and
 * chat drafts, the chat outbox, the support draft, the sign-up intent, a typed referral code,
 * the FTUE tips shown in this run and the push registration (sent again for the next token).
 *
 * Device preferences that are not personal (light/dark mode, "How to play" sheets seen, sound
 * cache) stay. Public queries (`/health`, `/legal`) stay too (see `clearPrivateQueries`).
 */
export function resetMemberState(client: QueryClient): void {
  clearPrivateQueries(client);
  useAnswerQueue.getState().clear();
  useChallengeDrafts.getState().clear();
  useChatOutbox.getState().clear();
  useChatDraft.getState().clear();
  clearSupportDraft();
  useSignupIntent.getState().clear();
  useReferralStore.getState().clear();
  useFtueRun.setState({ shown: [], restoreMissing: false });
  forgetSentPushToken();
}
