import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ApiError } from '@/api/client';
import type { PlaySession, SessionPayload } from '@/api/types';
import { stepAction } from '@/features/onboarding/flows';
import {
  isWarmup,
  startWarmup,
  useStartWarmup,
  warmupDestination,
  warmupFallbackReason,
} from '@/features/onboarding/warmup';
import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';

const mockPost = jest.fn();
const mockSeed = jest.fn();
jest.mock('@/features/play/api', () => ({
  postStartSession: (...args: unknown[]) => mockPost(...args),
  seedStartedSession: (...args: unknown[]) => mockSeed(...args),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// Query notifications synchronously (inside act), not on a later timer.
notifyManager.setScheduler((cb) => cb());

const session = (over: Partial<PlaySession> = {}): PlaySession => ({
  id: 41,
  category_id: 7,
  status: 'active',
  target_points: 2,
  blunder_cap: 2,
  mistakes: 0,
  points: 0,
  answered: 0,
  second_chances_used: 0,
  second_chance: { free_remaining_today: 0, ad_available: false, redemption_available: false },
  started_at: '2026-12-12T10:00:00Z',
  completed_at: null,
  mode: 'warmup',
  ...over,
});
const payload: SessionPayload = { session: session(), items: [] };

const apiError = (status: number, code: string) => new ApiError(status, code, code);

beforeEach(() => {
  mockPost.mockReset();
  mockSeed.mockReset();
  (router.push as jest.Mock).mockReset();
});

describe('startWarmup', () => {
  it('asks the server for a warm-up (no category: the server picks it)', async () => {
    const post = jest.fn().mockResolvedValue(payload);
    await expect(startWarmup(post)).resolves.toEqual({ kind: 'warmup', payload });
    expect(post).toHaveBeenCalledWith({ mode: 'warmup' });
  });

  it('falls back when the first game is already done or nothing fits (409)', async () => {
    const post = jest.fn().mockRejectedValue(apiError(409, 'warmup_unavailable'));
    await expect(startWarmup(post)).resolves.toEqual({ kind: 'fallback', reason: 'unavailable' });
  });

  it('falls back on an older server that wants a category_id (422) or lacks the route (404)', async () => {
    await expect(
      startWarmup(jest.fn().mockRejectedValue(apiError(422, 'validation_failed'))),
    ).resolves.toEqual({ kind: 'fallback', reason: 'oldServer' });
    await expect(
      startWarmup(jest.fn().mockRejectedValue(apiError(404, 'not_found'))),
    ).resolves.toEqual({ kind: 'fallback', reason: 'oldServer' });
  });

  it('never throws: offline, 5xx or anything else also opens the picker', async () => {
    await expect(
      startWarmup(jest.fn().mockRejectedValue(apiError(0, 'network_error'))),
    ).resolves.toEqual({ kind: 'fallback', reason: 'error' });
    await expect(startWarmup(jest.fn().mockRejectedValue(new Error('boom')))).resolves.toEqual({
      kind: 'fallback',
      reason: 'error',
    });
    expect(warmupFallbackReason(apiError(500, 'server_error'))).toBe('error');
  });
});

describe('warmupDestination / isWarmup', () => {
  it('opens the warm-up session, or the category picker as the fallback', () => {
    expect(warmupDestination({ kind: 'warmup', payload })).toEqual({
      pathname: '/play/[session]',
      params: { session: '41' },
    });
    expect(warmupDestination({ kind: 'fallback', reason: 'unavailable' })).toBe('/play');
  });

  it('reads the session mode (absent on older servers = normal)', () => {
    expect(isWarmup(session())).toBe(true);
    expect(isWarmup(session({ mode: 'normal' }))).toBe(false);
    expect(isWarmup(session({ mode: undefined }))).toBe(false);
    expect(isWarmup(undefined)).toBe(false);
  });

  it('is what the "first game" step does in every flow that has it', () => {
    for (const flow of ['owner', 'member', 'student'] as const) {
      expect(stepAction('first_game', flow)).toEqual({ kind: 'warmup' });
    }
  });
});

describe('useStartWarmup', () => {
  let cleanup: (() => void) | null = null;
  afterEach(() => {
    cleanup?.();
    cleanup = null;
  });

  function setup() {
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
    });
    const hook: { current?: ReturnType<typeof useStartWarmup> } = {};
    function Probe() {
      hook.current = useStartWarmup();
      return null;
    }
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      );
    });
    cleanup = () => {
      act(() => renderer.unmount());
      client.clear();
    };
    return hook;
  }

  it('seeds the session cache and opens the warm-up', async () => {
    mockPost.mockResolvedValue(payload);
    const hook = setup();
    await act(async () => hook.current!.start());
    expect(mockSeed).toHaveBeenCalledWith(payload);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/play/[session]',
      params: { session: '41' },
    });
    expect(hook.current!.starting).toBe(false);
  });

  it('silently opens the normal category picker when the server rejects the warm-up', async () => {
    mockPost.mockRejectedValue(apiError(409, 'warmup_unavailable'));
    const hook = setup();
    await act(async () => hook.current!.start());
    expect(mockSeed).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/play');
  });

  it('ignores a second tap while the warm-up is being prepared', async () => {
    let resolve!: (p: SessionPayload) => void;
    mockPost.mockReturnValue(new Promise<SessionPayload>((r) => (resolve = r)));
    const hook = setup();
    act(() => hook.current!.start());
    expect(hook.current!.starting).toBe(true);
    act(() => hook.current!.start());
    await act(async () => resolve(payload));
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});

describe('warm-up copy', () => {
  const keys = [
    'starting',
    'doneTitle',
    'doneNoPoints',
    'doneBody',
    'playFull',
    'backHome',
    'intro_one',
    'intro_other',
    'donePoints_one',
    'donePoints_other',
  ];

  it.each([
    ['en', en],
    ['fr', fr],
  ])('%s has every warm-up key', (_lang, locale) => {
    const warmup = locale.onboarding.warmup as Record<string, string>;
    for (const key of keys) expect(warmup[key]).toEqual(expect.any(String));
    expect(warmup.intro_other).toContain('{{count}}');
    expect(warmup.donePoints_other).toContain('{{count}}');
  });

  it('French has the _many forms and no inclusive "·e" spellings', () => {
    const warmup = fr.onboarding.warmup as Record<string, string>;
    expect(warmup.intro_many).toBeDefined();
    expect(warmup.donePoints_many).toBeDefined();
    const all = [
      ...Object.values(warmup),
      fr.onboarding.steps.firstGame,
      fr.onboarding.steps.firstGameKid,
      fr.onboarding.hints.firstGame,
    ];
    for (const text of all) expect(text).not.toMatch(/·/);
  });

  it('the checklist step says the first game is quick', () => {
    expect(en.onboarding.steps.firstGame).toMatch(/quick warm-up/i);
    expect(fr.onboarding.steps.firstGame).toMatch(/échauffement/i);
    expect(en.onboarding.hints.firstGame).toMatch(/easy questions/i);
  });
});
