import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';

import { nextFitLevel } from '@/challenges/fit';
import { useCompactScreen, type PlayFit } from '@/challenges/playFit';
import { useTheme } from '@/ui';

/**
 * Keeps a question on one screen: `compact` on short windows, plus a measured correction —
 * while the question phase's content is taller than the scroll viewport, one more shrink step
 * (`level`, read by the challenges through `PlayFitProvider`). The level resets for each item,
 * window size and text scale, never steps back within one (no oscillation), and stops at
 * `MAX_FIT_LEVEL`: after that the page simply scrolls (very large text is never clipped).
 * When the feedback panel appears below an overflowing question, it is scrolled into view.
 */
export function usePlayScreenFit({
  itemKey,
  measuring,
  feedback,
}: {
  /** Current item id (the fit restarts per item). */
  itemKey: number | undefined;
  /** Question phase: measure and shrink. */
  measuring: boolean;
  /** Feedback panel shown: scroll it into view once. */
  feedback: boolean;
}) {
  const compact = useCompactScreen();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const key = `${itemKey}|${width}x${height}|${theme.textScale}|${theme.key}`;
  const [state, setState] = useState({ key, level: 0 });
  const level = state.key === key ? state.level : 0;

  const viewport = useRef(0);
  const content = useRef(0);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const revealFeedback = useRef(false);

  useLayoutEffect(() => {
    revealFeedback.current = feedback;
  }, [feedback]);

  const check = useCallback(() => {
    if (!measuring) return;
    const next = nextFitLevel(level, content.current, viewport.current);
    if (next !== level) setState({ key, level: next });
  }, [measuring, level, key]);

  const onScrollLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewport.current = event.nativeEvent.layout.height;
      check();
    },
    [check],
  );

  const onContentSizeChange = useCallback(
    (_w: number, h: number) => {
      content.current = h;
      if (revealFeedback.current && h > viewport.current + 1) {
        revealFeedback.current = false;
        scrollRef.current?.scrollToEnd({ animated: !theme.reducedMotion });
      }
      check();
    },
    [check, theme.reducedMotion],
  );

  // After a level change: re-check once the content was laid out at the new size
  // (onContentSizeChange does not fire when a step happened not to change the height).
  useEffect(() => {
    if (level === 0) return;
    const timer = setTimeout(check, 80);
    return () => clearTimeout(timer);
  }, [check, level]);

  const fit: PlayFit = { compact, level };
  return {
    fit,
    screenProps: { compact, scrollRef, onScrollLayout, onContentSizeChange },
  };
}
