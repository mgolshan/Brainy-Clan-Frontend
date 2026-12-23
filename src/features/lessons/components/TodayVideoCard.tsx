import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Lesson } from '@/api/types';
import { useFeaturedLesson, useLessonCategories } from '@/features/lessons/api';
import { durationText } from '@/features/lessons/display';
import { LessonThumb } from '@/features/lessons/components/LessonThumb';
import { categoryColor } from '@/features/play/categoryVisuals';
import { Card, Icon, Text, useTheme } from '@/ui';

/** The card itself (also used by the dev preview with a sample lesson). */
export function TodayVideoCardView({ lesson, onPress }: { lesson: Lesson; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useLessonCategories();
  const index = categories.data?.findIndex((c) => c.id === lesson.category_id) ?? -1;
  const category = index >= 0 ? categories.data?.[index] : undefined;
  const color = categoryColor(
    theme,
    { slug: category?.slug ?? String(lesson.category_id) },
    index >= 0 ? index : undefined,
  );
  const duration = durationText(t, lesson.duration_seconds);
  return (
    <Card
      onPress={onPress}
      tint={color}
      padding="sm"
      accessibilityLabel={t('lessons.today.a11y', { title: lesson.title, duration })}
      style={[styles.card, { gap: theme.spacing.md }]}>
      <View style={styles.thumb}>
        <LessonThumb
          url={lesson.thumbnail_url}
          color={color}
          icon={category?.icon}
          duration={duration}
          radius={Math.max(6, theme.radius.lg - theme.spacing.sm)}
        />
      </View>
      <View style={[styles.body, { gap: 2 }]}>
        <Text variant="caption" weight="bold" color={color}>
          {t('lessons.today.title')}
        </Text>
        <Text variant="title" numberOfLines={2}>
          {lesson.title}
        </Text>
        {lesson.summary ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {lesson.summary}
          </Text>
        ) : null}
        <View style={[styles.watch, { gap: 4, marginTop: 4 }]}>
          <Icon name="play-circle" size={18} color={theme.colors.primary} />
          <Text variant="label" tone="primary" weight="bold">
            {t('lessons.today.watch')}
          </Text>
        </View>
      </View>
    </Card>
  );
}

/** Home: "Today's video" (`GET /lessons/featured`); nothing when there is none. */
export function TodayVideoCard() {
  const featured = useFeaturedLesson();
  const lesson = featured.data;
  if (!lesson || lesson.is_locked) return null;
  return (
    <TodayVideoCardView
      lesson={lesson}
      onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: String(lesson.id) } })}
    />
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: '42%', maxWidth: 220 },
  body: { flex: 1 },
  watch: { flexDirection: 'row', alignItems: 'center' },
});
