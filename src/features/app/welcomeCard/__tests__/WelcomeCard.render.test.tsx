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

/** Ceiling on host elements per welcome picture (the busiest, the maze, draws about 70). */
const MAX_ELEMENTS = 100;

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

  it('stays cheap to draw: few elements per picture', () => {
    // Wall-clock bounds flake when other test workers load the machine, so the guard is the
    // number of host elements drawn (render cost grows with it). Measured: about 1–6 ms each.
    const counts: Record<string, number> = {};
    for (const scene of WELCOME_SCENES) {
      const tree = render('modern', 'light', { lineIndex: 0, scene });
      let n = 0;
      const walk = (node: unknown): void => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) return node.forEach(walk);
        n += 1;
        ((node as { children?: unknown[] }).children ?? []).forEach(walk);
      };
      walk(tree.toJSON());
      counts[scene] = n;
      act(() => tree.unmount());
    }
    console.info(`[welcome-card] host elements per scene: ${JSON.stringify(counts)}`);
    for (const n of Object.values(counts)) expect(n).toBeLessThan(MAX_ELEMENTS);
  });
});
