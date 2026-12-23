import type { TFunction } from 'i18next';

import type { LessonIcon } from '@/api/types';
import { durationKey, splitDuration } from '@/features/lessons/model';
import type { IconName } from '@/ui';

interface LessonVisual {
  icon: IconName;
  emoji: string;
}

/** Contract icon keys → line icon (sleek/modern/classic) and emoji (kid worlds). */
const VISUALS: Record<LessonIcon, LessonVisual> = {
  heart: { icon: 'heart-outline', emoji: '❤️' },
  paw: { icon: 'paw-outline', emoji: '🐾' },
  flask: { icon: 'flask-outline', emoji: '🧪' },
  rocket: { icon: 'rocket-outline', emoji: '🚀' },
  shield: { icon: 'shield-checkmark-outline', emoji: '🛡️' },
  coins: { icon: 'cash-outline', emoji: '🪙' },
  gear: { icon: 'cog-outline', emoji: '⚙️' },
  leaf: { icon: 'leaf-outline', emoji: '🌿' },
  globe: { icon: 'earth-outline', emoji: '🌍' },
  book: { icon: 'book-outline', emoji: '📚' },
};

/** Unknown keys (a newer backend): a neutral video glyph. */
const FALLBACK: LessonVisual = { icon: 'film-outline', emoji: '🎬' };

export function lessonVisual(icon: string | null | undefined): LessonVisual {
  return icon && Object.prototype.hasOwnProperty.call(VISUALS, icon)
    ? VISUALS[icon as LessonIcon]
    : FALLBACK;
}

/** "1 min 35 s", "2 min", "45 s". */
export function durationText(t: TFunction, totalSeconds: number): string {
  const { minutes, seconds } = splitDuration(totalSeconds);
  return t(`lessons.duration.${durationKey(totalSeconds)}`, { minutes, seconds });
}
