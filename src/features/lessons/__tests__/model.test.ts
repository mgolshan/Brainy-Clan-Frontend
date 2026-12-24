import { ApiError } from '@/api/client';
import { SceneClock } from '@/features/lessons/clock';
import {
  captionShown,
  DEFAULT_PACING,
  durationKey,
  holdParts,
  PICTURE_CROSSFADE_MS,
  sceneTotalMs,
  SCENE_HOLD_MS,
  SCENE_LEAD_IN_MS,
  effectiveMotion,
  fallbackRemainingMs,
  initialPlayerState,
  isLessonLocked,
  lessonTapAction,
  lockedLessonFrom,
  MIN_FALLBACK_MS,
  motionFrames,
  parseLesson,
  parseLessonCategory,
  parseLessonDetail,
  parseList,
  parseMemberLessonEntry,
  playerReducer,
  progressPips,
  readingTimeMs,
  resultCopy,
  splitDuration,
  type PlayerState,
} from '@/features/lessons/model';
import { durationText, lessonVisual } from '@/features/lessons/display';
import { learnViewFor } from '@/store/preferences';

const LESSON = {
  id: 7,
  slug: 'brushing-teeth',
  category_id: 1,
  title: 'Why we brush our teeth',
  summary: 'Germs, sugar and a two-minute habit.',
  duration_seconds: 95,
  thumbnail_url: 'https://cdn.example.com/lessons/a/thumb-1a2b3c.webp',
  question_count: 3,
  is_locked: false,
  completed: true,
  best_score: 2,
};

describe('parsing (API.md "Lessons")', () => {
  it('reads a LessonCategory as in the contract', () => {
    expect(
      parseLessonCategory({
        id: 1,
        slug: 'health-body',
        name: 'Health & body',
        icon: 'heart',
        sort: 1,
        lesson_count: 5,
        completed_count: 2,
        is_locked: false,
      }),
    ).toEqual({
      id: 1,
      slug: 'health-body',
      name: 'Health & body',
      icon: 'heart',
      sort: 1,
      lesson_count: 5,
      completed_count: 2,
      is_locked: false,
    });
  });

  it('drops malformed categories and clamps counts', () => {
    expect(parseLessonCategory({ id: 'x', name: 'A' })).toBeNull();
    expect(parseLessonCategory(null)).toBeNull();
    const c = parseLessonCategory({ id: 2, name: 'Space', lesson_count: 2, completed_count: 9 });
    expect(c).toMatchObject({ lesson_count: 2, completed_count: 2, is_locked: false, icon: null });
  });

  it('reads a Lesson list item', () => {
    expect(parseLesson(LESSON)).toEqual(LESSON);
    expect(parseLesson({ ...LESSON, best_score: null, thumbnail_url: null })).toMatchObject({
      best_score: null,
      thumbnail_url: null,
    });
    expect(parseLesson({ id: 3 })).toBeNull();
  });

  it('reads a lesson detail: scenes sorted, unknown motion → still, missing timing estimated', () => {
    const detail = parseLessonDetail({
      lesson: LESSON,
      scenes: [
        {
          position: 2,
          image_url: 'https://cdn/s2.webp',
          image_alt: 'Germs',
          caption: 'Tiny germs love sugar.',
          audio_url: null,
          duration_ms: 0,
          motion: 'spin',
        },
        {
          position: 1,
          image_url: 'https://cdn/s1.webp',
          image_alt: 'A child holding a toothbrush',
          caption: 'This is Sam…',
          audio_url: 'https://cdn/s1-fr.mp3',
          duration_ms: 8400,
          motion: 'zoom_in',
        },
        { position: 3, image_url: null, caption: '   ' },
      ],
    });
    expect(detail?.scenes.map((s) => s.position)).toEqual([1, 2]);
    expect(detail?.scenes[0]).toMatchObject({ duration_ms: 8400, motion: 'zoom_in' });
    expect(detail?.scenes[1].motion).toBe('still');
    expect(detail?.scenes[1].duration_ms).toBe(readingTimeMs('Tiny germs love sugar.'));
  });

  it('a locked detail has no scenes; a missing lesson is malformed', () => {
    expect(parseLessonDetail({ lesson: { ...LESSON, is_locked: true } })?.scenes).toEqual([]);
    expect(parseLessonDetail({ scenes: [] })).toBeNull();
  });

  it('reads the family view entries', () => {
    expect(
      parseMemberLessonEntry({
        lesson: LESSON,
        completed_at: '2026-12-22T10:00:00Z',
        best_score: 2,
        question_count: 3,
      }),
    ).toEqual({
      lesson: LESSON,
      completed_at: '2026-12-22T10:00:00Z',
      best_score: 2,
      question_count: 3,
    });
    expect(parseList([{ lesson: LESSON }, { nope: true }, 4], parseMemberLessonEntry)).toHaveLength(
      1,
    );
    expect(parseList(null, parseLesson)).toEqual([]);
  });
});

describe('locking', () => {
  it('403 lesson_locked carries the lesson for the upgrade hint', () => {
    const error = new ApiError(403, 'Locked', 'lesson_locked', {
      message: 'Locked',
      code: 'lesson_locked',
      lesson: { ...LESSON, is_locked: true },
    });
    expect(isLessonLocked(error)).toBe(true);
    expect(lockedLessonFrom(error)).toMatchObject({ id: 7, is_locked: true });
    expect(isLessonLocked(new ApiError(403, 'No', 'forbidden'))).toBe(false);
    expect(lockedLessonFrom(new Error('x'))).toBeNull();
    // Also a body that wraps the lesson in `data`.
    expect(
      lockedLessonFrom(new ApiError(403, 'L', 'lesson_locked', { data: { lesson: LESSON } })),
    ).toMatchObject({ id: 7 });
  });

  it('a locked lesson or category shows the note instead of opening', () => {
    expect(lessonTapAction({ is_locked: true })).toBe('locked');
    expect(lessonTapAction({ is_locked: false })).toBe('open');
  });
});

describe('display', () => {
  it('splits durations into "1 min 35 s", "2 min", "45 s"', () => {
    expect(splitDuration(95)).toEqual({ minutes: 1, seconds: 35 });
    expect(durationKey(95)).toBe('minSec');
    expect(durationKey(120)).toBe('min');
    expect(durationKey(45)).toBe('sec');
    const t = ((key: string, v: Record<string, number>) =>
      `${key}:${v.minutes}:${v.seconds}`) as never;
    expect(durationText(t, 95)).toBe('lessons.duration.minSec:1:35');
  });

  it('progress pips up to 8 lessons, else a bar', () => {
    expect(progressPips({ lesson_count: 5, completed_count: 2 })).toEqual({
      total: 5,
      done: 2,
      pips: true,
    });
    expect(progressPips({ lesson_count: 12, completed_count: 3 }).pips).toBe(false);
  });

  it('maps icon keys, unknown → generic', () => {
    expect(lessonVisual('heart').icon).toBe('heart-outline');
    expect(lessonVisual('dragon').icon).toBe('film-outline');
    expect(lessonVisual(null).icon).toBe('film-outline');
  });
});

describe('motion', () => {
  it('reduced motion always draws still', () => {
    expect(effectiveMotion('zoom_in', true)).toBe('still');
    expect(effectiveMotion('pan_left', false)).toBe('pan_left');
    expect(motionFrames('still')).toEqual({ from: { scale: 1, x: 0 }, to: { scale: 1, x: 0 } });
    expect(motionFrames('zoom_in').to.scale).toBeGreaterThan(1);
    expect(motionFrames('pan_left').to.x).toBeLessThan(motionFrames('pan_left').from.x);
  });
});

describe('player sequencing', () => {
  const run = (state: PlayerState, ...types: Parameters<typeof playerReducer>[1][]) =>
    types.reduce(playerReducer, state);

  it('auto-advances on the current run only and stops after the last scene', () => {
    let s = initialPlayerState(3);
    expect(s).toMatchObject({ index: 0, playing: true, finished: false });
    const stale = s.run;
    s = playerReducer(s, { type: 'sceneEnded', run: s.run });
    expect(s.index).toBe(1);
    // An old timer/clip end is ignored.
    expect(playerReducer(s, { type: 'sceneEnded', run: stale })).toBe(s);
    s = playerReducer(s, { type: 'sceneEnded', run: s.run });
    s = playerReducer(s, { type: 'sceneEnded', run: s.run });
    expect(s).toMatchObject({ index: 2, finished: true, playing: false });
  });

  it('pause blocks auto-advance; play resumes; play after the end restarts', () => {
    let s = run(initialPlayerState(2), { type: 'pause' });
    expect(playerReducer(s, { type: 'sceneEnded', run: s.run })).toBe(s);
    s = run(s, { type: 'toggle' });
    expect(s.playing).toBe(true);
    s = run(s, { type: 'next' }, { type: 'next' });
    expect(s.finished).toBe(true);
    s = run(s, { type: 'play' });
    expect(s).toMatchObject({ index: 0, finished: false, playing: true });
  });

  it('previous restarts the scene (new run) and replay goes to the start', () => {
    let s = run(initialPlayerState(3), { type: 'next' }, { type: 'next' });
    const before = s.run;
    s = run(s, { type: 'prev' });
    expect(s.index).toBe(1);
    expect(s.run).toBe(before + 1);
    s = run(s, { type: 'prev' }, { type: 'prev' });
    expect(s.index).toBe(0);
    s = run(s, { type: 'pause' }, { type: 'next' }, { type: 'replay' });
    expect(s).toMatchObject({ index: 0, playing: true });
  });

  it('a lesson without scenes is finished at once', () => {
    expect(initialPlayerState(0)).toMatchObject({ finished: true, playing: false });
  });

  it('fallback timing after a failed clip keeps the rest of the scene', () => {
    expect(fallbackRemainingMs(8000, 3000)).toBe(5000);
    expect(fallbackRemainingMs(8000, 9000)).toBe(MIN_FALLBACK_MS);
  });
});

describe('SceneClock', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('fires after the running time, keeping the time left across a pause', () => {
    const clock = new SceneClock();
    const done = jest.fn();
    clock.start(5000, done);
    jest.advanceTimersByTime(3000);
    clock.pause();
    jest.advanceTimersByTime(60_000);
    expect(done).not.toHaveBeenCalled();
    expect(clock.left).toBe(2000);
    clock.resume();
    jest.advanceTimersByTime(1999);
    expect(done).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('start replaces the countdown; a paused start waits for resume', () => {
    const clock = new SceneClock();
    const first = jest.fn();
    const second = jest.fn();
    clock.start(1000, first);
    clock.start(4000, second, true);
    jest.advanceTimersByTime(5000);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    clock.resume();
    jest.advanceTimersByTime(4000);
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('result copy', () => {
  it('practice runs say so; first runs show the points', () => {
    expect(resultCopy({ correct: 2, total: 3, points: 2, practice: false })).toEqual({
      title: 'lessons.result.titleGood',
      points: 'earned',
    });
    expect(resultCopy({ correct: 3, total: 3, points: 0, practice: true })).toEqual({
      title: 'lessons.result.titleGreat',
      points: 'practice',
    });
    expect(resultCopy({ correct: 0, total: 3, points: 0, practice: false })).toEqual({
      title: 'lessons.result.titleTry',
      points: 'none',
    });
  });
});

describe('Explore tab side', () => {
  it('is remembered per member, games by default', () => {
    expect(learnViewFor({}, 4)).toBe('games');
    expect(learnViewFor({ '4': 'videos' }, 4)).toBe('videos');
    expect(learnViewFor({ '4': 'videos' }, 5)).toBe('games');
    expect(learnViewFor({ '4': 'videos' }, undefined)).toBe('games');
  });
});

describe('scene pacing', () => {
  it('about a second and a half of quiet between two voices', () => {
    expect(SCENE_LEAD_IN_MS + SCENE_HOLD_MS).toBeGreaterThanOrEqual(1_300);
    expect(SCENE_LEAD_IN_MS + SCENE_HOLD_MS).toBeLessThanOrEqual(1_700);
    // The picture has finished cross-fading before the voice starts.
    expect(PICTURE_CROSSFADE_MS).toBeLessThanOrEqual(SCENE_LEAD_IN_MS);
  });

  it('splits the hold into a quiet part and the caption fade-out', () => {
    expect(holdParts(DEFAULT_PACING)).toEqual({ hold: 600, outro: 300 });
    expect(holdParts({ leadInMs: 0, holdMs: 100, captionFadeMs: 300 })).toEqual({
      hold: 0,
      outro: 100,
    });
    expect(holdParts({ leadInMs: 0, holdMs: -5, captionFadeMs: -1 })).toEqual({
      hold: 0,
      outro: 0,
    });
  });

  it('a scene lasts lead-in + voice + hold; the caption shows during voice and hold', () => {
    expect(sceneTotalMs(4000)).toBe(SCENE_LEAD_IN_MS + 4000 + SCENE_HOLD_MS);
    expect(sceneTotalMs(1000, { leadInMs: 0, holdMs: 0, captionFadeMs: 0 })).toBe(1000);
    expect(captionShown('leadIn')).toBe(false);
    expect(captionShown('voice')).toBe(true);
    expect(captionShown('hold')).toBe(true);
    expect(captionShown('outro')).toBe(false);
  });
});
