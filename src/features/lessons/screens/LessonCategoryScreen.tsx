import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Lesson } from '@/api/types';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { useCategoryLessons, useLessonCategories } from '@/features/lessons/api';
import { LessonCard, LockedNote } from '@/features/lessons/components/LessonTiles';
import { lessonTapAction } from '@/features/lessons/model';
import { categoryColor } from '@/features/play/categoryVisuals';
import {
  Appear,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  contentWidth,
  gridColumns,
  useTheme,
} from '@/ui';

const MIN_CARD = 260;
const GAP = 12;

/** The lessons of one category: cards with thumbnail, duration, watched / best score, lock. */
export function LessonCategoryScreen({
  id,
  colorIndex,
  onOpen,
  onBack,
}: {
  id: number;
  colorIndex?: number;
  /** Dev preview: open a lesson without navigating. */
  onOpen?: (lesson: Lesson) => void;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const window = useWindowDimensions();
  const [measured, onLayout] = useMeasuredWidth();
  const categories = useLessonCategories();
  const lessons = useCategoryLessons(id);
  const [locked, setLocked] = useState<string | null>(null);
  const category = categories.data?.find((c) => c.id === id);
  const index = colorIndex ?? categories.data?.findIndex((c) => c.id === id);
  const color = categoryColor(
    theme,
    { slug: category?.slug ?? String(id) },
    index !== undefined && index >= 0 ? index : undefined,
  );

  const available = measured || contentWidth(window.width, 'wide', theme.spacing.lg, theme.layout);
  const columns = gridColumns(available, MIN_CARD, GAP);
  const basis = Math.floor((available - GAP * (columns - 1)) / columns);

  const open = (lesson: Lesson) => {
    if (lessonTapAction(lesson) === 'locked') {
      setLocked(lesson.title);
      return;
    }
    setLocked(null);
    if (onOpen) onOpen(lesson);
    else router.push({ pathname: '/lesson/[id]', params: { id: String(lesson.id) } });
  };

  return (
    <Screen
      title={category?.name}
      subtitle={t('lessons.pickVideo')}
      back
      onBack={onBack}
      width="wide"
      onRefresh={() => void lessons.refetch()}
      refreshing={lessons.isRefetching}>
      {lessons.isPending ? (
        <Loading fill={false} />
      ) : lessons.isError ? (
        <ErrorState error={lessons.error} onRetry={() => void lessons.refetch()} />
      ) : lessons.data.length === 0 ? (
        <EmptyState title={t('lessons.emptyCategory')} emoji="🎬" icon="film-outline" />
      ) : (
        <>
          {locked ? <LockedNote name={locked} hint={t('lessons.lockedHint')} /> : null}
          <View style={styles.grid} onLayout={onLayout}>
            {lessons.data.map((lesson, i) => (
              <Appear
                key={lesson.id}
                index={i}
                style={[
                  styles.cell,
                  // A lone card on the last row keeps the column width (no giant thumbnail).
                  { flexBasis: basis, maxWidth: columns > 1 ? basis : undefined },
                ]}>
                <LessonCard
                  lesson={lesson}
                  color={color}
                  icon={category?.icon}
                  onPress={() => open(lesson)}
                />
              </Appear>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  cell: { flexGrow: 1 },
});
