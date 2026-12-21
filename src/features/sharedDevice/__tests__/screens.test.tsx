import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { ApiError } from '@/api/client';
import type {
  AuthPayload,
  MePayload,
  Member,
  PickerProfile,
  SharedDevicePicker,
} from '@/api/types';
import * as sdApi from '@/features/sharedDevice/api';
import { FamilyDeviceSection } from '@/features/sharedDevice/components/FamilyDeviceSection';
import { MemberPinSection } from '@/features/sharedDevice/components/MemberPinSection';
import { MyPinSection } from '@/features/sharedDevice/components/MyPinSection';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { PinPad } from '@/features/sharedDevice/components/PinPad';
import { SharedDevicesSection } from '@/features/sharedDevice/components/SharedDevicesSection';
import { CreatePinScreen } from '@/features/sharedDevice/screens/CreatePinScreen';
import { PickerScreen } from '@/features/sharedDevice/screens/PickerScreen';
import { useSession } from '@/store/session';
import { useSharedDevice } from '@/store/sharedDevice';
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
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-device', () => ({ modelName: 'iPad Air' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
    i18n: { language: 'en' },
  }),
}));
jest.mock('@/features/help/HelpLink', () => ({ HelpLink: () => null }));
jest.mock('@/features/notifications/push', () => ({
  forgetSentPushToken: jest.fn(),
  unregisterPushToken: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/features/play/answerQueue', () => ({
  flushAnswerQueue: jest.fn(() => Promise.resolve()),
  useAnswerQueue: { getState: () => ({ clear: jest.fn() }) },
}));
jest.mock('@/features/app/resetMemberState', () => ({ resetMemberState: jest.fn() }));
jest.mock('@/features/sharedDevice/api', () => ({
  fetchPicker: jest.fn(),
  postSwitch: jest.fn(),
  postSetupPin: jest.fn(),
  putMyPin: jest.fn(),
  putMemberPin: jest.fn(),
  deleteMemberPin: jest.fn(),
  fetchSharedDevices: jest.fn(),
  postSharedDevice: jest.fn(),
  patchSharedDevice: jest.fn(),
  deleteSharedDevice: jest.fn(),
}));

const mockAuth: { me: MePayload | undefined; signOut: jest.Mock } = {
  me: undefined,
  signOut: jest.fn(),
};
jest.mock('@/features/auth/hooks', () => ({
  useMe: () => ({ data: mockAuth.me }),
  useIsAdmin: () => mockAuth.me?.member?.role === 'admin',
  useSignOut: () => ({ mutate: mockAuth.signOut, isPending: false }),
  storeAuthPayload: jest.fn(),
}));

const api = sdApi as jest.Mocked<typeof sdApi>;
const { resetMemberState } = jest.requireMock('@/features/app/resetMemberState') as {
  resetMemberState: jest.Mock;
};
const { storeAuthPayload } = jest.requireMock('@/features/auth/hooks') as {
  storeAuthPayload: jest.Mock;
};

const mounted: { tree: ReactTestRenderer; client: QueryClient }[] = [];

function render(ui: ReactNode): ReactTestRenderer {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={client}>
        <ThemeProvider themeKey="modern" schemePreference="light" textScale={1} reducedMotion>
          {ui}
        </ThemeProvider>
      </QueryClientProvider>,
    );
  });
  mounted.push({ tree, client });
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

const flush = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

/** Lay out every measured container (pads and grids render once they know their width). */
async function layout(tree: ReactTestRenderer) {
  for (let i = 0; i < 3; i++) {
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
}

async function settle(tree: ReactTestRenderer) {
  for (let i = 0; i < 6; i++) await flush();
  await layout(tree);
}

/** The pressable host element with this accessibility label. */
function byLabel(tree: ReactTestRenderer, label: string): ReactTestInstance {
  const found = tree.root.findAll(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
  if (!found.length) throw new Error(`No button "${label}" in: ${texts(tree)}`);
  return found[0];
}

/** A Button by its title text. */
function byTitle(tree: ReactTestRenderer, title: string): ReactTestInstance {
  const found = tree.root.findAll(
    (n) => n.props.title === title && typeof n.props.onPress === 'function',
  );
  if (!found.length) throw new Error(`No button "${title}" in: ${texts(tree)}`);
  return found[0];
}

const press = async (node: ReactTestInstance) => {
  await act(async () => {
    node.props.onPress();
  });
  await flush();
};

async function typePin(tree: ReactTestRenderer, pin: string, submit = true) {
  for (const d of pin) await press(byLabel(tree, d));
  if (submit) await press(byLabel(tree, 'pin.pad.submit'));
}

const isDisabled = (node: ReactTestInstance) => !!node.props.disabled;

afterEach(() => {
  mounted.splice(0).forEach(({ tree, client }) => {
    act(() => tree.unmount());
    client.clear();
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.me = undefined;
  useSession.setState({ token: null, signedInAt: null });
  useSharedDevice.setState({
    key: 'sdk_test',
    switchingTo: null,
    signInNext: false,
    resetPin: null,
  });
});

// ---------------------------------------------------------------------------

describe('PinPad', () => {
  function Harness({ onSubmit, shakeKey = 0 }: { onSubmit: jest.Mock; shakeKey?: number }) {
    const { useState } = jest.requireActual<typeof import('react')>('react');
    const [value, setValue] = useState('');
    return (
      <PinPad
        value={value}
        onChange={setValue}
        onSubmit={onSubmit}
        label="PIN for Sam"
        shakeKey={shakeKey}
        testID="pad"
      />
    );
  }

  it('enables submit at 4 digits, stops at 8, deletes, and never shows the digits', async () => {
    const onSubmit = jest.fn();
    const tree = render(<Harness onSubmit={onSubmit} />);
    await layout(tree);
    expect(isDisabled(byLabel(tree, 'pin.pad.submit'))).toBe(true);
    await typePin(tree, '135', false);
    expect(isDisabled(byLabel(tree, 'pin.pad.submit'))).toBe(true);
    await press(byLabel(tree, '7'));
    expect(isDisabled(byLabel(tree, 'pin.pad.submit'))).toBe(false);
    await typePin(tree, '24680', false); // 9 digits typed, 8 kept
    const dots = tree.root.findByProps({ testID: 'pad-dots' });
    expect(dots.props.accessibilityLabel).toBe('PIN for Sam. pin.pad.digitsEntered {"count":8}');
    expect(isDisabled(byLabel(tree, '0'))).toBe(true);
    // The digits are never rendered as text.
    expect(texts(tree)).not.toMatch(/1357/);
    await press(byLabel(tree, 'pin.pad.delete'));
    expect(dots.props.accessibilityLabel).toContain('{"count":7}');
    await press(byLabel(tree, 'pin.pad.submit'));
    expect(onSubmit).toHaveBeenCalledWith('1357246');
  });
});

describe('NewPinFlow', () => {
  it('checks the rule right away, asks twice and reports a mismatch', async () => {
    const onComplete = jest.fn();
    const tree = render(<NewPinFlow onComplete={onComplete} testID="np" />);
    await layout(tree);
    await typePin(tree, '1234');
    expect(texts(tree)).toContain('pin.problem.sequence');
    await typePin(tree, '0000');
    expect(texts(tree)).toContain('pin.problem.same');
    await typePin(tree, '2580');
    expect(texts(tree)).toContain('pin.confirmNew');
    await typePin(tree, '2581');
    expect(texts(tree)).toContain('pin.mismatch');
    expect(onComplete).not.toHaveBeenCalled();
    await typePin(tree, '2580');
    await typePin(tree, '2580');
    expect(onComplete).toHaveBeenCalledWith('2580');
  });

  it("shows the server's 422 message and starts over", async () => {
    const onComplete = jest.fn();
    const tree = render(<NewPinFlow onComplete={onComplete} />);
    await layout(tree);
    const error = new ApiError(422, 'x', 'validation_failed', {}, { pin: ['Pick a harder PIN.'] });
    act(() => {
      tree.update(
        <QueryClientProvider client={mounted[0].client}>
          <ThemeProvider themeKey="modern" schemePreference="light" textScale={1} reducedMotion>
            <NewPinFlow onComplete={onComplete} error={error} />
          </ThemeProvider>
        </QueryClientProvider>,
      );
    });
    expect(texts(tree)).toContain('Pick a harder PIN.');
    expect(texts(tree)).toContain('pin.enterNew');
  });
});

// ---------------------------------------------------------------------------

const prof = (over: Partial<PickerProfile> & Pick<PickerProfile, 'member_id' | 'nickname'>) =>
  ({
    avatar: 'fox',
    role: 'member',
    age_band: 'child',
    is_child: true,
    theme: 'jungle',
    lock: 'open',
    setup_with: [],
    admin_pin_unlocks: false,
    locked_until: null,
    ...over,
  }) as PickerProfile;

const MOM = prof({ member_id: 1, nickname: 'Mom', role: 'admin', theme: 'modern', lock: 'pin' });
const DAD = prof({
  member_id: 2,
  nickname: 'Dad',
  role: 'admin',
  lock: 'setup',
  setup_with: ['sign_in'],
});
const SAM = prof({ member_id: 7, nickname: 'Sam' });
const LEA = prof({ member_id: 8, nickname: 'Léa', lock: 'pin', admin_pin_unlocks: true });
const MAX = prof({
  member_id: 9,
  nickname: 'Max',
  lock: 'pin',
  locked_until: '2099-01-01T00:00:00Z',
});

function pickerData(profiles: PickerProfile[], tier = 'family'): SharedDevicePicker {
  return {
    shared_device: {
      id: 2,
      name: 'Tablet',
      platform: 'android',
      created_at: '',
      created_by_member_id: 1,
      last_switch_at: null,
      current_member_id: null,
    },
    family: { id: 1, name: 'The Golshans', tier },
    auto_lock_minutes: 5,
    profiles,
  };
}

const AUTH = { token: 'sam-token', user: {}, member: { id: 7 } } as unknown as AuthPayload;

describe('PickerScreen', () => {
  it('renders each profile with its lock state', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM, DAD, SAM, LEA, MAX]));
    const tree = render(<PickerScreen />);
    await settle(tree);
    expect(texts(tree)).toContain('picker.title');
    for (const [label] of [
      ['picker.a11yPin {"name":"Mom"}'],
      ['picker.a11ySetup {"name":"Dad"}'],
      ['picker.a11yOpen {"name":"Sam"}'],
      ['picker.a11yPin {"name":"Léa"}'],
      ['picker.a11yLocked {"name":"Max"}'],
    ]) {
      expect(byLabel(tree, label)).toBeTruthy();
    }
    expect(texts(tree)).toContain('picker.new');
    expect(texts(tree)).toContain('picker.locked');
    // A family of five has no search field; the picker's auto-lock is kept as a fallback.
    expect(texts(tree)).not.toContain('picker.search');
    expect(useSharedDevice.getState().pickerAutoLockMinutes).toBe(5);
  });

  it('shows a search field for a class and filters by name', async () => {
    const students = Array.from({ length: 36 }, (_, i) =>
      prof({ member_id: 100 + i, nickname: i === 5 ? 'Zoé' : `Student ${i}`, lock: 'pin' }),
    );
    api.fetchPicker.mockResolvedValue(pickerData([MOM, ...students], 'classroom'));
    const tree = render(<PickerScreen />);
    await settle(tree);
    const field = tree.root.findAll((n) => n.props.label === 'picker.search')[0];
    expect(field).toBeTruthy();
    await act(async () => field.props.onChangeText('zoe'));
    await layout(tree);
    expect(byLabel(tree, 'picker.a11yPin {"name":"Zoé"}')).toBeTruthy();
    expect(() => byLabel(tree, 'picker.a11yPin {"name":"Student 1"}')).toThrow();
  });

  it('switches to an open profile with one tap (state cleared first)', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM, SAM]));
    api.postSwitch.mockResolvedValue(AUTH);
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11yOpen {"name":"Sam"}'));
    await settle(tree);
    expect(api.postSwitch).toHaveBeenCalledWith({ member_id: 7 });
    expect(resetMemberState).toHaveBeenCalled();
    expect(storeAuthPayload).toHaveBeenCalledWith(AUTH, false);
    expect(useSharedDevice.getState().switchingTo).toMatchObject({ memberId: 7, nickname: 'Sam' });
    expect(resetMemberState.mock.invocationCallOrder[0]).toBeLessThan(
      storeAuthPayload.mock.invocationCallOrder[0],
    );
  });

  it('asks for the PIN, shakes on a wrong one with attempts left, then switches', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM, SAM]));
    api.postSwitch.mockRejectedValueOnce(
      new ApiError(422, 'Wrong', 'pin_incorrect', { message: 'Wrong', attempts_left: 2 }),
    );
    api.postSwitch.mockResolvedValueOnce(AUTH);
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11yPin {"name":"Mom"}'));
    await settle(tree);
    expect(texts(tree)).toContain('unlock.title {"name":"Mom"}');
    await typePin(tree, '2580');
    await settle(tree);
    expect(api.postSwitch).toHaveBeenLastCalledWith({ member_id: 1, pin: '2580' });
    expect(texts(tree)).toContain('pin.wrong {"count":2}');
    await typePin(tree, '2468');
    await settle(tree);
    expect(api.postSwitch).toHaveBeenLastCalledWith({ member_id: 1, pin: '2468' });
    expect(storeAuthPayload).toHaveBeenCalledWith(AUTH, false);
  });

  it('counts down on pin_locked and keeps the pad off', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM]));
    api.postSwitch.mockRejectedValueOnce(
      new ApiError(429, 'Locked', 'pin_locked', { retry_after: 300 }, {}, 300),
    );
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11yPin {"name":"Mom"}'));
    await settle(tree);
    await typePin(tree, '2580');
    await settle(tree);
    expect(texts(tree)).toContain('pin.lockedTitle');
    expect(texts(tree)).toMatch(/lockout\.tryAgainClock \{"time":"(5:00|4:5\d)"\}/);
    expect(isDisabled(byLabel(tree, '1'))).toBe(true);
  });

  it('a locked profile from the picker shows the countdown right away', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MAX]));
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11yLocked {"name":"Max"}'));
    await settle(tree);
    expect(texts(tree)).toContain('pin.lockedTitle');
    expect(isDisabled(byLabel(tree, '1'))).toBe(true);
  });

  it("opens a child's profile with a parent's PIN (unlock_member_id)", async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM, LEA]));
    api.postSwitch.mockResolvedValue(AUTH);
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11yPin {"name":"Léa"}'));
    await settle(tree);
    await press(byTitle(tree, 'unlock.parentButton'));
    await settle(tree);
    expect(texts(tree)).toContain('unlock.parentPrompt {"name":"Mom"}');
    await typePin(tree, '9753');
    await settle(tree);
    expect(api.postSwitch).toHaveBeenCalledWith({ member_id: 8, pin: '9753', unlock_member_id: 1 });
  });

  it('sends an adult without a PIN to sign in for real', async () => {
    api.fetchPicker.mockResolvedValue(pickerData([MOM, DAD]));
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11ySetup {"name":"Dad"}'));
    await settle(tree);
    expect(texts(tree)).toContain('setup.adultBody');
    await press(byTitle(tree, 'setup.signIn'));
    expect(router.push).toHaveBeenCalledWith('/login');
    await press(byTitle(tree, 'setup.signInCode'));
    expect(router.push).toHaveBeenCalledWith('/code');
  });

  it("sets up a student with the teacher's PIN, then the student's new PIN twice", async () => {
    const ZOE = prof({
      member_id: 50,
      nickname: 'Zoé',
      lock: 'setup',
      setup_with: ['sign_in_code', 'admin_pin'],
    });
    api.fetchPicker.mockResolvedValue(pickerData([MOM, ZOE], 'classroom'));
    api.postSetupPin.mockResolvedValue(AUTH);
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11ySetup {"name":"Zoé"}'));
    await settle(tree);
    expect(byTitle(tree, 'setup.codeCard')).toBeTruthy();
    await press(byTitle(tree, 'setup.teacherPin'));
    await settle(tree);
    expect(texts(tree)).toContain('setup.teacherPrompt {"name":"Mom"}');
    await typePin(tree, '9753');
    await settle(tree);
    expect(texts(tree)).toContain('setup.studentNew {"name":"Zoé"}');
    await typePin(tree, '1470');
    await settle(tree);
    await typePin(tree, '1470');
    await settle(tree);
    expect(api.postSetupPin).toHaveBeenCalledWith({
      member_id: 50,
      unlock_member_id: 1,
      unlock_pin: '9753',
      pin: '1470',
      pin_confirmation: '1470',
    });
    expect(storeAuthPayload).toHaveBeenCalledWith(AUTH, false);
  });

  it("goes back to the teacher's PIN when it was wrong", async () => {
    const ZOE = prof({
      member_id: 50,
      nickname: 'Zoé',
      lock: 'setup',
      setup_with: ['sign_in_code', 'admin_pin'],
    });
    api.fetchPicker.mockResolvedValue(pickerData([MOM, ZOE], 'classroom'));
    api.postSetupPin.mockRejectedValue(
      new ApiError(422, 'Wrong', 'pin_incorrect', { attempts_left: 4 }),
    );
    const tree = render(<PickerScreen />);
    await settle(tree);
    await press(byLabel(tree, 'picker.a11ySetup {"name":"Zoé"}'));
    await settle(tree);
    await press(byTitle(tree, 'setup.teacherPin'));
    await settle(tree);
    await typePin(tree, '9753');
    await settle(tree);
    await typePin(tree, '1470');
    await settle(tree);
    await typePin(tree, '1470');
    await settle(tree);
    expect(texts(tree)).toContain('setup.teacherPrompt {"name":"Mom"}');
    expect(texts(tree)).toContain('pin.wrong {"count":4}');
  });

  it('"Forgot PIN?" from a profile opens the sign-in screen once', async () => {
    useSharedDevice.setState({ signInNext: true });
    api.fetchPicker.mockResolvedValue(pickerData([MOM]));
    const tree = render(<PickerScreen />);
    await settle(tree);
    expect(router.push).toHaveBeenCalledWith('/login');
    expect(useSharedDevice.getState().signInNext).toBe(false);
  });
});

// ---------------------------------------------------------------------------

function member(over: Partial<Member> = {}): Member {
  return {
    id: 1,
    user_id: 1,
    nickname: 'Mom',
    avatar: 'owl-mom',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    difficulty_override: null,
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: null },
    default_ui_theme: 'modern',
    status: 'active',
    joined_at: '',
    pin: { set: true, managed_by: 'self', locked_until: null, can_change_own: true },
    ...over,
  } as Member;
}

function meFor(m: Member, opts: { shared?: boolean; tier?: string; purchases?: boolean } = {}) {
  return {
    user: { id: m.user_id, display_name: m.nickname, avatar: m.avatar },
    member: m,
    family: { id: 1, name: 'Fam', tier: opts.tier ?? 'family' },
    policy: {
      purchases_allowed: opts.purchases ?? true,
      shared_devices: { auto_lock_minutes: 5, max: 3 },
    },
    shared_device: opts.shared
      ? {
          id: 2,
          name: 'Living room tablet',
          platform: 'android',
          created_at: '',
          created_by_member_id: 1,
          last_switch_at: null,
          current_member_id: 1,
        }
      : null,
  } as unknown as MePayload;
}

describe('MyPinSection', () => {
  it('a family child or teen only sees that a parent manages it', () => {
    const tree = render(
      <MyPinSection
        member={member({
          role: 'member',
          pin: { set: true, managed_by: 'admin', locked_until: null, can_change_own: false },
        })}
      />,
    );
    expect(texts(tree)).toContain('pin.managedByParent');
    expect(() => byTitle(tree, 'pin.change')).toThrow();
  });

  it('changes my PIN with the current one', async () => {
    api.putMyPin.mockResolvedValue(member());
    const tree = render(<MyPinSection member={member()} />);
    await press(byTitle(tree, 'pin.change'));
    await layout(tree);
    expect(texts(tree)).toContain('pin.enterCurrent');
    await typePin(tree, '9753');
    await layout(tree);
    await typePin(tree, '2580');
    await typePin(tree, '2580');
    await settle(tree);
    expect(api.putMyPin).toHaveBeenCalledWith({
      pin: '2580',
      pin_confirmation: '2580',
      current_pin: '9753',
    });
    expect(texts(tree)).toContain('pin.saved');
  });

  it('skips the current PIN right after a real sign-in (fresh token)', async () => {
    useSession.setState({ signedInAt: Date.now() });
    api.putMyPin.mockResolvedValue(member());
    const tree = render(<MyPinSection member={member()} />);
    await press(byTitle(tree, 'pin.change'));
    await layout(tree);
    expect(texts(tree)).not.toContain('pin.enterCurrent');
    await typePin(tree, '2580');
    await typePin(tree, '2580');
    await settle(tree);
    expect(api.putMyPin).toHaveBeenCalledWith({ pin: '2580', pin_confirmation: '2580' });
  });

  it('"Forgot PIN?" explains and signs out to the sign-in screen', async () => {
    const tree = render(<MyPinSection member={member()} />);
    await press(byTitle(tree, 'pin.forgot'));
    expect(texts(tree)).toContain('pin.forgotBody');
    await press(byTitle(tree, 'pin.signInAgain'));
    expect(useSharedDevice.getState().signInNext).toBe(true);
    // After the new sign-in the app opens "Choose a new PIN" for this member (`pinGate`).
    expect(useSharedDevice.getState().resetPin).toEqual({
      memberId: member().id,
      requestedAt: expect.any(Number),
    });
    expect(mockAuth.signOut).toHaveBeenCalled();
  });
});

describe('MemberPinSection', () => {
  const child = (pin: Member['pin']) =>
    member({ id: 8, nickname: 'Léa', role: 'member', age_band: 'child', is_child: true, pin });

  it('family plan child without a PIN: Set PIN (open profile)', async () => {
    api.putMemberPin.mockResolvedValue(child(undefined));
    const tree = render(
      <MemberPinSection
        member={child({ set: false, managed_by: null, locked_until: null, can_change_own: false })}
        tier="family"
        isSelf={false}
      />,
    );
    expect(texts(tree)).toContain('pin.memberOpen');
    expect(() => byTitle(tree, 'pin.remove')).toThrow();
    await press(byTitle(tree, 'pin.set'));
    await layout(tree);
    await typePin(tree, '2580');
    await typePin(tree, '2580');
    await settle(tree);
    expect(api.putMemberPin).toHaveBeenCalledWith(8, { pin: '2580', pin_confirmation: '2580' });
  });

  it('family plan child with a PIN: Change and Remove (confirmed), lock shown', async () => {
    api.deleteMemberPin.mockResolvedValue(child(undefined));
    const tree = render(
      <MemberPinSection
        member={child({
          set: true,
          managed_by: 'admin',
          locked_until: '2099-01-01T10:00:00Z',
          can_change_own: false,
        })}
        tier="big_clan"
        isSelf={false}
      />,
    );
    expect(texts(tree)).toContain('pin.memberSetByAdmin');
    expect(texts(tree)).toContain('pin.lockedUntil');
    expect(byTitle(tree, 'pin.change')).toBeTruthy();
    await press(byTitle(tree, 'pin.remove'));
    expect(api.deleteMemberPin).not.toHaveBeenCalled();
    await press(byTitle(tree, 'pin.confirmClear'));
    await settle(tree);
    expect(api.deleteMemberPin).toHaveBeenCalledWith(8);
  });

  it('Classroom student: Reset PIN only', () => {
    const tree = render(
      <MemberPinSection
        member={child({ set: true, managed_by: 'self', locked_until: null, can_change_own: true })}
        tier="classroom"
        isSelf={false}
      />,
    );
    expect(byTitle(tree, 'pin.reset')).toBeTruthy();
    expect(() => byTitle(tree, 'pin.change')).toThrow();
    expect(() => byTitle(tree, 'pin.set')).toThrow();
    expect(texts(tree)).toContain('pin.studentResetHint');
  });

  it('another adult: Clear PIN only; never for yourself', () => {
    const dad = member({ id: 2, nickname: 'Dad' });
    const tree = render(<MemberPinSection member={dad} tier="family" isSelf={false} />);
    expect(byTitle(tree, 'pin.clear')).toBeTruthy();
    expect(() => byTitle(tree, 'pin.change')).toThrow();
    const self = render(<MemberPinSection member={dad} tier="family" isSelf />);
    expect(texts(self)).toBe('');
  });
});

describe('FamilyDeviceSection', () => {
  it('is only for adult admins', () => {
    mockAuth.me = meFor(member({ role: 'member' }));
    const tree = render(<FamilyDeviceSection me={mockAuth.me} />);
    expect(texts(tree)).toBe('');
    const teen = meFor(member(), { purchases: false });
    expect(texts(render(<FamilyDeviceSection me={teen} />))).toBe('');
  });

  it('turns this device on with the PIN and stores the key', async () => {
    useSharedDevice.setState({ key: null });
    mockAuth.me = meFor(member());
    api.postSharedDevice.mockResolvedValue({
      shared_device: meFor(member(), { shared: true }).shared_device!,
      device_key: 'sdk_new',
    });
    const tree = render(<FamilyDeviceSection me={mockAuth.me} />);
    expect(texts(tree)).toContain('sharedDevice.family.sectionTitle');
    await press(byTitle(tree, 'sharedDevice.turnOn'));
    const name = tree.root.findAll((n) => n.props.label === 'sharedDevice.nameLabel')[0];
    expect(name.props.value).toBe('sharedDevice.family.defaultName');
    await press(byTitle(tree, 'sharedDevice.next'));
    await layout(tree);
    await typePin(tree, '9753');
    await settle(tree);
    expect(api.postSharedDevice).toHaveBeenCalledWith({
      name: 'sharedDevice.family.defaultName',
      current_pin: '9753',
    });
    expect(useSharedDevice.getState().key).toBe('sdk_new');
  });

  it('an admin without a PIN creates one first, which also confirms', async () => {
    useSharedDevice.setState({ key: null });
    const noPin = member({
      pin: { set: false, managed_by: null, locked_until: null, can_change_own: true },
    });
    mockAuth.me = meFor(noPin, { tier: 'classroom' });
    api.putMyPin.mockResolvedValue(member());
    api.postSharedDevice.mockResolvedValue({
      shared_device: meFor(member(), { shared: true }).shared_device!,
      device_key: 'sdk_class',
    });
    const tree = render(<FamilyDeviceSection me={mockAuth.me} />);
    expect(texts(tree)).toContain('sharedDevice.class.sectionTitle');
    await press(byTitle(tree, 'sharedDevice.turnOn'));
    await press(byTitle(tree, 'sharedDevice.next'));
    await layout(tree);
    await typePin(tree, '2580');
    await typePin(tree, '2580');
    await settle(tree);
    expect(api.putMyPin).toHaveBeenCalledWith({ pin: '2580', pin_confirmation: '2580' });
    expect(api.postSharedDevice).toHaveBeenCalledWith({
      name: 'sharedDevice.class.defaultName',
      current_pin: '2580',
    });
    expect(useSharedDevice.getState().key).toBe('sdk_class');
  });

  it('shows the plan limit nicely', async () => {
    useSharedDevice.setState({ key: null });
    mockAuth.me = meFor(member());
    api.postSharedDevice.mockRejectedValue(
      new ApiError(403, 'Limit', 'shared_device_limit_reached', {}),
    );
    const tree = render(<FamilyDeviceSection me={mockAuth.me} />);
    await press(byTitle(tree, 'sharedDevice.turnOn'));
    await press(byTitle(tree, 'sharedDevice.next'));
    await layout(tree);
    await typePin(tree, '9753');
    await settle(tree);
    expect(texts(tree)).toContain('sharedDevice.limitTitle');
    expect(texts(tree)).toContain('sharedDevice.limitBody {"count":3}');
    expect(useSharedDevice.getState().key).toBe(null);
  });

  it('turns this shared device off (confirmed): key forgotten, signed out', async () => {
    useSession.setState({ token: 'admin-token' });
    mockAuth.me = meFor(member(), { shared: true });
    api.deleteSharedDevice.mockResolvedValue();
    const tree = render(<FamilyDeviceSection me={mockAuth.me} />);
    // The section reads `me` from the cache to know it is this device.
    mounted[mounted.length - 1].client.setQueryData(['me'], mockAuth.me);
    expect(texts(tree)).toContain('sharedDevice.family.on');
    await press(byTitle(tree, 'sharedDevice.family.turnOff'));
    expect(api.deleteSharedDevice).not.toHaveBeenCalled();
    await press(byTitle(tree, 'sharedDevice.turnOffConfirm'));
    await settle(tree);
    expect(api.deleteSharedDevice).toHaveBeenCalledWith(2);
    expect(useSharedDevice.getState().key).toBeNull();
    expect(useSession.getState().token).toBeNull();
  });
});

describe('CreatePinScreen', () => {
  it('creates the PIN without the current one (fresh sign-in)', async () => {
    mockAuth.me = meFor(
      member({ pin: { set: false, managed_by: null, locked_until: null, can_change_own: true } }),
      { shared: true },
    );
    api.putMyPin.mockResolvedValue(member());
    const tree = render(<CreatePinScreen />);
    await layout(tree);
    expect(texts(tree)).toContain('pin.createTitle');
    await typePin(tree, '1470');
    await typePin(tree, '1470');
    await settle(tree);
    expect(api.putMyPin).toHaveBeenCalledWith({ pin: '1470', pin_confirmation: '1470' });
  });

  it('after "Forgot PIN?" chooses a new PIN without the old one, then forgets the request', async () => {
    mockAuth.me = meFor(member(), { shared: true });
    useSharedDevice.setState({ resetPin: { memberId: member().id, requestedAt: 1 } });
    api.putMyPin.mockResolvedValue(member());
    const tree = render(<CreatePinScreen />);
    await layout(tree);
    expect(texts(tree)).toContain('pin.resetTitle');
    expect(texts(tree)).not.toContain('sharedDevice.switchPlayer');
    await typePin(tree, '5190');
    await typePin(tree, '5190');
    await settle(tree);
    expect(api.putMyPin).toHaveBeenCalledWith({ pin: '5190', pin_confirmation: '5190' });
    expect(useSharedDevice.getState().resetPin).toBeNull();
  });

  it('Cancel on "Choose a new PIN" keeps the old PIN and forgets the request', async () => {
    mockAuth.me = meFor(member(), { shared: true });
    useSharedDevice.setState({ resetPin: { memberId: member().id, requestedAt: 1 } });
    const tree = render(<CreatePinScreen />);
    await layout(tree);
    await press(byTitle(tree, 'common.cancel'));
    expect(api.putMyPin).not.toHaveBeenCalled();
    expect(useSharedDevice.getState().resetPin).toBeNull();
  });
});

describe('SharedDevicesSection (Family tab)', () => {
  it('lists devices with who is playing, renames and turns one off', async () => {
    mockAuth.me = meFor(member());
    const base = meFor(member(), { shared: true }).shared_device!;
    api.fetchSharedDevices.mockResolvedValue([
      { ...base, id: 2, name: 'Living room tablet', current_member_id: 8 },
      { ...base, id: 3, name: 'Kitchen tablet', current_member_id: null },
    ]);
    api.patchSharedDevice.mockResolvedValue({ ...base, id: 3, name: 'Kitchen iPad' });
    api.deleteSharedDevice.mockResolvedValue();
    const tree = render(
      <SharedDevicesSection
        members={[member(), member({ id: 8, nickname: 'Léa', role: 'member' })]}
        tier="family"
        thisDeviceId={null}
      />,
    );
    await settle(tree);
    const all = texts(tree);
    expect(all).toContain('sharedDevice.family.listTitle');
    expect(all).toContain('sharedDevice.nowPlaying {"name":"Léa"}');
    expect(all).toContain('sharedDevice.pickerShowing');

    await press(byLabel(tree, 'sharedDevice.rename: Kitchen tablet'));
    const field = tree.root.findAll((n) => n.props.label === 'sharedDevice.nameLabel')[0];
    await act(async () => field.props.onChangeText('Kitchen iPad'));
    await press(byTitle(tree, 'common.save'));
    await settle(tree);
    expect(api.patchSharedDevice).toHaveBeenCalledWith(3, { name: 'Kitchen iPad' });
    expect(texts(tree)).toContain('Kitchen iPad');

    await press(byLabel(tree, 'sharedDevice.family.turnOff: Living room tablet'));
    await press(byLabel(tree, 'sharedDevice.family.turnOff: Living room tablet'));
    await settle(tree);
    expect(api.deleteSharedDevice).toHaveBeenCalledWith(2);
    expect(texts(tree)).not.toContain('Living room tablet');
    // Another device: this one keeps its key.
    expect(useSharedDevice.getState().key).toBe('sdk_test');
  });
});
