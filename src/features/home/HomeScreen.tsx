import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { isApiError } from '@/api/client';
import type { LeaderboardEntry } from '@/api/types';
import { useIsAdmin, useMe } from '@/features/auth/hooks';
import { useLeaderboard } from '@/features/family/hooks';
import { useCurrentRound } from '@/features/familyRound/api';
import { FamilyRoundCard } from '@/features/familyRound/components/FamilyRoundCard';
import { GoalCard } from '@/features/goals/components/GoalCard';
import { pickMainGoal, useGoals } from '@/features/goals/hooks';
import { homeTextKeys } from '@/features/home/homeText';
import { useFeaturedLesson } from '@/features/lessons/api';
import { TodayVideoCard } from '@/features/lessons/components/TodayVideoCard';
import { useCurrentSession } from '@/features/play/api';
import { ClassroomSetupCard } from '@/features/onboarding/components/ClassroomSetupCard';
import { GettingStartedCard } from '@/features/onboarding/components/GettingStartedCard';
import { teacherIntentPending, useSignupIntent } from '@/features/onboarding/signupIntent';
import { ResumeGameCard } from '@/features/play/components/ResumeGameCard';
import { useMeStats } from '@/features/profile/hooks';
import { SwitchPlayerButton } from '@/features/sharedDevice/components/SwitchPlayerButton';
import { useOnSharedDevice } from '@/features/sharedDevice/hooks';
import { formatNumber } from '@/lib/format';
import {
  Appear,
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  SectionHeader,
  Text,
  useTheme,
} from '@/ui';

const MEDALS = ['🥇', '🥈', '🥉'];

function greetingKey(): 'home.morning' | 'home.afternoon' | 'home.evening' {
  const hour = new Date().getHours();
  return hour < 12 ? 'home.morning' : hour < 18 ? 'home.afternoon' : 'home.evening';
}

function LeaderRow({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={[styles.row, { minHeight: theme.touchTarget, gap: theme.spacing.sm }]}
      accessible
      accessibilityLabel={t('home.rankA11y', {
        rank: entry.rank,
        name: entry.nickname,
        count: entry.points,
      })}>
      <View style={styles.rank}>
        {entry.rank <= 3 ? (
          <RNText style={styles.medal}>{MEDALS[entry.rank - 1]}</RNText>
        ) : (
          <Text weight="bold" tone="muted">
            {entry.rank}
          </Text>
        )}
      </View>
      <Avatar avatar={entry.avatar} size={40} ring={isMe} />
      <Text weight={isMe ? 'bold' : 'medium'} style={styles.flex} numberOfLines={2}>
        {isMe ? t('family.you', { name: entry.nickname }) : entry.nickname}
      </Text>
      <Text weight="bold">
        {t('home.pts', {
          count: entry.points,
          formatted: formatNumber(entry.points, i18n.language),
        })}
      </Text>
    </View>
  );
}

/** Home tab: greeting, my points and streak, and this week's family leaderboard. */
export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe().data;
  const onSharedDevice = useOnSharedDevice();
  const stats = useMeStats();
  const board = useLeaderboard('week');
  const goals = useGoals();
  const current = useCurrentSession();
  const currentRound = useCurrentRound();
  const featured = useFeaturedLesson();
  const isAdmin = useIsAdmin();
  const mainGoal = pickMainGoal(goals.data);
  const intent = useSignupIntent((s) => s.intent);
  const intentStage = useSignupIntent((s) => s.stage);
  const text = homeTextKeys(
    me?.family?.tier,
    teacherIntentPending({ intent, stage: intentStage }, me?.policy.tier),
  );
  const name = me?.member?.nickname ?? me?.user.display_name ?? '';

  return (
    <Screen
      headerRight={onSharedDevice ? <SwitchPlayerButton compact /> : undefined}
      onRefresh={() => {
        void stats.refetch();
        void board.refetch();
        void goals.refetch();
        void current.refetch();
        void currentRound.refetch();
        void featured.refetch();
      }}
      refreshing={stats.isRefetching || board.isRefetching}>
      <View style={[styles.row, { gap: theme.spacing.md }]}>
        <Avatar avatar={me?.member?.avatar ?? me?.user.avatar} size={60} ring />
        <View style={styles.flex}>
          <Text tone="muted">{t(greetingKey())}</Text>
          <Text variant="heading" numberOfLines={1}>
            {t('home.hi', { name })}
          </Text>
          {me?.family ? (
            <Text variant="caption" tone="subtle" numberOfLines={1}>
              {me.family.name}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Teacher sign-up: "Finish setting up your class" (opens the Classroom paywall once). */}
      <ClassroomSetupCard />

      {/* FTUE "Getting started" (hidden on older servers, while loading, and once dismissed). */}
      <GettingStartedCard />

      {stats.isPending ? (
        <Loading fill={false} />
      ) : stats.isError ? (
        // 404 = endpoint not deployed yet on this backend: just leave the card out.
        isApiError(stats.error, 'not_found') ? null : (
          <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
        )
      ) : (
        <Appear>
          <Card variant="hero" padding="lg" style={{ gap: theme.spacing.sm }}>
            <Text variant="caption" tone="onPrimary" weight="bold">
              {t('home.thisWeek')}
            </Text>
            <Text variant="display" tone="onPrimary">
              {t('home.pts', {
                count: stats.data.points_week,
                formatted: formatNumber(stats.data.points_week, i18n.language),
              })}
            </Text>
            <View style={styles.statRow}>
              <View style={styles.stat}>
                <Text variant="caption" tone="onPrimary">
                  {t('home.today')}
                </Text>
                <Text variant="title" tone="onPrimary">
                  {formatNumber(stats.data.points_today, i18n.language)}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text variant="caption" tone="onPrimary">
                  {t('home.total')}
                </Text>
                <Text variant="title" tone="onPrimary">
                  {formatNumber(stats.data.points_total, i18n.language)}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text variant="caption" tone="onPrimary">
                  {t('home.streak')}
                </Text>
                <Text variant="title" tone="onPrimary">
                  {`🔥 ${stats.data.streak.current}`}
                </Text>
              </View>
            </View>
            {stats.data.streak.longest > 0 ? (
              <Text variant="caption" tone="onPrimary">
                {t('home.longestStreak', { count: stats.data.streak.longest })}
              </Text>
            ) : null}
          </Card>
        </Appear>
      )}

      {mainGoal ? (
        <>
          <SectionHeader
            title={t(text.goal)}
            action={
              <Button
                title={t('home.allGoals')}
                variant="ghost"
                size="sm"
                fullWidth={false}
                onPress={() => router.push('/goals')}
              />
            }
          />
          <GoalCard
            goal={mainGoal}
            meId={me?.member?.id}
            featured
            onPress={() =>
              router.push({ pathname: '/goals/[id]', params: { id: String(mainGoal.id) } })
            }
          />
        </>
      ) : goals.isSuccess && isAdmin ? (
        <Card variant="tinted" style={{ gap: theme.spacing.sm }}>
          <Text weight="bold">{t(text.noGoalTitle)}</Text>
          <Text variant="caption" tone="muted">
            {t(text.noGoalBody)}
          </Text>
          <Button
            title={t('goals.create')}
            icon="flag-outline"
            variant="outline"
            onPress={() => router.push('/goals/new')}
          />
        </Card>
      ) : null}

      <ResumeGameCard compact />

      {/* "Family round" (2+ active members) or "Continue the family round". */}
      <FamilyRoundCard />

      {/* "Today's video" (`GET /lessons/featured`); hidden when there is none. */}
      <TodayVideoCard />

      <Button
        title={t('home.playNow')}
        icon="play"
        size="lg"
        onPress={() => router.navigate('/play')}
      />

      <SectionHeader
        title={t(text.leaderboard)}
        action={
          board.data ? (
            <Text variant="caption" tone="muted">
              {t('home.teamTotal', {
                count: board.data.team_total,
                formatted: formatNumber(board.data.team_total, i18n.language),
              })}
            </Text>
          ) : undefined
        }
      />
      {board.isPending ? (
        <Loading fill={false} />
      ) : board.isError ? (
        isApiError(board.error, 'not_found') ? (
          <Card>
            <EmptyState
              title={t('home.noScores')}
              body={t(text.noScoresBody)}
              emoji="🏁"
              icon="flag-outline"
            />
          </Card>
        ) : (
          <ErrorState error={board.error} onRetry={() => void board.refetch()} />
        )
      ) : board.data.entries.length === 0 ? (
        <Card>
          <EmptyState
            title={t('home.noScores')}
            body={t(text.noScoresBody)}
            emoji="🏁"
            icon="flag-outline"
          />
        </Card>
      ) : (
        <Card padding="sm">
          {board.data.entries.slice(0, 5).map((entry, i) => (
            <View key={entry.member_id}>
              {i > 0 ? <Divider /> : null}
              <LeaderRow entry={entry} isMe={entry.member_id === me?.member?.id} />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  // Wraps instead of breaking words ("Aujourd'hui" in the classic font at 360 px / large text).
  statRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8 },
  stat: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  rank: { width: 32, alignItems: 'center' },
  medal: { fontSize: 24 },
});
