import type { FamilyTier } from '@/api/types';

/**
 * Texts that say "family" and have a class version (`<key>Classroom`, in every locale) for a
 * Classroom, where teachers and students would otherwise read "family". Add a key here together
 * with its `…Classroom` strings; the test checks both locales.
 */
export const CLASSROOM_COPY_KEYS = [
  'tabs.family',
  'family.noInvitesBody',
  'family.inviteMember',
  'family.adminOnlyHint',
  'family.goalsHint',
  'family.goalsHintAdmin',
  'member.remove',
  'member.chatLabel',
  'member.chatOnHint',
  'member.adminOnHint',
  'member.adminOffHint',
  'member.adminOwnerHint',
  'goals.title',
  'goals.emptyAdmin',
  'goals.emptyMember',
  'goals.everyoneNote',
  'goals.modeHelp.cooperation',
  'goals.wizard.nameHelp',
  'goals.wizard.targetHelpTeam',
  'goals.wizard.rewardHelp',
  'goals.wizard.everyoneOption',
  'goals.wizard.everyoneHelp',
  'goals.wizard.reviewEveryone',
  'chat.title',
  'chat.disabledTitle',
  'chat.disabledBody',
  'chat.offBodyAdmin',
  'chat.offAction',
  'round.setup.alone',
  'notifications.timezoneHint',
  'deletion.pointHistory',
  'deletion.pointFamilyToo',
  'deletion.ownerTitle',
  'deletion.ownerBody',
  'deletion.familyTitle',
  'deletion.ownerOnly',
  'deletion.familyPointGone',
  'deletion.familyPointErased',
  'deletion.familyPointKept',
  'deletion.alsoMyAccountHint',
  'deletion.typeFamilyName',
  'deletion.familySubmit',
  'deletion.familyAndAccountSubmit',
  'deletion.managedTitle',
  'deletion.managedBody',
  'billing.paywall.wholeFamily',
  'billing.paywall.alreadyFamily',
  'billing.paywall.alreadyFamilyStore',
  'billing.paywall.notAllowed',
  'billing.paywall.welcomeBody',
  'billing.paywall.changeBody',
  'billing.paywall.scheduledBody',
  'billing.referral.applied',
  'support.askAdmin',
  'support.adminsOnlyTitle',
  'support.forbidden',
  'legal.exportNotAllowed',
  'errors.memberLimitReached',
  'deletion.cancelStoreGeneric',
  'sharedDevice.limitBody',
  'sharedDevice.limitBodyNoCount',
] as const;

export type ClassroomCopyKey = (typeof CLASSROOM_COPY_KEYS)[number];

/** The key itself, or its `…Classroom` version on the Classroom tier. */
export function classCopy<K extends ClassroomCopyKey>(
  key: K,
  tier: FamilyTier | null | undefined,
): K | `${K}Classroom` {
  return tier === 'classroom' ? `${key}Classroom` : key;
}
