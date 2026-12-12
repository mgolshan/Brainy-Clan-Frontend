import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text as RNText, View } from 'react-native';

import type { ChoiceResponse, WisdomCardPayload } from '@/api/types';
import { ChoiceList, correctChoiceId } from '@/challenges/ChoiceList';
import { cardPaddingFor } from '@/challenges/fit';
import { useFittedText, usePlayFit } from '@/challenges/playFit';
import type { ChallengeComponentProps } from '@/challenges/registry';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { Appear, Card, Text, useTheme, withAlpha } from '@/ui';

export function isWisdomCardPayload(value: unknown): value is WisdomCardPayload {
  const v = value as WisdomCardPayload | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.card?.text === 'string' &&
    typeof v.question === 'string' &&
    Array.isArray(v.choices) &&
    v.choices.length > 0 &&
    v.choices.every((c) => typeof c?.id === 'string' && typeof c?.text === 'string')
  );
}

/** `wisdom_card`: a quote card, then a question about it. */
export function WisdomCard({
  item,
  onSubmit,
  disabled,
  pending,
  result,
}: ChallengeComponentProps<WisdomCardPayload, ChoiceResponse>) {
  const theme = useTheme();
  const { card, question, choices } = item.payload;
  const c = theme.colors;
  const attribution = [card.author, card.source].filter(Boolean).join(', ');
  const fit = usePlayFit();
  const [width, onLayout] = useMeasuredWidth();
  // Long quotes shrink on small phones (never below the body size) so the question and answers
  // stay on the same screen.
  const quote = useFittedText(card.text, width, 'quote', 'body', { compact: 6, regular: 9 });
  const markSize = fit.compact ? 40 : 64;

  return (
    <View style={{ gap: fit.compact ? theme.spacing.sm : theme.spacing.lg }}>
      <Appear>
        <Card
          padding={cardPaddingFor(fit.compact, fit.level)}
          style={[
            styles.card,
            theme.vibe === 'kid' && {
              backgroundColor: withAlpha(c.accent, 0.22),
              borderColor: withAlpha(c.accent, 0.8),
            },
            theme.key === 'classic' && { borderLeftWidth: 6, borderLeftColor: c.accent },
            fit.compact && styles.cardCompact,
          ]}>
          {theme.vibe === 'teen' ? (
            <LinearGradient
              colors={[
                withAlpha(c.gradient[0], 0.22),
                withAlpha(c.gradient[c.gradient.length - 1], 0.08),
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: theme.radius.lg }]}
            />
          ) : null}
          {/* Decorative quote mark: dropped on the tightest fit level. */}
          {fit.compact && fit.level >= 2 ? null : (
            <RNText
              accessible={false}
              style={[
                {
                  fontSize: markSize,
                  lineHeight: markSize,
                  marginBottom: -markSize * 0.375,
                  color: withAlpha(theme.vibe === 'kid' ? c.primary : c.accent, 0.55),
                  fontFamily: theme.fonts.display,
                },
              ]}>
              {'“'}
            </RNText>
          )}
          <View onLayout={onLayout}>
            <Text variant="quote" style={quote} accessibilityLabel={`${card.text} ${attribution}`}>
              {card.text}
            </Text>
          </View>
          {attribution ? (
            <Text variant="label" tone="muted" style={styles.author}>
              {`— ${attribution}`}
            </Text>
          ) : null}
        </Card>
      </Appear>
      <Text variant="title" accessibilityRole="header">
        {question}
      </Text>
      <ChoiceList
        choices={choices}
        selectedId={result?.submitted.choice_id ?? pending?.choice_id ?? null}
        correctId={result ? correctChoiceId(result.correctResponse) : null}
        disabled={disabled || !!pending}
        onSelect={(id) => onSubmit({ choice_id: id })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', gap: 8 },
  cardCompact: { gap: 4 },
  author: { marginTop: 4 },
});
