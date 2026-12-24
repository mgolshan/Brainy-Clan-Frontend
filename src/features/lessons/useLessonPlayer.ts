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
  DEFAULT_PACING,
  captionShown,
  fallbackRemainingMs,
  holdParts,
  initialPlayerState,
  playerReducer,
  sceneTotalMs,
  type PlayerState,
  type ScenePacing,
  type ScenePhase,
} from '@/features/lessons/model';
import { createNarration, prefetchScene, type Narration } from '@/features/lessons/narration';
import { holdAutoLock } from '@/features/sharedDevice/autoLock';

export const KEEP_AWAKE_TAG = 'brainyclan-lesson';

/** A clip that hasn't started this long after its voice part began counts as failed. */
export const AUDIO_START_TIMEOUT_MS = 5_000;

export interface LessonPlayer {
  state: PlayerState;
  scene: LessonScene | undefined;
  /**
   * 0 → 1 over the whole current scene, pauses included (drives the pan/zoom and the progress
   * segment).
   */
  progress: SharedValue<number>;
  /** Where the current scene is (lead-in, voice, hold, outro). */
  phase: ScenePhase;
  /** The caption is shown now (fades in with the voice, out before the next scene). */
  captionVisible: boolean;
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
 * Plays a lesson's scenes like a video (API.md "Lessons"). Each scene: a quiet lead-in
 * (`SCENE_LEAD_IN_MS`), the narration with expo-audio — or `duration_ms` when the scene has no
 * clip or the clip fails —, then a quiet hold (`SCENE_HOLD_MS`) before auto-advancing, so two
 * voices never run into each other. Pause/resume keeps the time left in whichever part the scene
 * is; previous/next/replay start a scene at once (skipping what is left of the hold); the next
 * scene's picture and clip are prefetched. Stops after the last scene's hold (`finished`), never
 * into another lesson.
 *
 * While it plays: the screen stays awake and a shared device does not auto-lock (`holdAutoLock`;
 * watching has no touches). Pausing, finishing, the app going to the background or leaving the
 * screen release both, and the idle clock starts again from then.
 */
export function useLessonPlayer(
  scenes: LessonScene[],
  options: {
    autoplay?: boolean;
    narration?: () => Narration;
    /** Tests/dev: other pauses than the defaults. */
    pacing?: Partial<ScenePacing>;
  } = {},
): LessonPlayer {
  const [state, dispatch] = useReducer(playerReducer, scenes.length, (count) =>
    initialPlayerState(count, options.autoplay ?? true),
  );
  const progress = useSharedValue(0);
  const [failedRun, setFailedRun] = useState<number | null>(null);
  const [phaseOf, setPhaseOf] = useState<{ run: number; phase: ScenePhase }>({
    run: state.run,
    phase: 'leadIn',
  });
  const phase: ScenePhase = phaseOf.run === state.run ? phaseOf.phase : 'leadIn';
  const scene = scenes[state.index];
  const audioUrl = scene?.audio_url ?? null;
  const silent = !audioUrl || failedRun === state.run;

  const pacing = useRef<ScenePacing>({ ...DEFAULT_PACING, ...options.pacing });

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

  /** Runs the current part of the scene (lead-in, voice safety net or timer, hold, outro). */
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

  /**
   * The current scene's part, read by the callbacks: `phase`, and how its voice part is timed
   * (`audio`: the clip, with `clock` as a `duration_ms + AUDIO_GRACE_MS` safety net; `timer`:
   * `clock` alone — no clip, or it failed).
   */
  const part = useRef<{ phase: ScenePhase; voice: 'audio' | 'timer' }>({
    phase: 'leadIn',
    voice: 'timer',
  });

  const playingRef = useRef(state.playing);
  // Before the scene effect below (effects run in order), so it sees this render's value.
  useEffect(() => {
    playingRef.current = state.playing && !state.finished;
  });

  /**
   * Picture motion + progress: from where it is now to the end of the scene, at one steady rate
   * over the whole scene (lead-in + `duration_ms` + hold). Started when the scene starts and on
   * resume only — never re-timed when the voice starts or ends, so the pan/zoom runs once,
   * smoothly, from the scene's first frame to its last.
   */
  const animateProgress = useCallback(
    (sc: LessonScene) => {
      if (!playingRef.current) return;
      const total = sceneTotalMs(sc.duration_ms, pacing.current);
      const left = Math.max(0, 1 - progress.get()) * total;
      progress.set(withTiming(1, { duration: left, easing: Easing.linear }));
    },
    [progress],
  );

  // --- Scene (re)start: new run -------------------------------------------------------------
  useEffect(() => {
    const run = state.run;
    const sc = scenes[state.index];
    clock.current.cancel();
    startWatch.current.cancel();
    cancelAnimation(progress);
    progress.set(0);
    part.current = { phase: 'leadIn', voice: sc?.audio_url ? 'audio' : 'timer' };
    if (!sc || state.finished) {
      narration.current?.stop();
      return;
    }
    const stale = () => live.current.state.run !== run;
    const enter = (next: ScenePhase) => {
      part.current.phase = next;
      setPhaseOf({ run, phase: next });
    };
    const paused = () => !playingRef.current;
    const { hold, outro } = holdParts(pacing.current);

    const ended = () => dispatch({ type: 'sceneEnded', run });
    const startOutro = () => {
      if (stale()) return;
      enter('outro');
      clock.current.start(outro, ended, paused());
    };
    const startHold = () => {
      if (stale() || part.current.phase !== 'voice') return;
      startWatch.current.cancel();
      enter('hold');
      clock.current.start(hold, startOutro, paused());
    };
    const fail = () => {
      if (stale() || part.current.voice !== 'audio') return;
      setFailedRun(run);
      narration.current?.stop();
      startWatch.current.cancel();
      part.current.voice = 'timer';
      if (part.current.phase !== 'voice') return; // failed during the lead-in: timed from the start
      // The caption stays for what is left of the scene's time (the safety clock runs
      // `duration_ms + AUDIO_GRACE_MS`, so its time left tells how long the voice has run).
      const elapsed = sc.duration_ms + AUDIO_GRACE_MS - clock.current.left;
      clock.current.start(fallbackRemainingMs(sc.duration_ms, elapsed), startHold, paused());
    };
    const startVoice = () => {
      if (stale()) return;
      enter('voice');
      if (part.current.voice === 'audio') {
        // Safety net: a clip that never reports its end still moves on.
        clock.current.start(sc.duration_ms + AUDIO_GRACE_MS, startHold, paused());
        startWatch.current.start(AUDIO_START_TIMEOUT_MS, fail, paused());
        if (!paused()) narration.current?.play();
      } else {
        clock.current.start(sc.duration_ms, startHold, paused());
      }
    };

    let unsubscribe: (() => void) | undefined;
    if (sc.audio_url) {
      const n = getNarration();
      unsubscribe = n.subscribe((event) => {
        if (stale()) return;
        if (event === 'ended') startHold();
        else if (event === 'error') fail();
        else startWatch.current.cancel();
      });
      // Loaded now (quietly), started when the lead-in is over.
      n.load(sc.audio_url, false);
    } else {
      narration.current?.stop();
    }
    clock.current.start(pacing.current.leadInMs, startVoice, paused());
    // Prefetch the next scene while this one plays.
    const upcoming = scenes[state.index + 1];
    if (upcoming) prefetchScene(upcoming);
    return unsubscribe;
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
      if (part.current.phase === 'voice' && part.current.voice === 'audio') {
        narration.current?.play();
      }
      animateProgress(sc);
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
    phase,
    captionVisible: !state.finished && captionShown(phase),
    silent,
    play: useCallback(() => dispatch({ type: 'play' }), []),
    pause: useCallback(() => dispatch({ type: 'pause' }), []),
    toggle: useCallback(() => dispatch({ type: 'toggle' }), []),
    next: useCallback(() => dispatch({ type: 'next' }), []),
    prev: useCallback(() => dispatch({ type: 'prev' }), []),
    replay: useCallback(() => dispatch({ type: 'replay' }), []),
  };
}
