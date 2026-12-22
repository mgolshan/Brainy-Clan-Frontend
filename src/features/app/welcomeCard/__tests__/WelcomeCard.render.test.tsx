import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { ThemeKey } from '@/api/types';
import { WelcomeCard } from '@/features/app/welcomeCard/WelcomeCard';
import { WELCOME_LINE_KEYS, WELCOME_SCENES } from '@/features/app/welcomeCard/welcomeContent';
import en from '@/i18n/locales/en.json';
import { usePreferences } from '@/store/preferences';
import { ThemeProvider } from '@/ui';

// The shared Reanimated mock has no `useReducedMotion` (used by ThemeProvider).
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));
// Icon fonts load asynchronously (state updates outside act); icons don't matter here.
jest.mock('@/ui/components/Icon', () => ({ Icon: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key
        .split('.')
        .reduce<unknown>(
          (n, p) => (n as Record<string, unknown>)?.[p],
          jest.requireActual('@/i18n/locales/en.json'),
        ) ?? key,
    i18n: { language: 'en' },
  }),
}));

const lineText = (i: number) =>
  WELCOME_LINE_KEYS[i]
    .split('.')
    .reduce<unknown>((n, p) => (n as Record<string, unknown>)?.[p], en) as string;

function render(
  themeKey: ThemeKey,
  scheme: 'light' | 'dark',
  props: Parameters<typeof WelcomeCard>[0] = {},
  textScale = 1,
): ReactTestRenderer {
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(
      <ThemeProvider themeKey={themeKey} schemePreference={scheme} textScale={textScale}>
        <WelcomeCard {...props} />
      </ThemeProvider>,
    );
  });
  return tree!;
}

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));

describe('WelcomeCard', () => {
  // Every picture in several worlds (incl. the screenshot worlds modern light, jungle light, space dark).
  it.each([
    ['modern', 'light'],
    ['jungle', 'light'],
    ['space', 'dark'],
    ['modern', 'dark'],
    ['playful', 'light'],
    ['jungle', 'dark'],
    ['neon', 'dark'],
    ['classic', 'light'],
  ] as const)('renders every picture in %s %s', (world, scheme) => {
    WELCOME_SCENES.forEach((scene, n) => {
      const i = n % WELCOME_LINE_KEYS.length;
      const tree = render(world, scheme, { lineIndex: i, scene });
      expect(texts(tree)).toContain(lineText(i));
      // The sentence once, the picture as one short image label.
      const labelled = tree.root.findAll(
        (n) => typeof n.type === 'string' && n.props.accessibilityLabel === lineText(i),
      );
      expect(labelled).toHaveLength(1);
      const image = tree.root.findAll(
        (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'image',
      );
      expect(image).toHaveLength(1);
      expect(image[0].props.accessibilityLabel).toBe(en.welcomeCard.scenes[scene]);
      act(() => tree.unmount());
    });
  });

  it('renders at text scale 1.6', () => {
    const tree = render('classic', 'dark', { lineIndex: 3, scene: 'podium' }, 1.6);
    expect(texts(tree)).toContain(lineText(3));
    act(() => tree.unmount());
  });

  it('remembers its line, and the next start picks another one', () => {
    usePreferences.setState({ lastWelcomeLine: null });
    for (let run = 0; run < 20; run++) {
      const before = usePreferences.getState().lastWelcomeLine;
      const tree = render('modern', 'light');
      const shown = usePreferences.getState().lastWelcomeLine;
      expect(typeof shown).toBe('number');
      expect(shown).not.toBe(before);
      expect(texts(tree)).toContain(lineText(shown!));
      act(() => tree.unmount());
    }
  });

  it('remembers its picture, and the next start picks another one', () => {
    usePreferences.setState({ lastWelcomeScene: null });
    for (let run = 0; run < 30; run++) {
      const before = usePreferences.getState().lastWelcomeScene;
      const tree = render('modern', 'light');
      const shown = usePreferences.getState().lastWelcomeScene;
      expect((WELCOME_SCENES as readonly unknown[]).includes(shown)).toBe(true);
      expect(shown).not.toBe(before);
      const image = tree.root.find(
        (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'image',
      );
      expect(image.props.accessibilityLabel).toBe(
        en.welcomeCard.scenes[shown as (typeof WELCOME_SCENES)[number]],
      );
      act(() => tree.unmount());
    }
  });

  it('ignores a stored picture that no longer exists', () => {
    usePreferences.setState({ lastWelcomeScene: 'chess' });
    const tree = render('modern', 'light');
    expect(
      (WELCOME_SCENES as readonly unknown[]).includes(usePreferences.getState().lastWelcomeScene),
    ).toBe(true);
    act(() => tree.unmount());
  });

  it('does not remember a fixed (preview) picture', () => {
    usePreferences.setState({ lastWelcomeScene: 'maze' });
    const tree = render('modern', 'light', { scene: 'wisdom', lineIndex: 0 });
    expect(usePreferences.getState().lastWelcomeScene).toBe('maze');
    act(() => tree.unmount());
  });

  it('still renders when the preferences store throws', () => {
    const spy = jest.spyOn(usePreferences, 'getState').mockImplementation(() => {
      throw new Error('storage broken');
    });
    const tree = render('modern', 'light');
    expect(tree.toJSON()).toBeTruthy();
    act(() => tree.unmount());
    spy.mockRestore();
  });

  it('renders in a few milliseconds (warm)', () => {
    // Warm up module and style caches, as at boot (the app has rendered by then).
    for (const scene of WELCOME_SCENES) {
      const warm = render('modern', 'light', { scene });
      act(() => warm.unmount());
    }
    const times: Record<string, number> = {};
    for (const scene of WELCOME_SCENES) {
      const runs: number[] = [];
      for (let i = 0; i < 7; i++) {
        const t0 = performance.now();
        const tree = render('modern', 'light', { lineIndex: 0, scene });
        runs.push(performance.now() - t0);
        act(() => tree.unmount());
      }
      times[scene] = Number(runs.sort((a, b) => a - b)[3].toFixed(2));
    }
    // Printed for the PROGRESS log; a generous bound so slow CI machines don't flake.
    console.info(`[welcome-card] median render in jest (ms): ${JSON.stringify(times)}`);
    // The whole card (line, picture, loading) with the slowest picture stays well under 15 ms.
    for (const ms of Object.values(times)) expect(ms).toBeLessThan(15);
  });
});
