import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';

import { challengeBudget, settleBudget } from '@/challenges/board/layout';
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
 *
 * It also measures the height the challenge itself may use (`available`: the viewport minus
 * everything around the challenge) so board games can fit their board, pad and pinned Check
 * button into it. Measured during the question phase only (frozen while feedback shows).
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
  const challenge = useRef(0);
  const slack = useRef(0);
  const [budget, setBudget] = useState({ key, available: 0 });
  const available = budget.key === key ? budget.available : 0;
  const budgetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    revealFeedback.current = feedback;
  }, [feedback]);

  // The budget needs the viewport, content and challenge heights of the same layout pass: they
  // arrive in separate callbacks, so it is computed once they settled (debounced).
  const measureBudget = useCallback(() => {
    if (!measuring) return;
    if (budgetTimer.current) clearTimeout(budgetTimer.current);
    budgetTimer.current = setTimeout(() => {
      budgetTimer.current = null;
      const next = challengeBudget(
        viewport.current,
        content.current,
        challenge.current,
        slack.current,
      );
      setBudget((prev) => {
        const base = prev.key === key ? prev.available : 0;
        const settled = settleBudget(base, next);
        return settled === base && prev.key === key ? prev : { key, available: settled };
      });
    }, 60);
  }, [measuring, key]);

  useEffect(
    () => () => {
      if (budgetTimer.current) clearTimeout(budgetTimer.current);
    },
    [],
  );

  const check = useCallback(() => {
    measureBudget();
    if (!measuring) return;
    const next = nextFitLevel(level, content.current, viewport.current);
    if (next !== level) setState({ key, level: next });
  }, [measuring, level, key, measureBudget]);

  const onChallengeLayout = useCallback(
    (event: LayoutChangeEvent) => {
      challenge.current = event.nativeEvent.layout.height;
      measureBudget();
    },
    [measureBudget],
  );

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

  const onSlackLayout = useCallback(
    (event: LayoutChangeEvent) => {
      slack.current = event.nativeEvent.layout.height;
      measureBudget();
    },
    [measureBudget],
  );

  const fit: PlayFit = { compact, level, available };
  return {
    fit,
    /** Put on a View wrapping the challenge (inside the question card). */
    onChallengeLayout,
    /**
     * Put on a growing spacer at the end of the page content (`flexGrow: 1`, only while the
     * question card does not stretch itself): its height is the free space below the content.
     */
    onSlackLayout,
    screenProps: { compact, scrollRef, onScrollLayout, onContentSizeChange },
  };
}
