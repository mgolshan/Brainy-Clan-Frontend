import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import type { PlaySession, ThemeKey } from '@/api/types';
import { cardPaddingFor } from '@/challenges/fit';
import { PlayFitProvider } from '@/challenges/playFit';
import { getChallenge, type ChallengeResult } from '@/challenges/registry';
import { PLAY_LAYOUT_SAMPLES } from '@/features/dev/playLayoutSamples';
import { FeedbackPanel } from '@/features/play/components/FeedbackPanel';
import { PlayHeader } from '@/features/play/screens/PlayScreen';
import { usePlayScreenFit } from '@/features/play/usePlayScreenFit';
import { Card, Screen, Text, ThemeProvider, WORLD_ORDER, useTheme } from '@/ui';

const SESSION: PlaySession = {
  id: -1,
  category_id: -1,
  status: 'active',
  target_points: 30,
  blunder_cap: 3,
  mistakes: 1,
  points: 12,
  answered: 9,
  second_chances_used: 0,
  second_chance: { free_remaining_today: 1, ad_available: false, redemption_available: false },
  started_at: '2026-01-01T00:00:00Z',
  completed_at: null,
};

function isWorld(value: unknown): value is ThemeKey {
  return typeof value === 'string' && (WORLD_ORDER as readonly string[]).includes(value);
}

function Stage({ sampleKey, phase }: { sampleKey: string; phase: 'question' | 'feedback' }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const sample = PLAY_LAYOUT_SAMPLES.find((s) => s.key === sampleKey) ?? PLAY_LAYOUT_SAMPLES[0];
  const { item } = sample;
  const def = getChallenge(item.type);
  const [result, setResult] = useState<ChallengeResult | null>(
    phase === 'feedback'
      ? { isCorrect: false, correctResponse: { choice_id: 'c0' }, submitted: { choice_id: 'c1' } }
      : null,
  );
  // Same fitting as the play screen (question phase measures, feedback scrolls into view).
  const fitting = usePlayScreenFit({ itemKey: item.id, measuring: !result, feedback: !!result });
  if (!def || !def.isValidPayload(item.payload)) {
    return <Text>{`Unknown sample ${sampleKey}`}</Text>;
  }
  const Challenge = def.component;
  const fills = !!def.fills && !result;
  return (
    <Screen
      width={def.wide ? 'wide' : 'reading'}
      plain
      edges={['top', 'bottom']}
      {...fitting.screenProps}>
      <PlayHeader
        session={SESSION}
        inRedemption={false}
        redemption={{ answered: 0, total: 0 }}
        points={item.points}
      />
      <Card
        padding={def.wide ? 'xs' : cardPaddingFor(fitting.fit.compact, fitting.fit.level)}
        style={[{ gap: theme.spacing.sm }, fills ? { flexGrow: 1 } : null]}>
        <PlayFitProvider value={fitting.fit}>
          {/* Measured: board games fit into the height left for the challenge. */}
          <View onLayout={fitting.onChallengeLayout} style={fills ? { flexGrow: 1 } : null}>
            <Challenge
              item={item}
              avatar="fox"
              result={result}
              onSubmit={(response) =>
                setResult({ isCorrect: false, correctResponse: null, submitted: response })
              }
            />
          </View>
        </PlayFitProvider>
      </Card>
      {!result ? (
        <View
          onLayout={fitting.onSlackLayout}
          style={{
            flexGrow: fills ? 0 : 1,
            marginTop: -(fitting.fit.compact ? theme.spacing.sm : theme.spacing.md),
          }}
        />
      ) : null}
      {result ? (
        <FeedbackPanel
          isCorrect={result.isCorrect}
          correctText={def.describeCorrect(item.payload, result.correctResponse)}
          explanation={sample.explanation ?? null}
          pointsAwarded={0}
          onContinue={() => setResult(null)}
          avatar="fox"
          continueLabel={t('play.feedback.continue')}
        />
      ) : null}
    </Screen>
  );
}

/**
 * Dev-only play layout preview (`/dev/play?world=jungle&sample=mc-fr&scale=0.9&phase=feedback`):
 * the play screen's in-game layout (header, question card, feedback) with worst-case content and
 * no backend, to check that questions fit small phones. `lang=fr` switches the UI language.
 */
type PreviewParams = {
  world?: string;
  scheme?: string;
  scale?: string;
  sample?: string;
  phase?: string;
  lang?: string;
};

export function PlayLayoutPreview(initial: PreviewParams) {
  const [params, setParams] = useState(initial);
  // Web dev only: lets a headless screenshot script switch cases without reloading the bundle.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const g = globalThis as { __setPlayPreview?: (p: PreviewParams) => void };
    g.__setPlayPreview = setParams;
    return () => {
      delete g.__setPlayPreview;
    };
  }, []);
  const { i18n } = useTranslation();
  const lang = params.lang === 'fr' ? 'fr' : params.lang === 'en' ? 'en' : null;
  useEffect(() => {
    if (lang && i18n.language !== lang) void i18n.changeLanguage(lang);
  }, [lang, i18n]);
  const scale = Number(params.scale);
  return (
    <ThemeProvider
      themeKey={isWorld(params.world) ? params.world : 'modern'}
      schemePreference={params.scheme === 'dark' ? 'dark' : 'light'}
      textScale={Number.isFinite(scale) && scale > 0 ? scale : 1}
      reducedMotion>
      <Stage
        key={JSON.stringify(params)}
        sampleKey={params.sample ?? 'mc-en'}
        phase={params.phase === 'feedback' ? 'feedback' : 'question'}
      />
    </ThemeProvider>
  );
}
