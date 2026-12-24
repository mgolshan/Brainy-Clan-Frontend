import type {
  Lesson,
  LessonCategory,
  LessonDetail,
  LessonScene,
  MemberLessonEntry,
  SceneMotion,
} from '@/api/types';
import { ApiError } from '@/api/client';

/**
 * Lessons ("Watch & Learn", API.md contract 2026-12-22): parsing of the API objects and the pure
 * rules of the player (scene order, motion, timing) and the result screen. No React here.
 */

// ---------------------------------------------------------------------------
// Parsing (defensive: a malformed entry is dropped, never crashes a screen)
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const num = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

export const SCENE_MOTIONS: readonly SceneMotion[] = [
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'still',
];

export function parseLessonCategory(raw: unknown): LessonCategory | null {
  if (!isObject(raw) || typeof raw.id !== 'number' || !str(raw.name)) return null;
  const lessonCount = Math.max(0, Math.floor(num(raw.lesson_count)));
  return {
    id: raw.id,
    slug: str(raw.slug) ?? String(raw.id),
    name: raw.name as string,
    icon: str(raw.icon),
    sort: num(raw.sort),
    lesson_count: lessonCount,
    completed_count: Math.min(lessonCount, Math.max(0, Math.floor(num(raw.completed_count)))),
    is_locked: raw.is_locked === true,
  };
}

export function parseLesson(raw: unknown): Lesson | null {
  if (!isObject(raw) || typeof raw.id !== 'number' || !str(raw.title)) return null;
  return {
    id: raw.id,
    slug: str(raw.slug) ?? String(raw.id),
    category_id: num(raw.category_id),
    title: raw.title as string,
    summary: str(raw.summary),
    duration_seconds: Math.max(0, Math.round(num(raw.duration_seconds))),
    thumbnail_url: str(raw.thumbnail_url),
    question_count: Math.max(0, Math.floor(num(raw.question_count))),
    is_locked: raw.is_locked === true,
    completed: raw.completed === true,
    best_score: typeof raw.best_score === 'number' ? raw.best_score : null,
  };
}

/** Reading time for a caption when the server sends no usable `duration_ms`. */
export function readingTimeMs(caption: string): number {
  const words = caption.trim().split(/\s+/).filter(Boolean).length;
  // ~2.5 words per second (a child reading aloud), plus a short pause; 3 s minimum.
  return Math.max(3_000, Math.round((words / 2.5) * 1000) + 1_200);
}

export function parseScene(raw: unknown): LessonScene | null {
  if (!isObject(raw)) return null;
  const caption = typeof raw.caption === 'string' ? raw.caption : '';
  const image = str(raw.image_url);
  if (!caption.trim() && !image) return null;
  const duration = num(raw.duration_ms, 0);
  return {
    position: num(raw.position),
    image_url: image,
    image_alt: str(raw.image_alt),
    caption,
    audio_url: str(raw.audio_url),
    duration_ms: duration >= 500 ? duration : readingTimeMs(caption),
    motion: SCENE_MOTIONS.includes(raw.motion as SceneMotion)
      ? (raw.motion as SceneMotion)
      : 'still',
  };
}

export function parseLessonDetail(raw: unknown): LessonDetail | null {
  if (!isObject(raw)) return null;
  const lesson = parseLesson(raw.lesson);
  if (!lesson) return null;
  const scenes = (Array.isArray(raw.scenes) ? raw.scenes : [])
    .map(parseScene)
    .filter((s): s is LessonScene => s !== null)
    .sort((a, b) => a.position - b.position);
  return { lesson, scenes };
}

export function parseMemberLessonEntry(raw: unknown): MemberLessonEntry | null {
  if (!isObject(raw)) return null;
  const lesson = parseLesson(raw.lesson);
  if (!lesson) return null;
  return {
    lesson,
    completed_at: typeof raw.completed_at === 'string' ? raw.completed_at : '',
    best_score: num(raw.best_score, lesson.best_score ?? 0),
    question_count: num(raw.question_count, lesson.question_count),
  };
}

/** Parse a list, dropping malformed entries. */
export function parseList<T>(raw: unknown, parse: (item: unknown) => T | null): T[] {
  return (Array.isArray(raw) ? raw : []).map(parse).filter((x): x is T => x !== null);
}

/** 403 `lesson_locked`: the body carries the lesson (without scenes) for the upgrade hint. */
export function isLessonLocked(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === 'lesson_locked';
}

export function lockedLessonFrom(error: unknown): Lesson | null {
  if (!isLessonLocked(error) || !isObject(error.body)) return null;
  const body = error.body;
  return parseLesson(body.lesson ?? (isObject(body.data) ? body.data.lesson : undefined));
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

/** `95` → `{ minutes: 1, seconds: 35 }` for "1 min 35 s". */
export function splitDuration(totalSeconds: number): { minutes: number; seconds: number } {
  const total = Math.max(0, Math.round(totalSeconds));
  return { minutes: Math.floor(total / 60), seconds: total % 60 };
}

/** Which duration string to use: `minSec` ("1 min 35 s"), `min` ("2 min") or `sec` ("45 s"). */
export function durationKey(totalSeconds: number): 'minSec' | 'min' | 'sec' {
  const { minutes, seconds } = splitDuration(totalSeconds);
  if (minutes === 0) return 'sec';
  return seconds === 0 ? 'min' : 'minSec';
}

/** The category's progress meter: one pip per lesson up to `max`, else a bar. */
export function progressPips(category: Pick<LessonCategory, 'lesson_count' | 'completed_count'>) {
  return {
    total: category.lesson_count,
    done: Math.min(category.completed_count, category.lesson_count),
    pips: category.lesson_count > 0 && category.lesson_count <= 8,
  };
}

/** What a tap on a lesson card does: open it, or show the paid-plan note. */
export function lessonTapAction(lesson: Pick<Lesson, 'is_locked'>): 'open' | 'locked' {
  return lesson.is_locked ? 'locked' : 'open';
}

// ---------------------------------------------------------------------------
// Player rules
// ---------------------------------------------------------------------------

/** The motion actually drawn: reduced motion always gets `still`. */
export function effectiveMotion(motion: SceneMotion, reducedMotion: boolean): SceneMotion {
  return reducedMotion ? 'still' : SCENE_MOTIONS.includes(motion) ? motion : 'still';
}

/** Ken Burns start → end transform for a motion (scale, translateX as a fraction of width). */
export function motionFrames(motion: SceneMotion): {
  from: { scale: number; x: number };
  to: { scale: number; x: number };
} {
  switch (motion) {
    case 'zoom_in':
      return { from: { scale: 1, x: 0 }, to: { scale: 1.12, x: 0 } };
    case 'zoom_out':
      return { from: { scale: 1.12, x: 0 }, to: { scale: 1, x: 0 } };
    case 'pan_left':
      // The picture drifts left: the view moves toward its right side.
      return { from: { scale: 1.1, x: 0.04 }, to: { scale: 1.1, x: -0.04 } };
    case 'pan_right':
      return { from: { scale: 1.1, x: -0.04 }, to: { scale: 1.1, x: 0.04 } };
    default:
      return { from: { scale: 1, x: 0 }, to: { scale: 1, x: 0 } };
  }
}

/**
 * Narration that never reports its end (stalled stream, a lost event) still moves on: after the
 * scene's `duration_ms` plus this much.
 */
export const AUDIO_GRACE_MS = 6_000;

/** After an audio failure the caption stays at least this long. */
export const MIN_FALLBACK_MS = 1_500;

/** Time left for the caption after the clip failed `elapsedMs` into the scene. */
export function fallbackRemainingMs(durationMs: number, elapsedMs: number): number {
  return Math.max(MIN_FALLBACK_MS, durationMs - Math.max(0, elapsedMs));
}

// --- Pacing: breathing room between scenes -----------------------------------------------------
//
// The server's clips are trimmed tight, so the player adds the pauses: a scene appears, stays
// quiet for the lead-in, the narration (or `duration_ms` without it) plays, then the scene holds
// before the next one — about a second and a half of quiet between two voices.

/** Quiet time after a scene appears, before its narration starts. */
export const SCENE_LEAD_IN_MS = 500;
/** Quiet time after the narration ends, before the next scene (or the questions). */
export const SCENE_HOLD_MS = 900;
/** The caption fades in with the voice and out over the last part of the hold. */
export const CAPTION_FADE_MS = 300;
/** Cross-fade between two scene pictures (none with reduced motion). */
export const PICTURE_CROSSFADE_MS = 400;

/**
 * Where a scene is: `leadIn` (quiet, no caption) → `voice` (narration or `duration_ms`, caption
 * shown) → `hold` (quiet, caption still shown) → `outro` (caption fading out) → next scene.
 */
export type ScenePhase = 'leadIn' | 'voice' | 'hold' | 'outro';

export interface ScenePacing {
  leadInMs: number;
  holdMs: number;
  captionFadeMs: number;
}

export const DEFAULT_PACING: ScenePacing = {
  leadInMs: SCENE_LEAD_IN_MS,
  holdMs: SCENE_HOLD_MS,
  captionFadeMs: CAPTION_FADE_MS,
};

/** The hold split in two: quiet with the caption (`hold`), then the caption fading (`outro`). */
export function holdParts(pacing: ScenePacing): { hold: number; outro: number } {
  const total = Math.max(0, pacing.holdMs);
  const outro = Math.min(total, Math.max(0, pacing.captionFadeMs));
  return { hold: total - outro, outro };
}

/** Whole time of a scene whose voice part lasts `voiceMs`. */
export function sceneTotalMs(voiceMs: number, pacing: ScenePacing = DEFAULT_PACING): number {
  return Math.max(0, pacing.leadInMs) + Math.max(0, voiceMs) + Math.max(0, pacing.holdMs);
}

/** The caption is on screen while the voice plays and through the hold. */
export function captionShown(phase: ScenePhase): boolean {
  return phase === 'voice' || phase === 'hold';
}

export interface PlayerState {
  /** Scene on screen (0-based). */
  index: number;
  count: number;
  playing: boolean;
  /** The last scene ended (questions next). */
  finished: boolean;
  /** Bumped every time a scene (re)starts, so timers and clips restart for the same index. */
  run: number;
}

export type PlayerAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'replay' }
  /** The clip or the timer of run `run` ended: auto-advance (ignored for an older run). */
  | { type: 'sceneEnded'; run: number };

export function initialPlayerState(count: number, autoplay = true): PlayerState {
  return { index: 0, count, playing: autoplay && count > 0, finished: count === 0, run: 1 };
}

function advance(state: PlayerState): PlayerState {
  if (state.index + 1 < state.count) {
    return { ...state, index: state.index + 1, run: state.run + 1 };
  }
  // Last scene done: stop here (never autoplays into another lesson).
  return { ...state, playing: false, finished: true };
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'play':
      if (state.count === 0) return state;
      return state.finished
        ? { ...state, index: 0, finished: false, playing: true, run: state.run + 1 }
        : { ...state, playing: true };
    case 'pause':
      return state.playing ? { ...state, playing: false } : state;
    case 'toggle':
      return playerReducer(state, { type: state.playing ? 'pause' : 'play' });
    case 'next':
      return state.finished ? state : advance(state);
    case 'prev':
      if (state.count === 0) return state;
      return {
        ...state,
        index: state.finished ? state.count - 1 : Math.max(0, state.index - 1),
        finished: false,
        run: state.run + 1,
      };
    case 'replay':
      if (state.count === 0) return state;
      return { ...state, index: 0, finished: false, playing: true, run: state.run + 1 };
    case 'sceneEnded':
      if (action.run !== state.run || !state.playing || state.finished) return state;
      return advance(state);
    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Result screen
// ---------------------------------------------------------------------------

export interface LessonScore {
  correct: number;
  total: number;
  points: number;
  practice: boolean;
}

/** Headline and points line for the result screen. */
export function resultCopy(score: LessonScore): {
  title: 'lessons.result.titleGreat' | 'lessons.result.titleGood' | 'lessons.result.titleTry';
  points: 'practice' | 'earned' | 'none';
} {
  const ratio = score.total > 0 ? score.correct / score.total : 0;
  const title =
    ratio >= 1
      ? 'lessons.result.titleGreat'
      : ratio >= 0.5
        ? 'lessons.result.titleGood'
        : 'lessons.result.titleTry';
  const points = score.practice ? 'practice' : score.points > 0 ? 'earned' : 'none';
  return { title, points };
}
