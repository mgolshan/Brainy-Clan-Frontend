import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type { ThemeKey } from '@/api/types';
import {
  SAMPLE_CATEGORIES,
  SAMPLE_FEATURED,
  SAMPLE_HISTORY,
  SAMPLE_LOCKED_LESSON,
  createSampleSource,
  sampleLessons,
} from '@/features/dev/lessonSamples';
import { LessonSourceProvider, type LessonSource } from '@/features/lessons/api';
import { LearnSwitch } from '@/features/lessons/components/LearnSwitch';
import { LessonHistory } from '@/features/lessons/components/LessonHistory';
import { TodayVideoCardView } from '@/features/lessons/components/TodayVideoCard';
import { LessonCategoryScreen } from '@/features/lessons/screens/LessonCategoryScreen';
import { LessonNavProvider, LessonScreen } from '@/features/lessons/screens/LessonScreen';
import { VideosScreen } from '@/features/lessons/screens/VideosScreen';
import type { LearnView } from '@/store/preferences';
import { Screen, Text, ThemeProvider, WORLD_ORDER } from '@/ui';

/**
 * Dev-only preview of "Watch & Learn" with local fixtures (no backend, no network): `/dev/lessons`.
 * Query: view (videos | category | player | quiz | locked | home | history), lesson (9001, 9002, 9003),
 * world, scheme, scale, motion (off = reduced motion), lang, fail (1 = scene 2's picture fails).
 * Taps move between the screens inside the preview (videos → category → player → result).
 */

const HISTORY_MEMBER = 990_001;

function seed() {
  queryClient.setQueryData(queryKeys.lessonCategories, SAMPLE_CATEGORIES);
  for (const c of SAMPLE_CATEGORIES) {
    queryClient.setQueryData(queryKeys.categoryLessons(c.id), sampleLessons(c.id));
  }
  queryClient.setQueryData(queryKeys.featuredLesson, SAMPLE_FEATURED);
  queryClient.setQueryData(queryKeys.memberLessons(HISTORY_MEMBER), SAMPLE_HISTORY);
}

type Place =
  | { kind: 'videos' }
  | { kind: 'category'; id: number; color?: number }
  | { kind: 'player'; id: number; n: number; questions?: boolean }
  | { kind: 'home' }
  | { kind: 'history' };

function initialPlace(view: string | undefined, lesson: number): Place {
  switch (view) {
    case 'category':
      return { kind: 'category', id: 901, color: 0 };
    case 'player':
      return { kind: 'player', id: lesson, n: 0 };
    case 'quiz':
      return { kind: 'player', id: lesson, n: 0, questions: true };
    case 'locked':
      return { kind: 'player', id: SAMPLE_LOCKED_LESSON.id, n: 0 };
    case 'home':
      return { kind: 'home' };
    case 'history':
      return { kind: 'history' };
    default:
      return { kind: 'videos' };
  }
}

function PreviewFlow({ view, lesson, fail }: { view?: string; lesson: number; fail: boolean }) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<Place>(() => initialPlace(view, lesson));
  const [side, setSide] = useState<LearnView>('videos');
  const base = useMemo(() => createSampleSource(fail), [fail]);
  // The locked sample answers like the server: 403 `lesson_locked` with the lesson in the body.
  const source = useMemo<LessonSource>(
    () => ({
      ...base,
      detail: async (id, signal) => {
        if (id === SAMPLE_LOCKED_LESSON.id) {
          throw new ApiError(403, 'Locked', 'lesson_locked', {
            message: 'Locked',
            code: 'lesson_locked',
            lesson: SAMPLE_LOCKED_LESSON,
          });
        }
        return base.detail(id, signal);
      },
    }),
    [base],
  );
  const nav = useMemo(
    () => ({
      close: () => setPlace({ kind: 'videos' }),
      more: (l: { category_id: number }) => setPlace({ kind: 'category', id: l.category_id }),
    }),
    [],
  );

  let content;
  switch (place.kind) {
    case 'category':
      content = (
        <LessonCategoryScreen
          id={place.id}
          colorIndex={place.color}
          onOpen={(l) => setPlace({ kind: 'player', id: l.id, n: Date.now() })}
          onBack={() => setPlace({ kind: 'videos' })}
        />
      );
      break;
    case 'player':
      // Remount per open, like the real route.
      content = (
        <LessonScreen
          key={`${place.id}-${place.n}`}
          id={place.id}
          startWith={place.questions ? 'questions' : 'watch'}
        />
      );
      break;
    case 'home':
      content = (
        <Screen title={t('tabs.home')}>
          <TodayVideoCardView
            lesson={SAMPLE_FEATURED}
            onPress={() => setPlace({ kind: 'player', id: SAMPLE_FEATURED.id, n: Date.now() })}
          />
        </Screen>
      );
      break;
    case 'history':
      content = (
        <Screen title={t('dev.lessonsTitle')}>
          <LessonHistory memberId={HISTORY_MEMBER} />
        </Screen>
      );
      break;
    default:
      content = (
        <VideosScreen
          header={
            <View style={{ gap: 8 }}>
              <LearnSwitch value={side} onChange={setSide} />
              <Text variant="caption" tone="subtle">
                {t('dev.lessonsSubtitle')}
              </Text>
            </View>
          }
          onOpen={(c, index) => setPlace({ kind: 'category', id: c.id, color: index })}
        />
      );
  }
  return (
    <LessonSourceProvider value={source}>
      <LessonNavProvider value={nav}>{content}</LessonNavProvider>
    </LessonSourceProvider>
  );
}

export function LessonsPreview({
  view,
  lesson,
  world,
  scheme,
  scale,
  motion,
  lang,
  fail,
}: {
  view?: string;
  lesson?: string;
  world?: string;
  scheme?: string;
  scale?: string;
  motion?: string;
  lang?: string;
  fail?: string;
}) {
  const { i18n: inst } = useTranslation();
  useState(() => {
    seed();
    return true;
  });
  useEffect(() => {
    if (lang === 'fr' || lang === 'en') void inst.changeLanguage(lang);
  }, [lang, inst]);
  const themeKey = (WORLD_ORDER as readonly string[]).includes(world ?? '')
    ? (world as ThemeKey)
    : 'modern';
  const lessonId = [9001, 9002, 9003].includes(Number(lesson)) ? Number(lesson) : 9001;
  return (
    <ThemeProvider
      themeKey={themeKey}
      schemePreference={scheme === 'dark' ? 'dark' : scheme === 'light' ? 'light' : 'system'}
      textScale={Number(scale) || 1}
      reducedMotion={motion === 'off'}>
      <PreviewFlow
        key={`${view}-${lang}-${themeKey}-${fail}`}
        view={view}
        lesson={lessonId}
        fail={fail === '1'}
      />
    </ThemeProvider>
  );
}
