import { useEffect, useRef, useState } from 'react';

/**
 * The boot welcome card's timing rule (Moe: "never make loading slower than it has to be").
 *
 * The clock starts when the root navigator first renders, i.e. right when the native splash
 * hides (fonts loaded). Then:
 * 1. Boot done within `SHOW_AFTER_MS` (400 ms): the card never shows; the plain screen
 *    background bridges the gap and the first screen follows at once (no flash).
 * 2. Still loading at 400 ms: the card shows, and once shown it stays at least
 *    `MIN_VISIBLE_MS` (1.2 s) so the line can be read; after that the app goes on the moment
 *    loading is done.
 * 3. Nothing else is waited for: the card has no network, image or storage dependency.
 *
 * Worst case added to boot: 1.2 s (boot finishing just after the card appeared, so at most
 * 1.6 s after the splash). Loading that takes longer than 1.6 s gains no delay at all.
 * Only the first boot uses this; later loading states keep their plain spinners.
 */
export const SHOW_AFTER_MS = 400;
export const MIN_VISIBLE_MS = 1200;

export type BootCardPhase = 'blank' | 'card' | 'done';

export interface BootCardGateOptions {
  showAfterMs?: number;
  minVisibleMs?: number;
  now?: () => number;
}

export interface BootCardGate {
  /** Starts the show timer (call once, when the splash has hidden). */
  start(): void;
  /** Loading is done: ends now, or after the card's minimum visible time. */
  finish(): void;
  /** Clears pending timers (unmount). */
  dispose(): void;
  phase(): BootCardPhase;
}

/** Pure timer state machine behind `useBootCardGate` (tested with fake timers). */
export function createBootCardGate(
  onPhase: (phase: BootCardPhase) => void,
  {
    showAfterMs = SHOW_AFTER_MS,
    minVisibleMs = MIN_VISIBLE_MS,
    now = Date.now,
  }: BootCardGateOptions = {},
): BootCardGate {
  let phase: BootCardPhase = 'blank';
  let shownAt = 0;
  let finished = false;
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let doneTimer: ReturnType<typeof setTimeout> | undefined;

  const set = (next: BootCardPhase) => {
    if (phase === next) return;
    phase = next;
    onPhase(next);
  };

  return {
    start() {
      if (showTimer !== undefined || finished) return;
      const startedAt = now();
      showTimer = setTimeout(() => {
        const at = now();
        if (!shouldShowCard(at - startedAt, !finished, showAfterMs)) return;
        shownAt = at;
        set('card');
      }, showAfterMs);
    },
    finish() {
      if (finished) return;
      finished = true;
      clearTimeout(showTimer);
      if (phase !== 'card') {
        set('done');
        return;
      }
      const rest = remainingVisibleMs(shownAt, now(), minVisibleMs);
      if (rest <= 0) set('done');
      else doneTimer = setTimeout(() => set('done'), rest);
    },
    dispose() {
      clearTimeout(showTimer);
      clearTimeout(doneTimer);
    },
    phase: () => phase,
  };
}

/** Should the card show? Only while still loading, and only from `showAfterMs` on. */
export function shouldShowCard(
  elapsedMs: number,
  loading: boolean,
  showAfterMs = SHOW_AFTER_MS,
): boolean {
  return loading && elapsedMs >= showAfterMs;
}

/** How much longer a card shown at `shownAt` must stay (0 = may go now). */
export function remainingVisibleMs(shownAt: number, now: number, minVisibleMs = MIN_VISIBLE_MS) {
  return Math.max(0, minVisibleMs - (now - shownAt));
}

/**
 * The boot phase for the root navigator: `blank` (plain background, first 400 ms), `card` (the
 * welcome card) or `done` (render the app). Once `done`, it stays done for the app's lifetime.
 */
export function useBootCardGate(loading: boolean): BootCardPhase {
  const [phase, setPhase] = useState<BootCardPhase>(() => (loading ? 'blank' : 'done'));
  const gate = useRef<BootCardGate | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    startedAt.current = Date.now();
    if (phase === 'done') {
      if (__DEV__) console.log('[welcome-card] boot ready at first render: card skipped');
      return;
    }
    let shownAt = 0;
    const g = createBootCardGate((next) => {
      setPhase(next);
      if (!__DEV__) return;
      if (next === 'card') {
        shownAt = Date.now();
        console.log(`[welcome-card] still loading after ${SHOW_AFTER_MS} ms: card shown`);
      } else if (shownAt) {
        console.log(`[welcome-card] card hidden after ${Date.now() - shownAt} ms on screen`);
      }
    });
    gate.current = g;
    g.start();
    return () => g.dispose();
    // Once per app start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loading) return;
    const g = gate.current;
    if (!g || g.phase() === 'done') return;
    if (__DEV__) {
      const shown = g.phase() === 'card';
      console.log(
        `[welcome-card] boot ready ${Date.now() - startedAt.current} ms after the splash; ` +
          (shown ? `card stays ≥ ${MIN_VISIBLE_MS} ms` : 'card skipped (fast boot)'),
      );
    }
    g.finish();
  }, [loading]);

  return phase;
}
