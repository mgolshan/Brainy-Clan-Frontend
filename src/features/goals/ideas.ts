/**
 * Ready-made goal names and rewards shown as chips in the goal wizard. A Classroom gets
 * school ideas; everyone else gets family ones. The chips show one page at a time and
 * "More ideas" moves to the next page, so a small phone never gets a wall of chips.
 */
import type en from '@/i18n/locales/en.json';

/** A translation key under `goals.ideas` (type-checked against en.json). */
export type IdeaKey = `goals.ideas.${keyof typeof en.goals.ideas}`;

const range = (prefix: string, count: number): IdeaKey[] =>
  Array.from({ length: count }, (_, i) => `goals.ideas.${prefix}${i + 1}` as IdeaKey);

export const IDEAS_PER_PAGE = 6;

export const NAME_IDEAS = range('name', 14);
export const REWARD_IDEAS = range('reward', 14);
export const CLASS_NAME_IDEAS = range('className', 10);
export const CLASS_REWARD_IDEAS = range('classReward', 10);

/** The idea keys for a step and plan. */
export function ideaKeys(kind: 'name' | 'reward', isClassroom: boolean): IdeaKey[] {
  if (kind === 'name') return isClassroom ? CLASS_NAME_IDEAS : NAME_IDEAS;
  return isClassroom ? CLASS_REWARD_IDEAS : REWARD_IDEAS;
}

/**
 * One page of ideas, wrapping around the end of the list so every page is full
 * (page 0 starts with the first ideas, the ones the app always showed).
 */
export function ideaPage<K>(keys: readonly K[], page: number, size = IDEAS_PER_PAGE): K[] {
  if (keys.length <= size) return [...keys];
  const start = (((page * size) % keys.length) + keys.length) % keys.length;
  return Array.from({ length: size }, (_, i) => keys[(start + i) % keys.length]);
}
