import { QueryClient } from '@tanstack/react-query';

import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { AuthPayload, PickerProfile } from '@/api/types';
import { useChallengeDrafts } from '@/challenges/drafts';
import { queryClient } from '@/api/queryClient';
import { useReferralStore } from '@/features/billing/referral';
import { useChatDraft } from '@/features/chat/draft';
import { useChatOutbox } from '@/features/chat/outbox';
import { forgetSentPushToken } from '@/features/notifications/push';
import { useFtueRun } from '@/features/onboarding/hooks';
import { useAnswerQueue } from '@/features/play/answerQueue';
import { beginSwitch } from '@/features/sharedDevice/hooks';
import { useSupportDraft } from '@/features/support/draft';
import { useSession } from '@/store/session';
import { isDeviceKeyCall, takesSharedDeviceKey, useSharedDevice } from '@/store/sharedDevice';

const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: (k: string) => Promise.resolve(mockSecure.get(k) ?? null),
  setItemAsync: (k: string, v: string) => Promise.resolve(void mockSecure.set(k, v)),
  deleteItemAsync: (k: string) => Promise.resolve(void mockSecure.delete(k)),
}));
jest.mock('@/features/notifications/push', () => ({
  forgetSentPushToken: jest.fn(),
  unregisterPushToken: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/features/billing/store', () => ({ store: { reset: () => Promise.resolve() } }));

/** Just enough of a fetch Response for `apiRequest`. */
function respond(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

let fetchMock: jest.Mock;
beforeEach(() => {
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  useSession.setState({ token: null, signedInAt: null });
  useSharedDevice.setState({ key: null, switchingTo: null });
});

// The app's query client keeps garbage-collection timers for seeded data: drop them.
afterAll(() => queryClient.clear());

describe('device key header', () => {
  it('knows which calls take the key and which go without the bearer token', () => {
    expect(takesSharedDeviceKey('/shared-device')).toBe(true);
    expect(takesSharedDeviceKey('/shared-device/switch')).toBe(true);
    expect(takesSharedDeviceKey('/auth/login')).toBe(true);
    expect(takesSharedDeviceKey('/auth/code')).toBe(true);
    expect(takesSharedDeviceKey('/auth/social/google')).toBe(true);
    expect(takesSharedDeviceKey('/auth/join')).toBe(false);
    expect(takesSharedDeviceKey('/me')).toBe(false);
    expect(takesSharedDeviceKey('/family/shared-devices')).toBe(false);
    expect(isDeviceKeyCall('/shared-device/setup-pin')).toBe(true);
    expect(isDeviceKeyCall('/auth/login')).toBe(false);
  });

  it('sends X-Shared-Device-Key without the bearer token to /shared-device', async () => {
    useSharedDevice.setState({ key: 'sdk_abc' });
    useSession.setState({ token: 'old-token' });
    fetchMock.mockReturnValueOnce(respond(200, { data: {} }));
    await api.get('/shared-device');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['X-Shared-Device-Key']).toBe('sdk_abc');
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('sends it with a real sign-in, never with other calls', async () => {
    useSharedDevice.setState({ key: 'sdk_abc' });
    fetchMock.mockReturnValue(respond(200, { data: {} }));
    await api.post('/auth/code', { code: 'X' });
    expect(fetchMock.mock.calls[0][1].headers['X-Shared-Device-Key']).toBe('sdk_abc');
    useSession.setState({ token: 'tok' });
    await api.get('/me');
    expect(fetchMock.mock.calls[1][1].headers['X-Shared-Device-Key']).toBeUndefined();
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer tok');
  });

  it('forgets the key on 401 shared_device_invalid', async () => {
    useSharedDevice.setState({ key: 'sdk_gone' });
    fetchMock.mockReturnValueOnce(
      respond(401, { message: 'Unknown device', code: 'shared_device_invalid' }),
    );
    await expect(api.get('/shared-device')).rejects.toMatchObject({
      code: 'shared_device_invalid',
    });
    expect(useSharedDevice.getState().key).toBeNull();
  });

  it('an expired profile token signs out but keeps the key (picker shows)', async () => {
    useSharedDevice.setState({ key: 'sdk_abc' });
    useSession.setState({ token: 'expired' });
    fetchMock.mockReturnValueOnce(respond(401, { message: 'No', code: 'unauthenticated' }));
    await expect(api.get('/me')).rejects.toBeTruthy();
    expect(useSession.getState().token).toBeNull();
    expect(useSharedDevice.getState().key).toBe('sdk_abc');
  });
});

const sam: PickerProfile = {
  member_id: 7,
  nickname: 'Sam',
  avatar: 'fox',
  role: 'member',
  age_band: 'child',
  is_child: true,
  theme: 'jungle',
  lock: 'open',
  setup_with: [],
  admin_pin_unlocks: false,
  locked_until: null,
};

const payload = {
  token: 'sam-token',
  user: { id: 3, display_name: 'Sam' },
  member: { id: 7, nickname: 'Sam' },
  family: { id: 1 },
  policy: { tier: 'family' },
  shared_device: { id: 2, name: 'Tablet' },
} as unknown as AuthPayload;

describe('beginSwitch', () => {
  it('clears everything of the previous member, then signs in the next one', () => {
    const client = new QueryClient();
    // Previous member (Mom): cached server data and client stores.
    client.setQueryData(queryKeys.me, { user: { id: 1, display_name: 'Mom' } });
    client.setQueryData(queryKeys.family, { members: [] });
    client.setQueryData(queryKeys.chatMessages, { pages: [] });
    client.setQueryData(queryKeys.onboarding, { flow: 'owner' });
    client.setQueryData(queryKeys.health, { status: 'ok' });
    useAnswerQueue.setState({
      items: [
        { sessionId: 1, body: { session_item_id: 2, response: {}, time_ms: 900 }, queuedAt: 1 },
      ],
    });
    useChallengeDrafts.getState().set('sudoku:5', { grid: [] });
    useChatDraft.getState().setText('secret note');
    useChatOutbox.setState({ items: [{ clientId: 'c1' } as never] });
    useSupportDraft.setState({ message: 'help', topic: 'billing' });
    useReferralStore.setState({ code: 'MOM10' } as never);
    useFtueRun.setState({ shown: ['1:tip_play'] });
    useSession.setState({ token: null, signedInAt: null });

    beginSwitch(client, payload, sam);

    // Nothing of Mom is left in the cache; public data stays.
    expect(client.getQueryData(queryKeys.family)).toBeUndefined();
    expect(client.getQueryData(queryKeys.chatMessages)).toBeUndefined();
    expect(client.getQueryData(queryKeys.onboarding)).toBeUndefined();
    expect(client.getQueryData(queryKeys.health)).toEqual({ status: 'ok' });
    // Stores reset.
    expect(useAnswerQueue.getState().items).toEqual([]);
    expect(useChallengeDrafts.getState().drafts).toEqual({});
    expect(useChatDraft.getState().text).toBe('');
    expect(useChatOutbox.getState().items).toEqual([]);
    expect(useSupportDraft.getState().message).toBe('');
    expect(useFtueRun.getState().shown).toEqual([]);
    expect(forgetSentPushToken).toHaveBeenCalled();
    // Sam is signed in (not "fresh": a switch, not a real sign-in), loading screen up.
    expect(useSession.getState().token).toBe('sam-token');
    expect(useSession.getState().signedInAt).toBeNull();
    expect(useSharedDevice.getState().switchingTo).toEqual({
      memberId: 7,
      nickname: 'Sam',
      avatar: 'fox',
      theme: 'jungle',
    });
    // `me` is seeded in the app's query client from the payload (no token in it).
    expect(queryClient.getQueryData(queryKeys.me)).toMatchObject({
      member: { id: 7 },
      shared_device: { id: 2 },
    });
    expect(queryClient.getQueryData<{ token?: string }>(queryKeys.me)?.token).toBeUndefined();
    client.clear();
  });
});
