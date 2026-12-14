import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';

import {
  BUSY_RETRY_MS,
  ROUND_IDLE_FACTOR,
  effectiveIdleMinutes,
  holdAutoLock,
  idleExpired,
  isAutoLockHeld,
  isAutoLockStretched,
  noteActivity,
  stretchAutoLock,
  useAutoLock,
  useAutoLockStretch,
  type AutoLockOptions,
} from '@/features/sharedDevice/autoLock';

let appStateListener: ((status: AppStateStatus) => void) | null = null;
const remove = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-12T10:00:00Z'));
  appStateListener = null;
  remove.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (status: AppStateStatus) => void;
    return { remove } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function Probe(props: AutoLockOptions) {
  useAutoLock(props);
  return null;
}

function mount(props: Partial<AutoLockOptions> & { onLock: () => void }): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Probe enabled minutes={5} {...props} />);
  });
  return tree;
}

const minutes = (n: number) => n * 60_000;

describe('idleExpired', () => {
  it('is true from the full idle time on', () => {
    expect(idleExpired(0, minutes(5) - 1, 5)).toBe(false);
    expect(idleExpired(0, minutes(5), 5)).toBe(true);
  });
});

describe('useAutoLock', () => {
  it('locks after the idle minutes without a touch', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock });
    act(() => jest.advanceTimersByTime(minutes(5) - 1000));
    expect(onLock).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1000));
    expect(onLock).toHaveBeenCalledTimes(1);
    // Only once per lock.
    act(() => jest.advanceTimersByTime(minutes(10)));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('a touch restarts the idle clock', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock });
    act(() => jest.advanceTimersByTime(minutes(4)));
    act(() => noteActivity());
    act(() => jest.advanceTimersByTime(minutes(4)));
    expect(onLock).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(minutes(1) + 1000));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('waits while an answer is being scored (hold), then counts from its end', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock });
    const release = holdAutoLock();
    expect(isAutoLockHeld()).toBe(true);
    act(() => jest.advanceTimersByTime(minutes(5) + BUSY_RETRY_MS * 3));
    expect(onLock).not.toHaveBeenCalled();
    act(() => release());
    release(); // a second call is harmless
    expect(isAutoLockHeld()).toBe(false);
    act(() => jest.advanceTimersByTime(minutes(5) + BUSY_RETRY_MS));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('waits while a request is pending (isBusy)', () => {
    const onLock = jest.fn();
    let busy = true;
    const tree = mount({ onLock, isBusy: () => busy });
    act(() => jest.advanceTimersByTime(minutes(6)));
    expect(onLock).not.toHaveBeenCalled();
    busy = false;
    act(() => jest.advanceTimersByTime(BUSY_RETRY_MS));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('locks when the app comes back after a long time in the background', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock });
    act(() => appStateListener?.('background'));
    // Timers don't run in the background: only the clock moves.
    jest.setSystemTime(Date.now() + minutes(6));
    act(() => appStateListener?.('active'));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    expect(remove).toHaveBeenCalled();
  });

  it('does not lock after a short trip to the background', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock });
    act(() => appStateListener?.('background'));
    jest.setSystemTime(Date.now() + minutes(1));
    act(() => noteActivity());
    act(() => appStateListener?.('active'));
    expect(onLock).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('does nothing when disabled (personal device, picker showing)', () => {
    const onLock = jest.fn();
    const tree = mount({ onLock, enabled: false });
    act(() => jest.advanceTimersByTime(minutes(30)));
    expect(onLock).not.toHaveBeenCalled();
    expect(appStateListener).toBeNull();
    act(() => tree.unmount());
  });
});

/** A family round screen: stretches the idle lock while `active`. */
function RoundProbe({ active }: { active: boolean }) {
  useAutoLockStretch(active);
  return null;
}

describe('family round on screen (stretched idle lock)', () => {
  it('waits 3 × the idle time instead of locking at the normal time', () => {
    expect(ROUND_IDLE_FACTOR).toBe(3);
    expect(effectiveIdleMinutes(5, true)).toBe(15);
    expect(effectiveIdleMinutes(5, false)).toBe(5);
    const onLock = jest.fn();
    let round!: ReactTestRenderer;
    act(() => {
      round = create(<RoundProbe active />);
    });
    expect(isAutoLockStretched()).toBe(true);
    const tree = mount({ onLock });
    // The next player is getting ready: no lock at 5 or 14 minutes.
    act(() => jest.advanceTimersByTime(minutes(14)));
    expect(onLock).not.toHaveBeenCalled();
    // A forgotten round still goes back to the picker.
    act(() => jest.advanceTimersByTime(minutes(1) + 1000));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    act(() => round.unmount());
    expect(isAutoLockStretched()).toBe(false);
  });

  it('a touch during the round restarts the long clock', () => {
    const onLock = jest.fn();
    const release = stretchAutoLock();
    const tree = mount({ onLock });
    act(() => jest.advanceTimersByTime(minutes(10)));
    act(() => noteActivity());
    act(() => jest.advanceTimersByTime(minutes(10)));
    expect(onLock).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(minutes(5) + 1000));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    release();
  });

  it('back to the normal time once the round leaves the screen', () => {
    const onLock = jest.fn();
    let round!: ReactTestRenderer;
    act(() => {
      round = create(<RoundProbe active />);
    });
    const tree = mount({ onLock });
    act(() => jest.advanceTimersByTime(minutes(6)));
    expect(onLock).not.toHaveBeenCalled();
    // Round over (scoreboard): already idle past 5 minutes → locks right away.
    act(() => round.update(<RoundProbe active={false} />));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    act(() => round.unmount());
  });

  it('the background keeps the normal time, also during a round', () => {
    const onLock = jest.fn();
    const release = stretchAutoLock();
    const tree = mount({ onLock });
    act(() => appStateListener?.('background'));
    jest.setSystemTime(Date.now() + minutes(6));
    act(() => appStateListener?.('active'));
    expect(onLock).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    release();
    release(); // a second call is harmless
    expect(isAutoLockStretched()).toBe(false);
  });
});
