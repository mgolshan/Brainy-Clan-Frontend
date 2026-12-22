import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  createBootCardGate,
  MIN_VISIBLE_MS,
  remainingVisibleMs,
  shouldShowCard,
  SHOW_AFTER_MS,
  useBootCardGate,
  type BootCardPhase,
} from '@/features/app/welcomeCard/bootCardGate';

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('timing rule', () => {
  it('uses 400 ms before showing and 1.2 s once shown', () => {
    expect(SHOW_AFTER_MS).toBe(400);
    expect(MIN_VISIBLE_MS).toBe(1200);
  });

  it('shows the card only while loading, from 400 ms on', () => {
    expect(shouldShowCard(0, true)).toBe(false);
    expect(shouldShowCard(399, true)).toBe(false);
    expect(shouldShowCard(400, true)).toBe(true);
    expect(shouldShowCard(5000, false)).toBe(false);
  });

  it('keeps a shown card 1.2 s, then nothing extra', () => {
    expect(remainingVisibleMs(1000, 1000)).toBe(1200);
    expect(remainingVisibleMs(1000, 1700)).toBe(500);
    expect(remainingVisibleMs(1000, 2200)).toBe(0);
    expect(remainingVisibleMs(1000, 9000)).toBe(0);
  });
});

describe('createBootCardGate', () => {
  function gate() {
    const phases: BootCardPhase[] = [];
    const g = createBootCardGate((p) => phases.push(p));
    g.start();
    return { g, phases };
  }

  it('fast boot (done before 400 ms): never shows the card, ends at once', () => {
    const { g, phases } = gate();
    jest.advanceTimersByTime(250);
    g.finish();
    expect(phases).toEqual(['done']);
    jest.advanceTimersByTime(5000);
    expect(phases).toEqual(['done']);
  });

  it('boot done just after the card appeared: card stays 1.2 s from when it showed', () => {
    const { g, phases } = gate();
    jest.advanceTimersByTime(SHOW_AFTER_MS);
    expect(phases).toEqual(['card']);
    jest.advanceTimersByTime(100); // boot done at 500 ms
    g.finish();
    expect(g.phase()).toBe('card');
    jest.advanceTimersByTime(MIN_VISIBLE_MS - 101);
    expect(g.phase()).toBe('card');
    jest.advanceTimersByTime(1); // 400 + 1200 = 1600 ms
    expect(phases).toEqual(['card', 'done']);
  });

  it('slow boot: goes on the moment loading is done (no extra wait)', () => {
    const { g, phases } = gate();
    jest.advanceTimersByTime(3000);
    g.finish();
    expect(phases).toEqual(['card', 'done']);
  });

  it('ignores a second finish and clears its timers on dispose', () => {
    const { g, phases } = gate();
    jest.advanceTimersByTime(SHOW_AFTER_MS + 10);
    g.finish();
    g.finish();
    g.dispose();
    jest.advanceTimersByTime(5000);
    expect(phases).toEqual(['card']);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('useBootCardGate', () => {
  const seen: BootCardPhase[] = [];
  function Probe({ loading }: { loading: boolean }) {
    const phase = useBootCardGate(loading);
    seen.push(phase);
    return null;
  }
  const last = () => seen[seen.length - 1];

  beforeEach(() => {
    seen.length = 0;
  });

  function mount(loading: boolean): ReactTestRenderer {
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(<Probe loading={loading} />);
    });
    return tree!;
  }

  it('already loaded at the first render: done, no card', () => {
    mount(false);
    expect(seen).toEqual(['done']);
  });

  it('fast boot: blank, then done (the card never renders)', () => {
    const tree = mount(true);
    act(() => jest.advanceTimersByTime(300));
    act(() => tree.update(<Probe loading={false} />));
    expect(last()).toBe('done');
    expect(seen).not.toContain('card');
  });

  it('slow boot: card from 400 ms, held to 1.6 s, then done for good', () => {
    const tree = mount(true);
    expect(last()).toBe('blank');
    act(() => jest.advanceTimersByTime(SHOW_AFTER_MS));
    expect(last()).toBe('card');
    act(() => jest.advanceTimersByTime(200));
    act(() => tree.update(<Probe loading={false} />));
    expect(last()).toBe('card');
    act(() => jest.advanceTimersByTime(MIN_VISIBLE_MS));
    expect(last()).toBe('done');
    // Later loading (sign-in, refetch) never brings the card back.
    act(() => tree.update(<Probe loading />));
    act(() => jest.advanceTimersByTime(5000));
    expect(last()).toBe('done');
  });
});
