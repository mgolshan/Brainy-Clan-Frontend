import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { LessonCategory } from '@/api/types';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { useMe } from '@/features/auth/hooks';
import { useLessonCategories } from '@/features/lessons/api';
import { LearnSwitch } from '@/features/lessons/components/LearnSwitch';
import { LessonCategoryTile, LockedNote } from '@/features/lessons/components/LessonTiles';
import { CategoriesScreen } from '@/features/play/screens/CategoriesScreen';
import { learnViewFor, usePreferences } from '@/store/preferences';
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

const MIN_TILE = 150;
const GRID_GAP = 12;

/** The lesson categories grid; a locked one shows the paid-plan note instead of opening. */
export function LessonCategoryGrid({
  categories,
  onOpen,
}: {
  categories: LessonCategory[];
  onOpen: (category: LessonCategory, index: number) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const [measured, onLayout] = useMeasuredWidth();
  const [locked, setLocked] = useState<string | null>(null);
  const available = measured || contentWidth(window.width, 'wide', theme.spacing.lg, theme.layout);
  const columns = gridColumns(available, MIN_TILE, GRID_GAP);
  const basis = Math.floor((available - GRID_GAP * (columns - 1)) / columns);
  return (
    <>
      {locked ? <LockedNote name={locked} hint={t('lessons.lockedCategoryHint')} /> : null}
      <View style={styles.grid} onLayout={onLayout}>
        {categories.map((category, i) => (
          <Appear key={category.id} index={i} style={[styles.cell, { flexBasis: basis }]}>
            <LessonCategoryTile
              category={category}
              index={i}
              onPress={() => {
                if (category.is_locked) {
                  setLocked(category.name);
                  return;
                }
                setLocked(null);
                onOpen(category, i);
              }}
            />
          </Appear>
        ))}
      </View>
    </>
  );
}

/** Videos side of the Explore tab (`GET /lesson-categories`). */
export function VideosScreen({
  header,
  onOpen,
}: {
  header?: ReactNode;
  /** Dev preview: open a category without navigating. */
  onOpen?: (category: LessonCategory, index: number) => void;
}) {
  const { t } = useTranslation();
  const categories = useLessonCategories();
  return (
    <Screen
      width="wide"
      title={t('lessons.title')}
      subtitle={t('lessons.subtitle')}
      onRefresh={() => void categories.refetch()}
      refreshing={categories.isRefetching}>
      {header}
      {categories.isPending ? (
        <Loading fill={false} />
      ) : categories.isError ? (
        <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
      ) : categories.data.length === 0 ? (
        <EmptyState
          title={t('lessons.noCategories')}
          body={t('lessons.noCategoriesBody')}
          emoji="🎬"
          icon="film-outline"
        />
      ) : (
        <LessonCategoryGrid
          categories={categories.data}
          onOpen={(category, index) =>
            onOpen
              ? onOpen(category, index)
              : router.push({
                  pathname: '/lessons/[id]',
                  params: { id: String(category.id), color: String(index) },
                })
          }
        />
      )}
    </Screen>
  );
}

/**
 * The Explore tab (route `play`): "Games | Videos" switch on top, remembered per member on this
 * device. Games is today's category screen unchanged.
 */
export function LearnScreen() {
  const memberId = useMe().data?.member?.id;
  const view = usePreferences((s) => learnViewFor(s.learnViews, memberId));
  const setLearnView = usePreferences((s) => s.setLearnView);
  const header = (
    <LearnSwitch
      value={view}
      onChange={(next) => {
        if (memberId !== undefined) setLearnView(memberId, next);
      }}
    />
  );
  return view === 'videos' ? (
    <VideosScreen header={header} />
  ) : (
    <CategoriesScreen header={header} />
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  cell: { flexGrow: 1 },
});
