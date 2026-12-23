import { useTranslation } from 'react-i18next';
import { StyleSheet, Text as RNText, View } from 'react-native';

import type { Lesson, LessonCategory } from '@/api/types';
import { durationText, lessonVisual } from '@/features/lessons/display';
import { progressPips } from '@/features/lessons/model';
import { LessonThumb } from '@/features/lessons/components/LessonThumb';
import { categoryColor } from '@/features/play/categoryVisuals';
import { Badge, Card, Icon, IconBubble, Text, useTheme, withAlpha } from '@/ui';

/**
 * The same neutral note locked game categories show ("… comes with a paid plan"), for admins and
 * kids alike: the app never sells to the player here (purchases stay in the admin's paywall).
 */
export function LockedNote({ name, hint }: { name: string; hint: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Card variant="tinted" tint={theme.colors.warning}>
      <View accessibilityLiveRegion="polite">
        <Text weight="bold">{t('lessons.lockedTitle', { name })}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
    </Card>
  );
}

/** "2 of 5 watched" as pips (up to 8 lessons) or a thin bar. */
function WatchedMeter({ category, color }: { category: LessonCategory; color: string }) {
  const theme = useTheme();
  const { total, done, pips } = progressPips(category);
  const track = withAlpha(theme.colors.text, theme.scheme === 'dark' ? 0.2 : 0.12);
  if (total === 0) return null;
  return pips ? (
    <View style={styles.pips}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[styles.pip, { backgroundColor: i < done ? color : track, borderRadius: 3 }]}
        />
      ))}
    </View>
  ) : (
    <View style={[styles.bar, { backgroundColor: track }]}>
      <View
        style={[styles.barFill, { backgroundColor: color, width: `${(done / total) * 100}%` }]}
      />
    </View>
  );
}

/** A lesson category in the Videos grid: icon, name, "2 of 5 watched", lock. */
export function LessonCategoryTile({
  category,
  index,
  onPress,
}: {
  category: LessonCategory;
  index: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = categoryColor(theme, category, index);
  const visual = lessonVisual(category.icon);
  const kid = theme.vibe === 'kid';
  const watched = t('lessons.watched', {
    count: category.completed_count,
    total: category.lesson_count,
  });
  return (
    <Card
      onPress={onPress}
      tint={color}
      padding="md"
      accessibilityLabel={
        category.is_locked
          ? `${category.name}, ${t('lessons.locked')}`
          : `${category.name}, ${watched}`
      }
      accessibilityHint={category.is_locked ? t('lessons.lockedCategoryHint') : undefined}
      style={[styles.tile, { gap: theme.spacing.sm, minHeight: theme.touchTarget * 2.6 }]}>
      <View style={styles.tileTop}>
        <View style={category.is_locked ? styles.dim : undefined}>
          <IconBubble color={color} size={kid ? 60 : 52}>
            {kid ? (
              <RNText style={styles.emoji}>{visual.emoji}</RNText>
            ) : (
              <Icon name={visual.icon} size={26} color={color} />
            )}
          </IconBubble>
        </View>
        {category.is_locked ? (
          <View
            style={[
              styles.lock,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}>
            <Icon name="lock-closed" size={16} color={theme.colors.text} />
          </View>
        ) : null}
      </View>
      <Text variant="title" numberOfLines={2}>
        {category.name}
      </Text>
      <View style={styles.flexEnd}>
        {category.is_locked ? (
          <Badge label={t('lessons.locked')} tone="warning" icon="star" sticker tilt={-3} />
        ) : (
          <View style={{ gap: 6 }}>
            <Text variant="caption" tone="muted">
              {watched}
            </Text>
            <WatchedMeter category={category} color={color} />
          </View>
        )}
      </View>
    </Card>
  );
}

/** A lesson in its category: thumbnail with duration, title, summary, watched / best / lock. */
export function LessonCard({
  lesson,
  color,
  icon,
  onPress,
}: {
  lesson: Lesson;
  color: string;
  icon?: string | null;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const duration = durationText(t, lesson.duration_seconds);
  return (
    <Card
      onPress={onPress}
      padding="sm"
      accessibilityLabel={
        lesson.is_locked
          ? `${lesson.title}, ${t('lessons.locked')}`
          : [
              t('lessons.openA11y', { title: lesson.title, duration }),
              lesson.completed ? t('lessons.watchedBadge') : null,
            ]
              .filter(Boolean)
              .join('. ')
      }
      accessibilityHint={lesson.is_locked ? t('lessons.lockedHint') : undefined}
      style={[styles.card, { gap: theme.spacing.sm }]}>
      <LessonThumb
        url={lesson.thumbnail_url}
        color={color}
        icon={icon}
        duration={duration}
        locked={lesson.is_locked}
        radius={Math.max(6, theme.radius.lg - theme.spacing.sm)}
      />
      <View style={[styles.cardBody, { paddingHorizontal: theme.spacing.xs }]}>
        <Text variant="title" numberOfLines={2}>
          {lesson.title}
        </Text>
        {lesson.summary ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {lesson.summary}
          </Text>
        ) : null}
        <View style={styles.badges}>
          {lesson.is_locked ? (
            <Badge label={t('lessons.locked')} tone="warning" icon="star" />
          ) : lesson.completed ? (
            <>
              <Badge label={t('lessons.watchedBadge')} tone="success" />
              {lesson.best_score !== null && lesson.question_count > 0 ? (
                <Text variant="caption" tone="muted">
                  {t('lessons.bestScore', {
                    score: lesson.best_score,
                    total: lesson.question_count,
                  })}
                </Text>
              ) : null}
            </>
          ) : lesson.question_count > 0 ? (
            <Text variant="caption" tone="subtle">
              {t('lessons.questions', { count: lesson.question_count })}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  dim: { opacity: 0.45 },
  emoji: { fontSize: 30 },
  lock: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexEnd: { flexGrow: 1, justifyContent: 'flex-end' },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, maxWidth: 22, height: 6 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  card: { flex: 1 },
  cardBody: { gap: 4, paddingBottom: 4 },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 },
});
