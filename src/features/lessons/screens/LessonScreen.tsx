import { router } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Lesson, LessonDetail, LessonScene } from '@/api/types';
import { cardPaddingFor } from '@/challenges/fit';
import { PlayFitProvider } from '@/challenges/playFit';
import { getChallenge } from '@/challenges/registry';
import { useMe } from '@/features/auth/hooks';
import { useLessonCategories, useLessonDetail } from '@/features/lessons/api';
import { LessonThumb } from '@/features/lessons/components/LessonThumb';
import { LockedNote } from '@/features/lessons/components/LessonTiles';
import {
  ControlButton,
  ScenePicture,
  SceneProgress,
} from '@/features/lessons/components/PlayerParts';
import { lockedLessonFrom, resultCopy, type ScenePacing } from '@/features/lessons/model';
import { subtitleOutlineFor } from '@/features/lessons/subtitles';
import type { Narration } from '@/features/lessons/narration';
import { useLessonPlayer } from '@/features/lessons/useLessonPlayer';
import { useLessonQuiz } from '@/features/lessons/useLessonQuiz';
import { FeedbackPanel } from '@/features/play/components/FeedbackPanel';
import { categoryColor } from '@/features/play/categoryVisuals';
import { usePlayScreenFit } from '@/features/play/usePlayScreenFit';
import { useSoundEffects } from '@/features/sound';
import { errorMessage } from '@/lib/errorMessage';
import { goBack } from '@/lib/navigation';
import { usePreferences } from '@/store/preferences';
import {
  Button,
  Card,
  ClanReaction,
  Confetti,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Text,
  useTheme,
  withAlpha,
} from '@/ui';

export interface LessonNav {
  /** Leave the lesson: back where it was opened from, else the Explore tab. */
  close: () => void;
  /** "More videos": the lesson's category. */
  more: (lesson: Lesson) => void;
}

const routerNav: LessonNav = {
  close: () => goBack('/play'),
  more: (lesson) =>
    router.replace({ pathname: '/lessons/[id]', params: { id: String(lesson.category_id) } }),
};

const LessonNavContext = createContext<LessonNav>(routerNav);
/** The dev preview stays on its own route instead of navigating. */
export const LessonNavProvider = LessonNavContext.Provider;

function useLessonColor(lesson: Lesson): string {
  const theme = useTheme();
  const categories = useLessonCategories();
  const index = categories.data?.findIndex((c) => c.id === lesson.category_id) ?? -1;
  const slug = categories.data?.[index]?.slug ?? String(lesson.category_id);
  return categoryColor(theme, { slug }, index >= 0 ? index : undefined);
}

// ---------------------------------------------------------------------------
// Watch
// ---------------------------------------------------------------------------

/** Landscape window this short (phone on its side): bars take less room. */
const SHORT_MAX_HEIGHT = 560;

function WatchView({
  lesson,
  scenes,
  color,
  onFinished,
  narration,
  pacing,
}: {
  lesson: Lesson;
  scenes: LessonScene[];
  color: string;
  onFinished: () => void;
  narration?: () => Narration;
  pacing?: Partial<ScenePacing>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const player = useLessonPlayer(scenes, { narration, pacing });
  // One subtitle outline colour for the whole lesson (no flicker between scenes).
  const outlineColor = subtitleOutlineFor(lesson.id);
  const subtitles = usePreferences((s) => s.lessonCaptions);
  const setSubtitles = usePreferences((s) => s.setLessonCaptions);
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set());
  const { state, scene } = player;
  const nav = useContext(LessonNavContext);
  useEffect(() => {
    if (state.finished) onFinished();
  }, [state.finished, onFinished]);

  if (!scene) return null;
  const imageFailed = !scene.image_url || failedImages.has(scene.image_url);
  const short = window.width > window.height && window.height < SHORT_MAX_HEIGHT;
  // Room for the bars (measured from the theme, so big touch targets still fit): padding, the
  // top bar, the title (hidden on short landscape windows), the controls and the gaps.
  const gap = theme.spacing.md;
  const topBar = Math.max(44, theme.touchTarget) + 12;
  const controls = Math.max(64, theme.touchTarget + 16) + 12;
  const title = short ? 0 : theme.type.label.lineHeight + gap;
  const reserved = insets.top + insets.bottom + gap * 4 + topBar + controls + title + 8;
  const frameWidth = Math.max(
    240,
    Math.min(window.width - theme.spacing.lg * 2, 960, ((window.height - reserved) * 16) / 9),
  );
  // Big text scales make the buttons wide: on a narrow column the scene counter (also told by
  // the progress bar) gives way and the buttons sit closer, so the row never runs off screen.
  const small = Math.max(44, theme.touchTarget);
  const big = Math.max(64, theme.touchTarget + 16);
  const rowWidth = window.width - insets.left - insets.right - theme.spacing.sm * 2;
  const buttons = small * 4 + big;
  const COUNTER = 40;
  const controlsGap = buttons + COUNTER + gap * 5 <= rowWidth ? gap : theme.spacing.sm;
  const roomy = buttons + COUNTER + controlsGap * 5 <= rowWidth;

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: c.background }]}
      edges={['top', 'bottom']}>
      <View
        style={[
          styles.column,
          { maxWidth: frameWidth, padding: theme.spacing.md, gap: theme.spacing.md },
        ]}>
        <View style={[styles.topBar, { gap: theme.spacing.sm }]}>
          <ControlButton icon="close" label={t('lessons.player.close')} onPress={nav.close} />
          <SceneProgress
            count={scenes.length}
            index={state.index}
            finished={state.finished}
            progress={player.progress}
          />
          <ControlButton
            glyph={t('lessons.player.subtitlesGlyph')}
            label={subtitles ? t('lessons.player.subtitlesOn') : t('lessons.player.subtitlesOff')}
            selected={subtitles}
            onPress={() => setSubtitles(!subtitles)}
            testID="subtitles-toggle"
          />
        </View>

        {short ? null : (
          <Text variant="label" tone="muted" numberOfLines={1} accessibilityRole="header">
            {lesson.title}
          </Text>
        )}

        {/* The picture (with its subtitles), centred in the space between the bars. */}
        <View style={styles.stage}>
          <View>
            <ScenePicture
              scene={scene}
              run={state.run}
              progress={player.progress}
              color={color}
              failed={imageFailed}
              subtitles={subtitles}
              captionVisible={player.captionVisible}
              outlineColor={outlineColor}
              onError={(url) => setFailedImages((prev) => new Set(prev).add(url))}
            />
            {!state.playing && !state.finished ? (
              <View
                style={[
                  styles.pausedChip,
                  { backgroundColor: withAlpha(c.surface, 0.94), borderRadius: theme.radius.sm },
                ]}
                pointerEvents="none">
                <Text variant="caption" weight="bold">
                  {t('lessons.player.paused')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={[styles.controls, { gap: controlsGap }]}>
          <ControlButton
            icon="refresh"
            label={t('lessons.player.replay')}
            onPress={player.replay}
            testID="lesson-replay"
          />
          <ControlButton
            icon="play-skip-back"
            label={t('lessons.player.previous')}
            onPress={player.prev}
            testID="lesson-prev"
          />
          <ControlButton
            icon={state.playing ? 'pause' : 'play'}
            label={state.playing ? t('lessons.player.pause') : t('lessons.player.play')}
            onPress={player.toggle}
            size="lg"
            testID="lesson-toggle"
          />
          <ControlButton
            icon="play-skip-forward"
            label={t('lessons.player.next')}
            onPress={player.next}
            testID="lesson-next"
          />
          {roomy ? (
            <View style={[styles.counter, { minWidth: COUNTER }]}>
              <Text variant="label" tone="muted" style={styles.tabular}>
                {t('lessons.player.sceneOf', {
                  current: Math.min(scenes.length, state.index + 1),
                  total: scenes.length,
                })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

type Quiz = ReturnType<typeof useLessonQuiz>;

function IntroView({
  lesson,
  color,
  quiz,
  onWatchAgain,
}: {
  lesson: Lesson;
  color: string;
  quiz: Quiz;
  onWatchAgain: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const avatar = useMe().data?.member?.avatar;
  const starting = quiz.phase === 'starting';
  const nav = useContext(LessonNavContext);
  return (
    <Screen width="reading" edges={['top', 'bottom']} back onBack={nav.close}>
      <View style={[styles.center, { gap: theme.spacing.lg, paddingTop: theme.spacing.xl }]}>
        <ClanReaction avatar={avatar} kind="cheer" size={theme.vibe === 'kid' ? 120 : 96} />
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="heading" align="center" accessibilityRole="header">
            {t('lessons.quiz.introTitle')}
          </Text>
          <Text tone="muted" align="center">
            {t('lessons.quiz.introBody', { count: lesson.question_count })}
          </Text>
        </View>
        <View style={[styles.thumbSmall, { borderRadius: theme.radius.md }]}>
          <LessonThumb url={lesson.thumbnail_url} color={color} playMark={false} />
        </View>
      </View>
      {quiz.phase === 'error' ? (
        <Text tone="danger" align="center" accessibilityLiveRegion="polite">
          {errorMessage(quiz.error, t)}
        </Text>
      ) : null}
      <Button
        title={t('lessons.quiz.start')}
        icon="help-circle"
        size="lg"
        loading={starting}
        onPress={() => void quiz.start()}
        testID="quiz-start"
      />
      <Button
        title={t('lessons.quiz.watchAgain')}
        variant="ghost"
        icon="refresh"
        disabled={starting}
        onPress={onWatchAgain}
      />
    </Screen>
  );
}

function QuestionView({ quiz }: { quiz: Quiz }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const sound = useSoundEffects();
  const playSound = sound.play;
  const avatar = useMe().data?.member?.avatar;
  const { currentItem: item, feedback } = quiz;
  const nav = useContext(LessonNavContext);
  const fitting = usePlayScreenFit({
    itemKey: item?.id,
    measuring: quiz.phase === 'question',
    feedback: quiz.phase === 'feedback',
  });

  useEffect(() => {
    if (feedback) playSound(feedback.result.is_correct ? 'correct' : 'wrong');
  }, [feedback, playSound]);

  const Challenge = item ? getChallenge(item.type)?.component : undefined;
  if (!item || !Challenge) return null;

  return (
    <Screen width="reading" plain edges={['top', 'bottom']} {...fitting.screenProps}>
      <View style={[styles.quizBar, { gap: theme.spacing.sm }]}>
        <ControlButton icon="close" label={t('lessons.quiz.close')} onPress={nav.close} />
        <Text variant="label" tone="muted" style={styles.fill} accessibilityLiveRegion="polite">
          {t('lessons.quiz.progress', { current: quiz.position, total: quiz.count })}
        </Text>
      </View>
      <Card
        key={item.id}
        padding={cardPaddingFor(fitting.fit.compact, fitting.fit.level)}
        style={{ gap: theme.spacing.sm }}>
        <PlayFitProvider value={fitting.fit}>
          <View onLayout={fitting.onChallengeLayout}>
            <Challenge
              item={item}
              avatar={avatar}
              onSubmit={(response) => void quiz.submit(response)}
              pending={quiz.pending?.itemId === item.id ? quiz.pending.response : null}
              result={
                feedback && feedback.itemId === item.id
                  ? {
                      isCorrect: feedback.result.is_correct,
                      correctResponse: feedback.result.correct_response,
                      submitted: feedback.response,
                    }
                  : null
              }
            />
          </View>
        </PlayFitProvider>
      </Card>

      {quiz.phase === 'question' && quiz.error ? (
        <Text tone="danger" accessibilityLiveRegion="polite">
          {errorMessage(quiz.error, t)}
        </Text>
      ) : null}

      {quiz.phase === 'feedback' && feedback ? (
        <FeedbackPanel
          isCorrect={feedback.result.is_correct}
          correctText={feedback.correctText}
          explanation={feedback.result.explanation}
          pointsAwarded={feedback.result.points_awarded}
          onContinue={quiz.next}
          avatar={avatar}
          continueLabel={quiz.isLast ? t('lessons.quiz.seeResult') : t('lessons.quiz.next')}
        />
      ) : null}

      {quiz.phase === 'question' ? (
        <View
          onLayout={fitting.onSlackLayout}
          style={{
            flexGrow: 1,
            marginTop: -(fitting.fit.compact ? theme.spacing.sm : theme.spacing.md),
          }}
        />
      ) : null}
    </Screen>
  );
}

function ResultView({
  lesson,
  quiz,
  onWatchAgain,
}: {
  lesson: Lesson;
  quiz: Quiz;
  onWatchAgain: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const avatar = useMe().data?.member?.avatar;
  const sound = useSoundEffects();
  const playSound = sound.play;
  const { score } = quiz;
  const copy = resultCopy(score);
  const noQuestions = score.total === 0;
  const nav = useContext(LessonNavContext);

  useEffect(() => {
    if (!noQuestions && copy.title !== 'lessons.result.titleTry') playSound('celebrate');
  }, [noQuestions, copy.title, playSound]);

  return (
    <Screen width="reading" edges={['top', 'bottom']}>
      <View style={[styles.center, { gap: theme.spacing.md, paddingTop: theme.spacing.xl }]}>
        <ClanReaction
          avatar={avatar}
          kind={copy.title === 'lessons.result.titleTry' ? 'encourage' : 'cheer'}
          size={theme.vibe === 'kid' ? 120 : 96}
        />
        {noQuestions ? (
          <Text variant="heading" align="center" accessibilityRole="header">
            {t('lessons.quiz.noQuestions')}
          </Text>
        ) : (
          <>
            <Text variant="heading" align="center" accessibilityRole="header">
              {t(copy.title)}
            </Text>
            <Text
              variant="display"
              align="center"
              color={theme.colors.primary}
              accessibilityLabel={t('lessons.result.scoreA11y', {
                correct: score.correct,
                total: score.total,
              })}
              testID="lesson-score">
              {t('lessons.result.score', { correct: score.correct, total: score.total })}
            </Text>
            <Text
              weight="bold"
              align="center"
              tone={copy.points === 'earned' ? 'success' : 'muted'}
              testID="lesson-points">
              {copy.points === 'practice'
                ? t('lessons.result.practice')
                : copy.points === 'earned'
                  ? t('lessons.result.points', { count: score.points })
                  : t('lessons.result.none')}
            </Text>
          </>
        )}
        <Text tone="muted" align="center" numberOfLines={2}>
          {lesson.title}
        </Text>
      </View>
      <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.lg }}>
        <Button
          title={t('lessons.result.watchAgain')}
          icon="refresh"
          size="lg"
          onPress={onWatchAgain}
          testID="result-watch-again"
        />
        <Button
          title={t('lessons.result.moreVideos')}
          icon="film-outline"
          variant="outline"
          onPress={() => nav.more(lesson)}
          testID="result-more"
        />
        <Button title={t('lessons.result.back')} variant="ghost" onPress={nav.close} />
      </View>
      {copy.title === 'lessons.result.titleGreat' && !noQuestions ? <Confetti /> : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

/** 403 `lesson_locked`: the lesson (from the error body) with the paid-plan note. */
function LockedView({ lesson }: { lesson: Lesson | null }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useContext(LessonNavContext);
  return (
    <Screen back title={lesson?.title} onBack={nav.close}>
      {lesson ? (
        <LessonThumb url={lesson.thumbnail_url} color={theme.colors.warning} locked />
      ) : null}
      <LockedNote name={lesson?.title ?? t('lessons.title')} hint={t('lessons.lockedHint')} />
      {lesson ? (
        <Button
          title={t('lessons.result.moreVideos')}
          icon="film-outline"
          variant="outline"
          onPress={() => nav.more(lesson)}
        />
      ) : null}
    </Screen>
  );
}

type Stage = 'watch' | 'intro' | 'quiz';

/** Watch → "Let's see what you remember!" → questions → result. */
export function LessonFlow({
  detail,
  narration,
  pacing,
  startWith = 'watch',
}: {
  detail: LessonDetail;
  /** Tests: a fake narration player. */
  narration?: () => Narration;
  /** Tests: shorter pauses between scenes than the defaults. */
  pacing?: Partial<ScenePacing>;
  /** Dev preview: open straight on the questions. */
  startWith?: 'watch' | 'questions';
}) {
  const { lesson, scenes } = detail;
  const memberId = useMe().data?.member?.id;
  const color = useLessonColor(lesson);
  const quiz = useLessonQuiz(lesson.id, memberId);
  const [stage, setStage] = useState<Stage>(startWith === 'questions' ? 'quiz' : 'watch');
  const startQuiz = quiz.start;
  useEffect(() => {
    if (startWith === 'questions') void startQuiz();
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [watchRun, setWatchRun] = useState(1);
  const onFinished = useMemo(() => () => setStage('intro'), []);
  const watchAgain = () => {
    setWatchRun((n) => n + 1);
    setStage('watch');
  };

  if (stage === 'watch') {
    return (
      <WatchView
        key={watchRun}
        lesson={lesson}
        scenes={scenes}
        color={color}
        onFinished={onFinished}
        narration={narration}
        pacing={pacing}
      />
    );
  }
  if (stage === 'intro' && lesson.question_count === 0) {
    return <ResultView lesson={lesson} quiz={quiz} onWatchAgain={watchAgain} />;
  }
  if (quiz.phase === 'locked')
    return <LockedView lesson={lockedLessonFrom(quiz.error) ?? lesson} />;
  if (
    stage === 'intro' ||
    quiz.phase === 'idle' ||
    quiz.phase === 'starting' ||
    quiz.phase === 'error'
  ) {
    return (
      <IntroView
        lesson={lesson}
        color={color}
        quiz={{
          ...quiz,
          start: async () => {
            await quiz.start();
            setStage('quiz');
          },
        }}
        onWatchAgain={watchAgain}
      />
    );
  }
  if (quiz.phase === 'done') {
    return <ResultView lesson={lesson} quiz={quiz} onWatchAgain={watchAgain} />;
  }
  return <QuestionView quiz={quiz} />;
}

/** `/lesson/[id]`: the lesson player (full screen), then its questions. */
export function LessonScreen({
  id,
  narration,
  startWith,
}: {
  id: number;
  narration?: () => Narration;
  startWith?: 'watch' | 'questions';
}) {
  const { t } = useTranslation();
  const detail = useLessonDetail(id);
  const nav = useContext(LessonNavContext);

  if (detail.isPending) return <Loading label={t('lessons.player.loading')} />;
  if (detail.isError) {
    const locked = lockedLessonFrom(detail.error);
    if (locked || (detail.error as { code?: string })?.code === 'lesson_locked') {
      return <LockedView lesson={locked} />;
    }
    return (
      <Screen back onBack={nav.close}>
        <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
      </Screen>
    );
  }
  if (detail.data.scenes.length === 0) {
    return (
      <Screen back onBack={nav.close}>
        <EmptyState
          title={t('lessons.player.noScenes')}
          body={t('lessons.player.noScenesBody')}
          emoji="🎬"
          icon="film-outline"
        />
      </Screen>
    );
  }
  return <LessonFlow key={id} detail={detail.data} narration={narration} startWith={startWith} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stage: { flex: 1, justifyContent: 'center' },
  column: { flex: 1, width: '100%', alignSelf: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center' },
  pausedChip: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 3 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  counter: { alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  center: { alignItems: 'center' },
  quizBar: { flexDirection: 'row', alignItems: 'center' },
  thumbSmall: { width: '70%', maxWidth: 320, overflow: 'hidden' },
});
