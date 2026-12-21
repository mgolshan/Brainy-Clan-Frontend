import type { FamilyTier } from '@/api/types';

/**
 * The "member limit reached" card on the Family tab. Other plans suggest a bigger plan; the
 * Classroom is the biggest one, so it says the class is full (numbers from the policy limits,
 * teachers included) and points to removing a student or contacting support instead.
 */
export function memberLimitText(
  tier: FamilyTier | null | undefined,
  limits: { max_members?: number | null; max_adults?: number | null } | undefined,
) {
  const max = limits?.max_members ?? 0;
  if (tier === 'classroom') {
    const maxAdults = limits?.max_adults ?? null;
    return {
      title: 'family.limitTitleClassroom',
      body: maxAdults === null ? 'family.limitBodyClassroomNoAdults' : 'family.limitBodyClassroom',
      params: { max, maxAdults: maxAdults ?? 0 },
      contactSupport: true,
    } as const;
  }
  return {
    title: 'family.limitTitle',
    body: 'family.limitBody',
    params: { max, maxAdults: 0 },
    contactSupport: false,
  } as const;
}
