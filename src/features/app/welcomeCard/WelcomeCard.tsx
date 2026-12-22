import { Profiler, useEffect, useState, type ProfilerOnRenderCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  pickLineIndex,
  pickScene,
  WELCOME_LINE_KEYS,
  type WelcomeScene,
} from '@/features/app/welcomeCard/welcomeContent';
import { WelcomeScenePicture } from '@/features/app/welcomeCard/WelcomeScenes';
import { usePreferences } from '@/store/preferences';
import { Card, Loading, Overline, SceneBackground, Text, useTheme } from '@/ui';

/** From this member text scale on, the line drops one type step so the card fits a phone. */
const LARGE_TEXT = 1.3;

/** The line shown last time (persisted preferences; storage trouble just means "unknown"). */
function readLastLine(): number | null {
  try {
    return usePreferences.getState().lastWelcomeLine;
  } catch {
    return null;
  }
}

function rememberLine(index: number) {
  try {
    usePreferences.getState().setLastWelcomeLine(index);
  } catch {
    // Not remembering only means the next start may repeat this line.
  }
}

/** The picture shown last time (a key; anything unknown is ignored by `pickScene`). */
function readLastScene(): string | null {
  try {
    return usePreferences.getState().lastWelcomeScene;
  } catch {
    return null;
  }
}

function rememberScene(scene: WelcomeScene) {
  try {
    usePreferences.getState().setLastWelcomeScene(scene);
  } catch {
    // Not remembering only means the next start may repeat this picture.
  }
}

interface WelcomeCardProps {
  /** Fixed line / picture (dev preview); random otherwise (neither repeats last time's). */
  lineIndex?: number;
  scene?: WelcomeScene;
}

/**
 * The boot welcome card: one warm line and a small game picture on the world's background, with
 * a quiet loading indicator. Shown by the root layout only while the app really is loading (see
 * `bootCardGate.ts` for when). Everything is local: no network, no images, no waiting.
 */
export function WelcomeCard({ lineIndex, scene }: WelcomeCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [picked] = useState(() => ({
    line: lineIndex ?? pickLineIndex(readLastLine()),
    scene: scene ?? pickScene(readLastScene()),
  }));
  const index = lineIndex ?? picked.line;
  const shownScene = scene ?? picked.scene;
  const line = t(WELCOME_LINE_KEYS[index % WELCOME_LINE_KEYS.length]);

  useEffect(() => {
    if (lineIndex === undefined) rememberLine(picked.line);
  }, [lineIndex, picked.line]);
  useEffect(() => {
    if (scene === undefined) rememberScene(picked.scene);
  }, [scene, picked.scene]);

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <SceneBackground animated={false} />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.center, { padding: theme.spacing.lg }]}>
        <Animated.View
          entering={theme.reducedMotion ? undefined : FadeIn.duration(320)}
          style={styles.column}>
          <Card padding="lg">
            <View style={[styles.content, { gap: theme.spacing.md }]}>
              <Overline align="center">{t('app.title')}</Overline>
              <Text
                variant={theme.textScale > LARGE_TEXT ? 'title' : 'heading'}
                align="center"
                accessibilityLabel={line}
                accessibilityLiveRegion="polite">
                {line}
              </Text>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={t(`welcomeCard.scenes.${shownScene}`)}>
                <WelcomeScenePicture scene={shownScene} />
              </View>
              <Loading fill={false} />
            </View>
          </Card>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** Logs the card's first render cost in development (`[welcome-card] render …`). */
const logRender: ProfilerOnRenderCallback = (_id, phase, actualDuration) => {
  if (phase === 'mount') console.log(`[welcome-card] render ${actualDuration.toFixed(1)} ms`);
};

/** The card as the root layout shows it at boot (measured in development). */
export function BootWelcomeCard() {
  if (!__DEV__) return <WelcomeCard />;
  return (
    <Profiler id="welcome-card" onRender={logRender}>
      <WelcomeCard />
    </Profiler>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignSelf: 'stretch' },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  column: { width: '100%', maxWidth: 420 },
  content: { alignItems: 'center' },
});
