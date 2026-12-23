import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { LessonScene } from '@/api/types';
import { SceneClock } from '@/features/lessons/clock';
import {
  AUDIO_GRACE_MS,
  fallbackRemainingMs,
  initialPlayerState,
  playerReducer,
  type PlayerState,
} from '@/features/lessons/model';
import { createNarration, prefetchScene, type Narration } from '@/features/lessons/narration';
import { holdAutoLock } from '@/features/sharedDevice/autoLock';

export const KEEP_AWAKE_TAG = 'brainyclan-lesson';

/** A clip that hasn't started this long after its scene began counts as failed. */
export const AUDIO_START_TIMEOUT_MS = 5_000;

export interface LessonPlayer {
  state: PlayerState;
  scene: LessonScene | undefined;
  /** 0 → 1 over the current scene (drives the pan/zoom and the progress segment). */
  progress: SharedValue<number>;
  /** The current scene plays without sound (no clip, or the clip failed). */
  silent: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  replay: () => void;
}

/**
 * Plays a lesson's scenes like a video (API.md "Lessons"): narration per scene with expo-audio,
 * auto-advance when the clip ends — or after `duration_ms` when the scene has no clip or the clip
 * fails —, pause/resume keeping the time left, previous/next/replay, and the next scene's picture
 * and clip prefetched. Stops after the last scene (`finished`), never into another lesson.
 *
 * While it plays: the screen stays awake and a shared device does not auto-lock (`holdAutoLock`;
 * watching has no touches). Pausing, finishing, the app going to the background or leaving the
 * screen release both, and the idle clock starts again from then.
 */
export function useLessonPlayer(
  scenes: LessonScene[],
  options: { autoplay?: boolean; narration?: () => Narration } = {},
): LessonPlayer {
  const [state, dispatch] = useReducer(playerReducer, scenes.length, (count) =>
    initialPlayerState(count, options.autoplay ?? true),
  );
  const progress = useSharedValue(0);
  const [failedRun, setFailedRun] = useState<number | null>(null);
  const scene = scenes[state.index];
  const audioUrl = scene?.audio_url ?? null;
  const silent = !audioUrl || failedRun === state.run;

  const makeNarration = useRef(options.narration ?? createNarration);
  const narration = useRef<Narration | null>(null);
  const getNarration = useCallback(() => {
    if (!narration.current) narration.current = makeNarration.current();
    return narration.current;
  }, []);
  useEffect(
    () => () => {
      narration.current?.release();
      narration.current = null;
    },
    [],
  );

  // Latest values for the timer and audio callbacks.
  const live = useRef({ state });
  useEffect(() => {
    live.current.state = state;
  });

  /** Ends the scene after the remaining time (silent scenes); a safety net for clips. */
  const clock = useRef(new SceneClock());
  /** A clip that never starts (blocked autoplay, bad file) → caption timing. */
  const startWatch = useRef(new SceneClock());
  useEffect(() => {
    const c = clock.current;
    const w = startWatch.current;
    return () => {
      c.cancel();
      w.cancel();
    };
  }, []);

  const playingRef = useRef(state.playing);
  // Before the scene effect below (effects run in order), so it sees this render's value.
  useEffect(() => {
    playingRef.current = state.playing && !state.finished;
  });

  // --- Scene (re)start: new run -------------------------------------------------------------
  useEffect(() => {
    const run = state.run;
    const sc = scenes[state.index];
    clock.current.cancel();
    startWatch.current.cancel();
    progress.set(0);
    if (!sc || state.finished) {
      narration.current?.stop();
      return;
    }
    const ended = () => dispatch({ type: 'sceneEnded', run });
    const fail = () => {
      if (live.current.state.run !== run) return;
      setFailedRun(run);
      narration.current?.stop();
      startWatch.current.cancel();
      // The caption stays for what is left of the scene's time (the safety clock below runs
      // `duration_ms + AUDIO_GRACE_MS`, so its time left tells how long the scene has run).
      const elapsed = sc.duration_ms + AUDIO_GRACE_MS - clock.current.left;
      clock.current.start(fallbackRemainingMs(sc.duration_ms, elapsed), ended, !playingRef.current);
    };

    if (sc.audio_url) {
      const n = getNarration();
      const unsubscribe = n.subscribe((event) => {
        if (live.current.state.run !== run) return;
        if (event === 'ended') ended();
        else if (event === 'error') fail();
        else startWatch.current.cancel();
      });
      // Safety net: a clip that never reports its end still moves on.
      clock.current.start(sc.duration_ms + AUDIO_GRACE_MS, ended, !playingRef.current);
      startWatch.current.start(AUDIO_START_TIMEOUT_MS, fail, !playingRef.current);
      n.load(sc.audio_url, playingRef.current);
      // Prefetch the next scene while this one plays.
      const upcoming = scenes[state.index + 1];
      if (upcoming) prefetchScene(upcoming);
      return unsubscribe;
    }
    narration.current?.stop();
    clock.current.start(sc.duration_ms, ended, !playingRef.current);
    const upcoming = scenes[state.index + 1];
    if (upcoming) prefetchScene(upcoming);
    return undefined;
    // `state.playing` is handled by the effect below; a new run restarts everything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.run, state.finished, scenes, getNarration]);

  // --- Play / pause -------------------------------------------------------------------------
  const active = state.playing && !state.finished && !!scene;
  useEffect(() => {
    const sc = scene;
    if (!sc) return;
    if (active) {
      clock.current.resume();
      startWatch.current.resume();
      if (!silent) narration.current?.play();
      // Picture motion + progress: from where it is now to the end of the scene.
      const left = Math.max(0, 1 - progress.get()) * sc.duration_ms;
      progress.set(withTiming(1, { duration: left, easing: Easing.linear }));
    } else {
      clock.current.pause();
      startWatch.current.pause();
      narration.current?.pause();
      cancelAnimation(progress);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state.run]);

  // --- Keep awake + shared-device auto-lock while playing ------------------------------------
  useEffect(() => {
    if (!active) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    const release = holdAutoLock();
    return () => {
      release();
      try {
        const out: unknown = deactivateKeepAwake(KEEP_AWAKE_TAG);
        if (out && typeof (out as Promise<void>).catch === 'function') {
          (out as Promise<void>).catch(() => undefined);
        }
      } catch {
        // not supported here (some browsers)
      }
    };
  }, [active]);

  // Leaving the app pauses the lesson (and so releases the hold above).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'background' || status === 'inactive') dispatch({ type: 'pause' });
    });
    return () => sub.remove();
  }, []);

  return {
    state,
    scene,
    progress,
    silent,
    play: useCallback(() => dispatch({ type: 'play' }), []),
    pause: useCallback(() => dispatch({ type: 'pause' }), []),
    toggle: useCallback(() => dispatch({ type: 'toggle' }), []),
    next: useCallback(() => dispatch({ type: 'next' }), []),
    prev: useCallback(() => dispatch({ type: 'prev' }), []),
    replay: useCallback(() => dispatch({ type: 'replay' }), []),
  };
}
