import { notifyManager, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { ApiError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type { LessonDetail, MePayload } from '@/api/types';
import { createSampleSource, sampleDetail } from '@/features/dev/lessonSamples';
import {
  fetchCategoryLessons,
  fetchFeaturedLesson,
  fetchLesson,
  fetchLessonCategories,
  fetchMemberLessons,
  LessonSourceProvider,
  postStartLesson,
} from '@/features/lessons/api';
import { LessonHistory } from '@/features/lessons/components/LessonHistory';
import { ScenePicture } from '@/features/lessons/components/PlayerParts';
import { TodayVideoCard } from '@/features/lessons/components/TodayVideoCard';
import { LessonFlow, LessonScreen } from '@/features/lessons/screens/LessonScreen';
import { LearnScreen } from '@/features/lessons/screens/VideosScreen';
import { isAutoLockHeld } from '@/features/sharedDevice/autoLock';
import { usePreferences } from '@/store/preferences';
import { ThemeProvider } from '@/ui';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));
jest.mock('@/ui/components/Icon', () => ({ Icon: () => null }));
jest.mock('@/ui/scenes', () => ({
  SceneBackground: () => null,
  SceneView: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error', Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), preload: jest.fn() }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
    i18n: { language: 'en' },
  }),
}));
jest.mock('@/features/worlds/hooks', () => ({
  invalidateWorlds: jest.fn(() => Promise.resolve()),
}));
const mockPlaySound = jest.fn();
jest.mock('@/features/sound', () => ({
  useSoundEffects: () => ({ enabled: true, play: mockPlaySound }),
}));
// The Games side is today's screen: stubbed here (its own tests cover it).
jest.mock('@/features/play/screens/CategoriesScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CategoriesScreen: ({ header }: { header?: ReactNode }) => (
      <>
        {header}
        <Text>games-side</Text>
      </>
    ),
  };
});

const mockState: { me: MePayload | undefined } = { me: undefined };
jest.mock('@/features/auth/hooks', () => ({
  useMe: () => ({ data: mockState.me, isPending: false }),
  useIsAdmin: () => mockState.me?.member?.role === 'admin',
  usePolicy: () => mockState.me?.policy,
}));

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('@/api/client', () => ({
  ...jest.requireActual<object>('@/api/client'),
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

notifyManager.setScheduler((cb) => cb());
queryClient.setDefaultOptions({
  queries: { retry: false, gcTime: Infinity },
  mutations: { retry: false, gcTime: Infinity },
});
jest.setTimeout(30_000);

const ME = {
  user: { id: 1, display_name: 'Sam', avatar: 'fox', email: null, locale: 'en' },
  member: { id: 7, nickname: 'Sam', avatar: 'fox', role: 'member' },
  family: { id: 1, name: 'Fam', tier: 'free' },
  policy: { reduced_motion: false },
  shared_device: null,
} as unknown as MePayload;

const mounted: ReactTestRenderer[] = [];

function render(ui: ReactNode, reducedMotion = true): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider
          themeKey="modern"
          schemePreference="light"
          textScale={1}
          reducedMotion={reducedMotion}>
          {ui}
        </ThemeProvider>
      </QueryClientProvider>,
    );
  });
  mounted.push(tree);
  return tree;
}

function texts(tree: ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'children' in node)
      walk((node as { children: unknown }).children);
  };
  walk(tree.toJSON());
  return out.join(' | ');
}

/** Host views of the subtitles (`OutlinedText` box). */
const captionNodes = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'scene-caption');

/** Host Text nodes showing `text` that a screen reader can reach (no hidden ancestor). */
function readableTexts(tree: ReactTestRenderer, text: string): ReactTestInstance[] {
  const hidden = (n: ReactTestInstance | null): boolean => {
    for (let at = n; at; at = at.parent) {
      if (
        at.props.accessibilityElementsHidden ||
        at.props.importantForAccessibility === 'no-hide-descendants' ||
        at.props['aria-hidden']
      )
        return true;
    }
    return false;
  };
  return tree.root.findAll(
    (n) => (n.type as unknown) === 'Text' && n.props.children === text && !hidden(n),
  );
}

const flush = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

async function settle(tree: ReactTestRenderer) {
  for (let i = 0; i < 6; i++) await flush();
  const nodes = tree.root.findAll(
    (n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function',
  );
  await act(async () => {
    nodes.forEach((n) =>
      n.props.onLayout({
        persist: () => undefined,
        nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 600 } },
      }),
    );
  });
}

function pressable(tree: ReactTestRenderer, match: (props: Record<string, unknown>) => boolean) {
  const found = tree.root.findAll(
    (n) => match(n.props) && typeof n.props.onPress === 'function' && typeof n.type !== 'string',
  );
  if (!found.length) throw new Error(`Nothing to press in: ${texts(tree)}`);
  return found[0];
}
const byLabel = (tree: ReactTestRenderer, label: string) =>
  pressable(tree, (p) => p.accessibilityLabel === label);
const byTitle = (tree: ReactTestRenderer, title: string) =>
  pressable(tree, (p) => p.title === title);
const byTestId = (tree: ReactTestRenderer, id: string) => pressable(tree, (p) => p.testID === id);

const press = async (node: ReactTestInstance) => {
  await act(async () => {
    (node.props.onPress as () => void)();
  });
  await flush();
};

const wait = (ms: number) =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  });

/** Wait (real time, in small steps) until `text` shows; the scenes run on real timers. */
async function waitForText(tree: ReactTestRenderer, text: string, timeoutMs = 15_000) {
  const until = Date.now() + timeoutMs;
  while (!texts(tree).includes(text)) {
    if (Date.now() > until) throw new Error(`"${text}" never showed in: ${texts(tree)}`);
    await wait(50);
  }
  await settle(tree);
}

/** Short pauses between scenes, so the real-timer runs below stay quick. */
const QUICK_PACING = { leadInMs: 10, holdMs: 20, captionFadeMs: 10 };

/** The sample "brushing teeth" lesson with very short scenes. */
function quickDetail(): LessonDetail {
  const detail = sampleDetail(9001);
  return { ...detail, scenes: detail.scenes.map((s) => ({ ...s, duration_ms: 20 })) };
}

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPlaySound.mockReset();
  (router.push as jest.Mock).mockReset();
  (router.replace as jest.Mock).mockReset();
  (router.back as jest.Mock).mockReset();
  queryClient.clear();
  mockState.me = ME;
  usePreferences.setState({ learnViews: {}, lessonCaptions: true });
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop()!;
    act(() => tree.unmount());
  }
});

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

describe('lessons API client', () => {
  it('calls the contract paths and parses the envelopes', async () => {
    mockGet.mockResolvedValueOnce({
      data: [
        {
          id: 2,
          slug: 'b',
          name: 'B',
          icon: 'paw',
          sort: 2,
          lesson_count: 1,
          completed_count: 0,
          is_locked: true,
        },
        {
          id: 1,
          slug: 'a',
          name: 'A',
          icon: 'heart',
          sort: 1,
          lesson_count: 5,
          completed_count: 2,
          is_locked: false,
        },
        { broken: true },
      ],
    });
    const categories = await fetchLessonCategories();
    expect(mockGet).toHaveBeenLastCalledWith('/lesson-categories', { signal: undefined });
    expect(categories.map((c) => c.id)).toEqual([1, 2]);

    mockGet.mockResolvedValueOnce({ data: [sampleDetail(9001).lesson] });
    expect(await fetchCategoryLessons(1)).toHaveLength(1);
    expect(mockGet).toHaveBeenLastCalledWith('/lesson-categories/1/lessons', { signal: undefined });

    mockGet.mockResolvedValueOnce({ data: null });
    expect(await fetchFeaturedLesson()).toBeNull();
    expect(mockGet).toHaveBeenLastCalledWith('/lessons/featured', { signal: undefined });

    mockGet.mockResolvedValueOnce({ data: sampleDetail(9001) });
    expect((await fetchLesson(9001)).scenes).toHaveLength(4);
    expect(mockGet).toHaveBeenLastCalledWith('/lessons/9001', { signal: undefined });

    mockGet.mockResolvedValueOnce({ data: { nope: 1 } });
    await expect(fetchLesson(5)).rejects.toBeInstanceOf(ApiError);

    mockGet.mockResolvedValueOnce({ data: [] });
    expect(await fetchMemberLessons(7)).toEqual([]);
    expect(mockGet).toHaveBeenLastCalledWith('/family/members/7/lessons', { signal: undefined });

    const payload = await createSampleSource().start(9001);
    mockPost.mockResolvedValueOnce({ data: { ...payload, items: [...payload.items].reverse() } });
    const started = await postStartLesson(9001);
    expect(mockPost).toHaveBeenLastCalledWith('/lessons/9001/start');
    expect(started.items.map((it) => it.position)).toEqual([1, 2, 3]);
  });
});

// ---------------------------------------------------------------------------
// Explore tab
// ---------------------------------------------------------------------------

describe('Explore tab: Games | Videos', () => {
  it('shows games first, remembers Videos per member', async () => {
    mockGet.mockResolvedValue({ data: [] });
    let tree = render(<LearnScreen />);
    await settle(tree);
    expect(texts(tree)).toContain('games-side');
    await press(byLabel(tree, 'lessons.switch.videos'));
    await settle(tree);
    expect(texts(tree)).toContain('lessons.title');
    expect(texts(tree)).toContain('lessons.noCategories');
    expect(usePreferences.getState().learnViews).toEqual({ '7': 'videos' });

    // Another member on the same device still starts on Games.
    act(() => mounted.pop()!.unmount());
    mockState.me = { ...ME, member: { ...ME.member!, id: 8 } } as MePayload;
    tree = render(<LearnScreen />);
    await settle(tree);
    expect(texts(tree)).toContain('games-side');

    act(() => mounted.pop()!.unmount());
    mockState.me = ME;
    tree = render(<LearnScreen />);
    await settle(tree);
    expect(texts(tree)).toContain('lessons.title');
  });

  it('a locked category shows the paid-plan note instead of opening', async () => {
    usePreferences.setState({ learnViews: { '7': 'videos' } });
    mockGet.mockResolvedValue({
      data: [
        {
          id: 3,
          slug: 'animals',
          name: 'Animals',
          icon: 'paw',
          sort: 1,
          lesson_count: 5,
          completed_count: 0,
          is_locked: true,
        },
        {
          id: 1,
          slug: 'health',
          name: 'Health',
          icon: 'heart',
          sort: 2,
          lesson_count: 5,
          completed_count: 2,
          is_locked: false,
        },
      ],
    });
    const tree = render(<LearnScreen />);
    await settle(tree);
    expect(texts(tree)).toContain('lessons.watched {"count":2,"total":5}');
    await press(byLabel(tree, 'Animals, lessons.locked'));
    expect(texts(tree)).toContain('lessons.lockedTitle {"name":"Animals"}');
    expect(texts(tree)).toContain('lessons.lockedCategoryHint');
    expect(router.push).not.toHaveBeenCalled();
    await press(byLabel(tree, 'Health, lessons.watched {"count":2,"total":5}'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/lessons/[id]',
      params: { id: '1', color: '1' },
    });
  });
});

// ---------------------------------------------------------------------------
// Player → questions → result
// ---------------------------------------------------------------------------

async function answerAll(tree: ReactTestRenderer, pick: (i: number) => string) {
  for (let i = 0; i < 3; i++) {
    await settle(tree);
    await press(byLabel(tree, pick(i)));
    await settle(tree);
    const last = i === 2;
    await press(byTitle(tree, last ? 'lessons.quiz.seeResult' : 'lessons.quiz.next'));
  }
  await settle(tree);
}

describe('LessonFlow', () => {
  it('plays every scene, asks the questions, then shows points; a second run is practice', async () => {
    const source = createSampleSource();
    const tree = render(
      <LessonSourceProvider value={source}>
        <LessonFlow detail={quickDetail()} pacing={QUICK_PACING} />
      </LessonSourceProvider>,
    );
    expect(texts(tree)).toContain('This is Sam. Sam has a big, bright smile.');
    expect(isAutoLockHeld()).toBe(true);
    await waitForText(tree, 'lessons.quiz.introTitle');
    // After the last scene: the intro, and the device may lock again.
    expect(texts(tree)).toContain('lessons.quiz.introTitle');
    expect(isAutoLockHeld()).toBe(false);

    await press(byTestId(tree, 'quiz-start'));
    await settle(tree);
    expect(texts(tree)).toContain('What do the germs in our mouths love?');
    // Right, wrong, right.
    await answerAll(tree, (i) => ['Sugar', 'One hour', 'Morning and before bed'][i]);
    expect(texts(tree)).toContain('lessons.result.titleGood');
    expect(texts(tree)).toContain('lessons.result.score {"correct":2,"total":3}');
    expect(texts(tree)).toContain('lessons.result.points {"count":2}');

    // Watch again → same lesson from the start; this time it's practice.
    await press(byTestId(tree, 'result-watch-again'));
    // The result is gone and the lesson plays again (its 20 ms scenes may already have moved on,
    // so the first caption isn't checked here; the intro below proves the replay reached the end).
    expect(texts(tree)).not.toContain('lessons.result.titleGood');
    await waitForText(tree, 'lessons.quiz.introTitle');
    await press(byTestId(tree, 'quiz-start'));
    await answerAll(tree, (i) => ['Sugar', 'Two minutes', 'Morning and before bed'][i]);
    expect(texts(tree)).toContain('lessons.result.titleGreat');
    expect(texts(tree)).toContain('lessons.result.practice');
    expect(texts(tree)).not.toContain('lessons.result.points');
    expect(mockPlaySound).toHaveBeenCalledWith('celebrate');

    await press(byTestId(tree, 'result-more'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/lessons/[id]',
      params: { id: '901' },
    });
  });

  it('subtitles toggle off (remembered) and a failing picture shows a placeholder or the text', async () => {
    const detail = quickDetail();
    detail.scenes = detail.scenes.map((s) => ({ ...s, duration_ms: 60_000 }));
    const caption = 'This is Sam. Sam has a big, bright smile.';
    const tree = render(
      <LessonSourceProvider value={createSampleSource()}>
        <LessonFlow detail={detail} />
      </LessonSourceProvider>,
    );
    await settle(tree);
    // On by default: outlined subtitles over the picture, read once by screen readers.
    expect(captionNodes(tree)).toHaveLength(1);
    expect(readableTexts(tree, caption)).toHaveLength(1);
    const toggle = byLabel(tree, 'lessons.player.subtitlesOn');
    expect(toggle.props.accessibilityState).toMatchObject({ selected: true });

    await press(toggle);
    expect(captionNodes(tree)).toHaveLength(0);
    expect(texts(tree)).not.toContain(caption);
    expect(usePreferences.getState().lessonCaptions).toBe(false);
    expect(byLabel(tree, 'lessons.player.subtitlesOff').props.accessibilityState).toMatchObject({
      selected: false,
    });

    // The picture fails while subtitles are off: only a neutral placeholder.
    const image = tree.root.findAll(
      (n) => typeof n.props.onError === 'function' && n.props.contentFit === 'cover',
    );
    await act(async () => image[0].props.onError());
    expect(
      tree.root.findAll((n) => n.props.testID === 'scene-picture-fallback').length,
    ).toBeGreaterThan(0);
    expect(texts(tree)).not.toContain(caption);

    // Subtitles back on: the outlined caption on the themed background.
    await press(byTestId(tree, 'subtitles-toggle'));
    expect(usePreferences.getState().lessonCaptions).toBe(true);
    expect(captionNodes(tree)).toHaveLength(1);
    expect(readableTexts(tree, caption)).toHaveLength(1);

    // Pausing releases the auto-lock hold.
    expect(isAutoLockHeld()).toBe(true);
    await press(byTestId(tree, 'lesson-toggle'));
    expect(texts(tree)).toContain('lessons.player.paused');
    expect(isAutoLockHeld()).toBe(false);
  });

  it('a member who turned subtitles off opens the next lesson without them', async () => {
    usePreferences.setState({ lessonCaptions: false });
    const detail = quickDetail();
    detail.scenes = detail.scenes.map((s) => ({ ...s, duration_ms: 60_000 }));
    const tree = render(
      <LessonSourceProvider value={createSampleSource()}>
        <LessonFlow detail={detail} />
      </LessonSourceProvider>,
    );
    await settle(tree);
    expect(captionNodes(tree)).toHaveLength(0);
    expect(byLabel(tree, 'lessons.player.subtitlesOff').props.accessibilityState).toMatchObject({
      selected: false,
    });
  });
});

describe('ScenePicture motion', () => {
  const scene = sampleDetail(9001).scenes[0];
  const animatedStyles = (tree: ReactTestRenderer) =>
    tree.root.findAll(
      (n) =>
        Array.isArray(n.props.style) &&
        n.props.style.length === 2 &&
        typeof n.props.children === 'object' &&
        n.props.children?.props?.contentFit === 'cover',
    );

  it('reduced motion draws the picture still', () => {
    const progress = { value: 0.5, get: () => 0.5, set: () => undefined } as never;
    const still = render(
      <ScenePicture
        scene={scene}
        progress={progress}
        color="#3366FF"
        failed={false}
        onError={jest.fn()}
      />,
      true,
    );
    const moving = render(
      <ScenePicture
        scene={scene}
        progress={progress}
        color="#3366FF"
        failed={false}
        onError={jest.fn()}
      />,
      false,
    );
    expect(animatedStyles(still)[0].props.style[1]).toBeNull();
    expect(animatedStyles(moving)[0].props.style[1]).not.toBeNull();
  });

  /** A ScenePicture whose props the test changes (like the player does). */
  let setPicture: (next: { run: number; index: number; captionVisible: boolean }) => void;
  function Driven() {
    const [p, setP] = useState({ run: 1, index: 0, captionVisible: false });
    setPicture = setP;
    const progress = { value: 0, get: () => 0, set: () => undefined } as never;
    return (
      <ScenePicture
        scene={sampleDetail(9001).scenes[p.index]}
        run={p.run}
        progress={progress}
        color="#3366FF"
        failed={false}
        captionVisible={p.captionVisible}
        onError={jest.fn()}
      />
    );
  }
  const images = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.type === Image).map((n) => n.instance as unknown);
  const layer = (tree: ReactTestRenderer, id: string) =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);

  it('keeps the picture mounted through a scene, and cross-fades over it to the next one', () => {
    const tree = render(<Driven />, false);
    const [first] = images(tree);
    expect(images(tree)).toHaveLength(1);
    // Lead-in → voice → hold → outro: the same picture, never re-mounted or re-faded.
    for (const captionVisible of [true, true, false]) {
      act(() => setPicture({ run: 1, index: 0, captionVisible }));
      expect(images(tree)).toEqual([first]);
      expect(layer(tree, 'scene-picture-previous')).toHaveLength(0);
    }
    // Next scene: the old picture stays (same instance) under the new one.
    act(() => setPicture({ run: 2, index: 1, captionVisible: false }));
    const [under, next] = images(tree);
    expect(under).toBe(first);
    expect(next).not.toBe(first);
    expect(layer(tree, 'scene-picture-previous')).toHaveLength(1);
    expect(layer(tree, 'scene-picture-current')).toHaveLength(1);
    // Its phases don't re-mount it either.
    act(() => setPicture({ run: 2, index: 1, captionVisible: true }));
    expect(images(tree)[1]).toBe(next);
  });

  it('reduced motion: no cross-fade layer, the picture simply switches', () => {
    const tree = render(<Driven />, true);
    act(() => setPicture({ run: 2, index: 1, captionVisible: false }));
    expect(images(tree)).toHaveLength(1);
    expect(layer(tree, 'scene-picture-previous')).toHaveLength(0);
  });

  it('the subtitles use the outline colour given, and stay mounted while hidden', () => {
    const progress = { value: 0, get: () => 0, set: () => undefined } as never;
    const tree = render(
      <ScenePicture
        scene={scene}
        progress={progress}
        color="#3366FF"
        failed={false}
        captionVisible={false}
        outlineColor="#1B2A6B"
        onError={jest.fn()}
      />,
    );
    expect(captionNodes(tree)).toHaveLength(1);
    const outline = tree.root.find(
      (n) => typeof n.type === 'string' && n.props.testID === 'outlined-text-outline',
    );
    const colours = outline
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => StyleSheet.flatten(n.props.style).color);
    expect(new Set(colours)).toEqual(new Set(['#1B2A6B']));
  });
});

describe('locked lessons', () => {
  it('403 lesson_locked on the detail shows the paid-plan note with the lesson', async () => {
    mockGet.mockRejectedValue(
      new ApiError(403, 'Locked', 'lesson_locked', {
        message: 'Locked',
        code: 'lesson_locked',
        lesson: { ...sampleDetail(9001).lesson, title: 'How whales sleep', is_locked: true },
      }),
    );
    const tree = render(<LessonScreen id={9001} />);
    await settle(tree);
    expect(texts(tree)).toContain('lessons.lockedTitle {"name":"How whales sleep"}');
    expect(texts(tree)).toContain('lessons.lockedHint');
  });

  it('403 lesson_locked on start shows the note too', async () => {
    const source = {
      ...createSampleSource(),
      start: () =>
        Promise.reject(new ApiError(403, 'Locked', 'lesson_locked', { code: 'lesson_locked' })),
    };
    const tree = render(
      <LessonSourceProvider value={source}>
        <LessonFlow detail={quickDetail()} pacing={QUICK_PACING} />
      </LessonSourceProvider>,
    );
    await waitForText(tree, 'lessons.quiz.introTitle');
    await press(byTestId(tree, 'quiz-start'));
    await settle(tree);
    expect(texts(tree)).toContain('lessons.lockedHint');
  });
});

describe('Home and family', () => {
  it("Today's video is hidden when there is none, and opens the player", async () => {
    mockGet.mockImplementation((path: string) =>
      Promise.resolve({ data: path === '/lessons/featured' ? null : [] }),
    );
    let tree = render(<TodayVideoCard />);
    await settle(tree);
    expect(tree.toJSON()).toBeNull();

    act(() => mounted.pop()!.unmount());
    queryClient.clear();
    mockGet.mockImplementation((path: string) =>
      Promise.resolve({ data: path === '/lessons/featured' ? sampleDetail(9001).lesson : [] }),
    );
    tree = render(<TodayVideoCard />);
    await settle(tree);
    expect(texts(tree)).toContain('lessons.today.title');
    await press(
      byLabel(
        tree,
        'lessons.today.a11y {"title":"Why we brush our teeth","duration":"lessons.duration.sec {\\"minutes\\":0,\\"seconds\\":21}"}',
      ),
    );
    expect(router.push).toHaveBeenCalledWith({ pathname: '/lesson/[id]', params: { id: '9001' } });
  });

  it('"Videos watched": empty state, rows, and hidden on a server without lessons', async () => {
    mockGet.mockResolvedValue({ data: [] });
    queryClient.setQueryData(queryKeys.memberLessons(7), []);
    let tree = render(<LessonHistory memberId={7} />);
    await settle(tree);
    expect(texts(tree)).toContain('lessonHistory.empty');

    act(() => mounted.pop()!.unmount());
    const entry = {
      lesson: sampleDetail(9002).lesson,
      completed_at: new Date().toISOString(),
      best_score: 2,
      question_count: 2,
    };
    mockGet.mockResolvedValue({ data: [entry] });
    queryClient.setQueryData(queryKeys.memberLessons(7), [
      {
        lesson: sampleDetail(9002).lesson,
        completed_at: new Date().toISOString(),
        best_score: 2,
        question_count: 2,
      },
    ]);
    tree = render(<LessonHistory memberId={7} />);
    await settle(tree);
    expect(texts(tree)).toContain('How bees make honey');
    expect(texts(tree)).toContain('lessonHistory.best {"score":2,"total":2}');

    act(() => mounted.pop()!.unmount());
    queryClient.clear();
    mockGet.mockRejectedValue(new ApiError(404, 'Not found', 'not_found'));
    tree = render(<LessonHistory memberId={7} />);
    await settle(tree);
    expect(tree.toJSON()).toBeNull();
  });
});
