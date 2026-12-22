/**
 * What the boot welcome card shows: one warm line (i18n `welcomeCard.lines.*`) and one small game
 * scene, each picked at random and independently. Pure, so the picks are tested without React.
 */

/** Line keys, in a fixed order (the stored "last line" is an index into this list). */
export const WELCOME_LINE_KEYS = [
  'welcomeCard.lines.brainTime',
  'welcomeCard.lines.growsBrains',
  'welcomeCard.lines.playTogether',
  'welcomeCard.lines.stronger',
  'welcomeCard.lines.curious',
  'welcomeCard.lines.smallWins',
  'welcomeCard.lines.adventure',
  'welcomeCard.lines.clan',
  'welcomeCard.lines.everyTry',
  'welcomeCard.lines.today',
  'welcomeCard.lines.spark',
  'welcomeCard.lines.cheer',
] as const;
export type WelcomeLineKey = (typeof WELCOME_LINE_KEYS)[number];

export const WELCOME_SCENES = ['sudoku', 'maze', 'quiz', 'podium'] as const;
export type WelcomeScene = (typeof WELCOME_SCENES)[number];

/**
 * A random index in `[0, count)`, never `last` (when `last` is a valid index and there is more
 * than one choice). Uniform over the other `count - 1` indexes.
 */
export function pickIndexAvoiding(
  count: number,
  last: number | null | undefined,
  random: () => number = Math.random,
): number {
  if (count <= 1) return 0;
  const avoid = typeof last === 'number' && Number.isInteger(last) && last >= 0 && last < count;
  const span = avoid ? count - 1 : count;
  const r = Math.min(span - 1, Math.floor(random() * span));
  return avoid && r >= (last as number) ? r + 1 : r;
}

/** The line to show this boot, never the one shown last time. */
export function pickLineIndex(
  last: number | null | undefined,
  random: () => number = Math.random,
): number {
  return pickIndexAvoiding(WELCOME_LINE_KEYS.length, last, random);
}

/** Any of the scenes (repeats allowed: four pictures, so a repeat is part of the fun). */
export function pickScene(random: () => number = Math.random): WelcomeScene {
  return WELCOME_SCENES[pickIndexAvoiding(WELCOME_SCENES.length, null, random)];
}
