import type { ComponentType } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useSeenHints } from '@/challenges/board';
import { PadKey } from '@/challenges/PadKey';
import { PlayFitProvider, type PlayFit } from '@/challenges/playFit';
import { getChallenge, type ChallengeComponentProps } from '@/challenges/registry';
import { CHALLENGE_ROOT_ID } from '@/challenges/useWebKeys';
import { SAMPLE_SUDOKU_9 } from '@/features/dev/challengeSamples';
import { Button, ThemeProvider } from '@/ui';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));
jest.mock('@/ui/components/Icon', () => ({ Icon: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

function render(fit: PlayFit): ReactTestRenderer {
  const def = getChallenge('sudoku')!;
  const Challenge = def.component as ComponentType<ChallengeComponentProps>;
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(
      <GestureHandlerRootView>
        <ThemeProvider themeKey="modern" schemePreference="light">
          <PlayFitProvider value={fit}>
            <Challenge item={SAMPLE_SUDOKU_9} onSubmit={() => undefined} />
          </PlayFitProvider>
        </ThemeProvider>
      </GestureHandlerRootView>,
    );
  });
  return tree!;
}

/** Fires the layout's measurements: root (width + height), then board area and input pad. */
function measure(tree: ReactTestRenderer, sizes: { root: number; board: number; input: number }) {
  const hosts = () =>
    tree.root.findAll((n) => typeof n.props.onLayout === 'function' && typeof n.type === 'string');
  const fire = (index: number, height: number) => {
    const node = hosts().find((n) => n.props.nativeID === CHALLENGE_ROOT_ID);
    const list = hosts();
    const target = list[list.indexOf(node!) + index];
    act(() =>
      target.props.onLayout({ nativeEvent: { layout: { width: 343, height, x: 0, y: 0 } } }),
    );
  };
  fire(0, sizes.root);
  // The pad appears once the width is known.
  fire(1, sizes.board);
  fire(2, sizes.input);
}

const digitKeys = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(PadKey).filter((k) => /^[1-9]$/.test(String(k.props.label ?? '')));

beforeEach(() => {
  act(() => {
    void useSeenHints.setState({ seen: { sudoku: true } });
  });
});

describe('board game layout (Sudoku 9×9)', () => {
  it('keeps the two-row number pad when the height is unknown', () => {
    const tree = render({ compact: true, level: 0, available: 0 });
    measure(tree, { root: 700, board: 400, input: 130 });
    const keys = digitKeys(tree);
    expect(keys).toHaveLength(9);
    // Two rows of up to 5 keys: wider than one-row keys.
    expect(keys[0].props.width).toBeGreaterThan(50);
    act(() => tree.unmount());
  });

  it('folds the pad to one row of ≥ 44 pt keys when the screen is short', () => {
    const tree = render({ compact: true, level: 0, available: 560 });
    measure(tree, { root: 560, board: 340, input: 100 });
    const keys = digitKeys(tree);
    expect(keys).toHaveLength(9);
    for (const key of keys) {
      expect(key.props.height).toBeGreaterThanOrEqual(44);
      expect(key.props.width).toBeLessThan(40);
    }
    // Notes and Erase sit in the pinned action bar next to Check.
    const check = tree.root.findAllByType(Button).find((b) => b.props.title === 'challenge.check');
    expect(check?.props.size).toBe('md');
    act(() => tree.unmount());
  });
});

describe('HowToPlay sheet', () => {
  it('opens by itself the first time and remembers the dismissal', () => {
    act(() => {
      void useSeenHints.setState({ seen: {} });
    });
    const tree = render({ compact: true, level: 0, available: 0 });
    const gotIt = () =>
      tree.root.findAllByType(Button).find((b) => b.props.title === 'challenge.howTo.gotIt');
    expect(gotIt()).toBeTruthy();
    act(() => {
      gotIt()!.props.onPress();
    });
    expect(gotIt()).toBeUndefined();
    expect(useSeenHints.getState().seen.sudoku).toBe(true);
    act(() => tree.unmount());
  });

  it('stays closed once seen; the chip opens it again', () => {
    const tree = render({ compact: true, level: 0, available: 0 });
    const gotIt = () =>
      tree.root.findAllByType(Button).find((b) => b.props.title === 'challenge.howTo.gotIt');
    expect(gotIt()).toBeUndefined();
    const chip = tree.root.find(
      (n) => n.props.accessibilityLabel === 'challenge.howTo.show' && n.props.onPress,
    );
    act(() => {
      chip.props.onPress();
    });
    expect(gotIt()).toBeTruthy();
    act(() => tree.unmount());
  });
});
