import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { MemberLessonEntry } from '@/api/types';
import { useMemberLessons } from '@/features/lessons/api';
import { LessonThumb } from '@/features/lessons/components/LessonThumb';
import { categoryColor } from '@/features/play/categoryVisuals';
import { formatRelative } from '@/lib/format';
import {
  Card,
  Divider,
  EmptyState,
  ErrorState,
  Loading,
  SectionHeader,
  Text,
  useTheme,
} from '@/ui';

function HistoryRow({ entry }: { entry: MemberLessonEntry }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const color = categoryColor(theme, { slug: String(entry.lesson.category_id) });
  const best = t('lessonHistory.best', {
    score: entry.best_score,
    total: entry.question_count,
  });
  const when = entry.completed_at ? formatRelative(entry.completed_at, i18n.language) : null;
  return (
    <View
      style={[styles.row, { gap: theme.spacing.sm, minHeight: theme.touchTarget }]}
      accessible
      accessibilityLabel={[entry.lesson.title, best, when].filter(Boolean).join('. ')}>
      <View style={styles.thumb}>
        <LessonThumb url={entry.lesson.thumbnail_url} color={color} playMark={false} radius={8} />
      </View>
      <View style={styles.flex}>
        <Text weight="bold" numberOfLines={2}>
          {entry.lesson.title}
        </Text>
        <Text variant="caption" tone="muted">
          {when ? `${best} · ${when}` : best}
        </Text>
      </View>
    </View>
  );
}

/**
 * "Videos watched" (`GET /family/members/{member}/lessons`): on a member's page for admins, and
 * in the member's own Profile. Hidden on a server without lessons (404).
 */
export function LessonHistory({ memberId }: { memberId: number | undefined }) {
  const { t } = useTranslation();
  const history = useMemberLessons(memberId);
  if (memberId === undefined || history.data === null) return null;
  return (
    <>
      <SectionHeader title={t('lessonHistory.title')} />
      {history.isPending ? (
        <Loading fill={false} />
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.length === 0 ? (
        <Card>
          <EmptyState title={t('lessonHistory.empty')} emoji="🎬" icon="film-outline" />
        </Card>
      ) : (
        <Card padding="sm">
          {history.data.map((entry, i) => (
            <View key={`${entry.lesson.id}-${entry.completed_at}`}>
              {i > 0 ? <Divider /> : null}
              <HistoryRow entry={entry} />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  thumb: { width: 88 },
  flex: { flex: 1, gap: 2 },
});
