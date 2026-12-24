import { useEffect } from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { LessonScene } from '@/api/types';
import type { Narration, NarrationEvent } from '@/features/lessons/narration';
import {
  AUDIO_START_TIMEOUT_MS,
  KEEP_AWAKE_TAG,
  useLessonPlayer,
  type LessonPlayer,
} from '@/features/lessons/useLessonPlayer';
import {
  AUDIO_GRACE_MS,
  CAPTION_FADE_MS,
  SCENE_HOLD_MS,
  SCENE_LEAD_IN_MS,
} from '@/features/lessons/model';
import { isAutoLockHeld, lastActivityAt } from '@/features/sharedDevice/autoLock';

const mockWithTiming = jest.fn();
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<Record<string, unknown>>('react-native-reanimated/mock');
  return {
    ...actual,
    withTiming: (to: number, config?: { duration?: number }) => {
      mockWithTiming(to, config?.duration);
      return to;
    },
  };
});
const mockActivate = jest.fn((_tag?: string) => Promise.resolve());
const mockDeactivate = jest.fn((_tag?: string) => Promise.resolve());
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: (tag?: string) => mockActivate(tag),
  deactivateKeepAwake: (tag?: string) => mockDeactivate(tag),
}));
const mockPreload = jest.fn();
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
  preload: (source: unknown) => mockPreload(source),
}));
const mockPrefetch = jest.fn((_url: string) => Promise.resolve(true));
jest.mock('expo-image', () => ({
  Image: Object.assign(() => null, { prefetch: (url: string) => mockPrefetch(url) }),
}));

/** A narration that only records what the player asks for; the test emits its events. */
function fakeNarration() {
  const listeners = new Set<(e: NarrationEvent) => void>();
  const calls: string[] = [];
  const narration: Narration = {
    load: (uri, autoplay) => calls.push(`load ${uri} ${autoplay ? 'play' : 'paused'}`),
    play: () => calls.push('play'),
    pause: () => calls.push('pause'),
    stop: () => calls.push('stop'),
    release: () => calls.push('release'),
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  return {
    narration,
    calls,
    emit: (e: NarrationEvent) => act(() => listeners.forEach((l) => l(e))),
  };
}

const scene = (position: number, over: Partial<LessonScene> = {}): LessonScene => ({
  position,
  image_url: `https://cdn.example.com/s${position}.webp`,
  image_alt: null,
  caption: `Caption ${position}`,
  audio_url: null,
  duration_ms: 4000,
  motion: 'zoom_in',
  ...over,
});

let player: LessonPlayer;
let tree: ReactTestRenderer | null = null;

function Harness({ scenes, narration }: { scenes: LessonScene[]; narration: Narration }) {
  const p = useLessonPlayer(scenes, { narration: () => narration });
  useEffect(() => {
    player = p;
  });
  return null;
}

function mount(scenes: LessonScene[], narration = fakeNarration()) {
  act(() => {
    tree = create(<Harness scenes={scenes} narration={narration.narration} />);
  });
  return narration;
}

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockActivate.mockClear();
  mockDeactivate.mockClear();
  mockPreload.mockClear();
  mockPrefetch.mockClear();
  mockWithTiming.mockClear();
});

afterEach(() => {
  if (tree) act(() => tree!.unmount());
  tree = null;
  jest.useRealTimers();
});

const LEAD = SCENE_LEAD_IN_MS;
const HOLD = SCENE_HOLD_MS;

describe('useLessonPlayer: sequencing', () => {
  it('scenes without narration: lead-in, duration_ms, hold; stops after the last hold', () => {
    mount([scene(1), scene(2, { duration_ms: 2500 })]);
    expect(player.state).toMatchObject({ index: 0, playing: true });
    expect(player.silent).toBe(true);
    expect(player.phase).toBe('leadIn');
    expect(player.captionVisible).toBe(false);
    advance(LEAD);
    expect(player.phase).toBe('voice');
    expect(player.captionVisible).toBe(true);
    advance(4000);
    expect(player.phase).toBe('hold');
    expect(player.captionVisible).toBe(true);
    advance(HOLD - CAPTION_FADE_MS);
    // The caption fades out before the scene changes.
    expect(player.phase).toBe('outro');
    expect(player.captionVisible).toBe(false);
    advance(CAPTION_FADE_MS - 1);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
    expect(player.phase).toBe('leadIn');
    advance(LEAD + 2500 + HOLD - 1);
    expect(player.state.finished).toBe(false);
    advance(1);
    expect(player.state).toMatchObject({ index: 1, finished: true, playing: false });
    expect(player.captionVisible).toBe(false);
    // No autoplay into anything else.
    advance(60_000);
    expect(player.state.finished).toBe(true);
  });

  it('a clip loads quietly, starts after the lead-in, and the scene holds after it ends', () => {
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/a1.mp3', duration_ms: 8000 }),
      scene(2, { audio_url: 'https://cdn.example.com/a2.mp3' }),
    ]);
    expect(n.calls).toEqual(['load https://cdn.example.com/a1.mp3 paused']);
    expect(player.silent).toBe(false);
    expect(mockPrefetch).toHaveBeenCalledWith('https://cdn.example.com/s2.webp');
    expect(mockPreload).toHaveBeenCalledWith({ uri: 'https://cdn.example.com/a2.mp3' });
    advance(LEAD - 1);
    expect(n.calls).not.toContain('play');
    advance(1);
    expect(n.calls).toContain('play');
    n.emit('started');
    advance(2000);
    n.emit('ended');
    // Not straight to the next voice: the scene holds first.
    expect(player.state.index).toBe(0);
    expect(player.phase).toBe('hold');
    advance(HOLD - 1);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
    expect(n.calls).toContain('load https://cdn.example.com/a2.mp3 paused');
    expect(n.calls.filter((c) => c === 'play')).toHaveLength(1);
    advance(LEAD);
    expect(n.calls.filter((c) => c === 'play')).toHaveLength(2);
  });

  it('a failing clip falls back to the caption for the rest of duration_ms, then holds', () => {
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/bad.mp3', duration_ms: 6000 }),
      scene(2),
    ]);
    advance(LEAD + 1000);
    n.emit('error');
    expect(player.silent).toBe(true);
    expect(n.calls).toContain('stop');
    advance(5000 + HOLD - 1);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
  });

  it('a clip failing during the lead-in is timed by duration_ms with the same pauses', () => {
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/bad.mp3', duration_ms: 3000 }),
      scene(2),
    ]);
    advance(100);
    n.emit('error');
    expect(player.silent).toBe(true);
    advance(LEAD - 100);
    expect(player.phase).toBe('voice');
    expect(n.calls).not.toContain('play');
    advance(3000 + HOLD - 1);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
  });

  it('a clip that never starts counts as failed; a clip that never ends still moves on', () => {
    mount([
      scene(1, { audio_url: 'https://cdn.example.com/slow.mp3', duration_ms: 9000 }),
      scene(2),
    ]);
    advance(LEAD + AUDIO_START_TIMEOUT_MS);
    expect(player.silent).toBe(true);
    advance(9000 - AUDIO_START_TIMEOUT_MS + HOLD);
    expect(player.state.index).toBe(1);

    if (tree) act(() => tree!.unmount());
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/x.mp3', duration_ms: 3000 }),
      scene(2),
    ]);
    advance(LEAD);
    n.emit('started');
    advance(3000 + AUDIO_GRACE_MS + HOLD - 1);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
  });

  it('pause keeps the time left in every part; next/previous work while paused', () => {
    const n = mount([scene(1), scene(2), scene(3)]);
    // Paused in the lead-in.
    advance(200);
    act(() => player.pause());
    advance(30_000);
    expect(player.state).toMatchObject({ index: 0, playing: false });
    expect(player.phase).toBe('leadIn');
    act(() => player.toggle());
    advance(LEAD - 200);
    expect(player.phase).toBe('voice');
    advance(1000);
    // Paused in the voice part.
    act(() => player.pause());
    advance(30_000);
    act(() => player.play());
    advance(3000);
    expect(player.phase).toBe('hold');
    // Paused in the hold.
    advance(100);
    act(() => player.pause());
    advance(30_000);
    expect(player.state.index).toBe(0);
    act(() => player.play());
    advance(HOLD - 101);
    expect(player.state.index).toBe(0);
    advance(1);
    expect(player.state.index).toBe(1);
    act(() => player.pause());
    act(() => player.next());
    expect(player.state).toMatchObject({ index: 2, playing: false });
    advance(30_000);
    expect(player.state.index).toBe(2);
    act(() => player.prev());
    expect(player.state.index).toBe(1);
    act(() => player.replay());
    expect(player.state).toMatchObject({ index: 0, playing: true });
    expect(n.calls).not.toContain('release');
  });

  it('next/previous during the hold skip the rest of the pause at once', () => {
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/a1.mp3' }),
      scene(2, { audio_url: 'https://cdn.example.com/a2.mp3' }),
    ]);
    advance(LEAD);
    n.emit('started');
    n.emit('ended');
    expect(player.phase).toBe('hold');
    act(() => player.next());
    expect(player.state.index).toBe(1);
    expect(player.phase).toBe('leadIn');
    // The old scene's hold never fires into the new one.
    advance(HOLD);
    expect(player.state.index).toBe(1);
    advance(LEAD);
    n.emit('ended');
    act(() => player.prev());
    expect(player.state).toMatchObject({ index: 0, finished: false });
    // An `ended` that arrives during a lead-in (a late event) is ignored.
    n.emit('ended');
    expect(player.phase).toBe('leadIn');
    advance(LEAD);
    expect(player.phase).toBe('voice');
    advance(HOLD);
    expect(player.state.index).toBe(0);
  });

  it('the pan/zoom is timed once over the whole scene, never re-timed by the voice', () => {
    const n = mount([
      scene(1, { audio_url: 'https://cdn.example.com/a1.mp3', duration_ms: 3000 }),
      scene(2),
    ]);
    expect(mockWithTiming.mock.calls).toEqual([[1, LEAD + 3000 + HOLD]]);
    advance(LEAD);
    n.emit('started');
    advance(1000);
    n.emit('ended');
    advance(HOLD - 1);
    expect(player.phase).toBe('outro');
    expect(mockWithTiming).toHaveBeenCalledTimes(1);
    advance(1);
    // Next scene: one new animation for it.
    expect(mockWithTiming).toHaveBeenCalledTimes(2);
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, LEAD + 4000 + HOLD);
  });

  it('pacing can be changed (tests/dev) and the last scene still goes to the questions', () => {
    act(() => {
      tree = create(<PacedHarness scenes={[scene(1, { duration_ms: 1000 })]} />);
    });
    advance(1000);
    expect(player.state.finished).toBe(false);
    advance(50);
    expect(player.state.finished).toBe(true);
  });
});

function PacedHarness({ scenes }: { scenes: LessonScene[] }) {
  const p = useLessonPlayer(scenes, {
    narration: () => fakeNarration().narration,
    pacing: { leadInMs: 0, holdMs: 50, captionFadeMs: 20 },
  });
  useEffect(() => {
    player = p;
  });
  return null;
}

describe('useLessonPlayer: keep awake and shared-device auto-lock', () => {
  it('holds the auto-lock and keeps the screen awake only while playing', () => {
    mount([scene(1), scene(2)]);
    expect(isAutoLockHeld()).toBe(true);
    expect(mockActivate).toHaveBeenCalledWith(KEEP_AWAKE_TAG);

    advance(LEAD + 4000 + HOLD);
    const beforePause = Date.now();
    act(() => player.pause());
    // Paused: the idle clock starts again from now, so the device can lock after pausing.
    expect(isAutoLockHeld()).toBe(false);
    expect(mockDeactivate).toHaveBeenCalledWith(KEEP_AWAKE_TAG);
    expect(lastActivityAt()).toBeGreaterThanOrEqual(beforePause);

    act(() => player.play());
    expect(isAutoLockHeld()).toBe(true);
    advance(LEAD + 4000 + HOLD);
    // Finished: released.
    expect(player.state.finished).toBe(true);
    expect(isAutoLockHeld()).toBe(false);
  });

  it('leaving the screen or the app releases it', () => {
    const listeners: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      l: (s: string) => void,
    ) => {
      listeners.push(l);
      return { remove: () => undefined };
    }) as never);
    const n = mount([scene(1, { audio_url: 'https://cdn.example.com/a1.mp3' }), scene(2)]);
    expect(isAutoLockHeld()).toBe(true);
    act(() => listeners.forEach((l) => l('background')));
    expect(n.calls).toContain('pause');
    expect(player.state.playing).toBe(false);
    expect(isAutoLockHeld()).toBe(false);
    act(() => player.play());
    expect(isAutoLockHeld()).toBe(true);
    act(() => tree!.unmount());
    tree = null;
    expect(isAutoLockHeld()).toBe(false);
    expect(n.calls).toContain('release');
    spy.mockRestore();
  });
});
