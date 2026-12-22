import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { ThemeKey } from '@/api/types';
import { WelcomeCard } from '@/features/app/welcomeCard/WelcomeCard';
import {
  WELCOME_LINE_KEYS,
  WELCOME_SCENES,
  type WelcomeScene,
} from '@/features/app/welcomeCard/welcomeContent';
import { SCENE_WIDTH, WelcomeScenePicture } from '@/features/app/welcomeCard/WelcomeScenes';
import { Card, Overline, Text, ThemeProvider, useTheme, WORLD_ORDER } from '@/ui';

/**
 * Dev-only preview of the boot welcome card: `/dev/welcome`. Query: line (0–11), scene (a key of
 * `WELCOME_SCENES`: sudoku, maze, quiz, podium, codeBreaker, memoryMatch, pattern, nonogram,
 * spotDifference, crossMath, wordSearch, mathSprint, wisdom), world, scheme, scale, motion (off),
 * lang, view (all = every picture and every line on one scrolling page). Tap the card to step to
 * the next line and picture.
 */

function AllLines() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <ScrollView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={[styles.list, { padding: theme.spacing.lg, gap: theme.spacing.md }]}>
      <Text variant="heading">{t('dev.welcomeTitle')}</Text>
      <View style={[styles.wrap, { gap: theme.spacing.md }]}>
        {WELCOME_SCENES.map((scene) => (
          <Card key={scene} padding="sm">
            <View style={[styles.tile, { gap: theme.spacing.xs }]}>
              <WelcomeScenePicture scene={scene} />
              <Overline align="center">{t(`welcomeCard.scenes.${scene}`)}</Overline>
            </View>
          </Card>
        ))}
      </View>
      {WELCOME_LINE_KEYS.map((key, i) => (
        <Text key={key} variant="title">
          {`${i}. ${t(key)}`}
        </Text>
      ))}
    </ScrollView>
  );
}

function SingleCard({ line, scene }: { line: number; scene: WelcomeScene }) {
  const [step, setStep] = useState(0);
  return (
    <Pressable style={styles.fill} onPress={() => setStep((s) => s + 1)} accessible={false}>
      <WelcomeCard
        key={step}
        lineIndex={(line + step) % WELCOME_LINE_KEYS.length}
        scene={WELCOME_SCENES[(WELCOME_SCENES.indexOf(scene) + step) % WELCOME_SCENES.length]}
      />
    </Pressable>
  );
}

export function WelcomeCardPreview({
  line,
  scene,
  world,
  scheme,
  scale,
  motion,
  lang,
  view,
}: {
  line?: string;
  scene?: string;
  world?: string;
  scheme?: string;
  scale?: string;
  motion?: string;
  lang?: string;
  view?: string;
}) {
  const { i18n: inst } = useTranslation();
  useEffect(() => {
    if (lang === 'fr' || lang === 'en') void inst.changeLanguage(lang);
  }, [lang, inst]);
  const themeKey = (WORLD_ORDER as readonly string[]).includes(world ?? '')
    ? (world as ThemeKey)
    : 'modern';
  const sceneKey = (WELCOME_SCENES as readonly string[]).includes(scene ?? '')
    ? (scene as WelcomeScene)
    : 'sudoku';
  const lineIndex = Math.max(0, Math.floor(Number(line) || 0)) % WELCOME_LINE_KEYS.length;
  return (
    <ThemeProvider
      themeKey={themeKey}
      schemePreference={scheme === 'dark' ? 'dark' : scheme === 'light' ? 'light' : 'system'}
      textScale={Number(scale) || 1}
      reducedMotion={motion === 'off'}>
      {view === 'all' ? (
        <AllLines key={lang} />
      ) : (
        <SingleCard key={`${lineIndex}-${sceneKey}-${lang}`} line={lineIndex} scene={sceneKey} />
      )}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { flexGrow: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  tile: { width: SCENE_WIDTH },
});
