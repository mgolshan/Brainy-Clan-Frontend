import { notifyManager, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { ApiError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type {
  FamilyPayload,
  MePayload,
  Member,
  Round,
  RoundItem,
  RoundPayload,
  RoundPlayer,
} from '@/api/types';
import { FamilyRoundCard } from '@/features/familyRound/components/FamilyRoundCard';
import { RoundPlayScreen } from '@/features/familyRound/screens/RoundPlayScreen';
import { RoundSetupScreen } from '@/features/familyRound/screens/RoundSetupScreen';
import { isAutoLockStretched } from '@/features/sharedDevice/autoLock';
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
  selectionAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error', Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));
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
jest.mock('@/features/worlds/hooks', () => ({
  invalidateWorlds: jest.fn(() => Promise.resolve()),
}));
const mockPlaySound = jest.fn();
jest.mock('@/features/sound', () => ({
  useSoundEffects: () => ({ enabled: true, play: mockPlaySound }),
}));
jest.mock('@/features/play/api', () => ({
  useCategories: () => ({
    data: [
      {
        id: 3,
        slug: 'animals',
        name: 'Animals',
        icon: null,
        parent_id: null,
        min_age: null,
        max_age: null,
        is_locked: false,
        challenge_types: [],
        children: [],
      },
    ],
  }),
}));

const mockState: { me: MePayload | undefined; family: FamilyPayload | undefined } = {
  me: undefined,
  family: undefined,
};
jest.mock('@/features/auth/hooks', () => ({
  useMe: () => ({ data: mockState.me, isPending: false }),
  useIsAdmin: () => mockState.me?.member?.role === 'admin',
}));
jest.mock('@/features/family/hooks', () => ({
  useFamily: () => ({
    data: mockState.family,
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  }),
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

// Query notifications synchronously (inside act), not on a later timer.
notifyManager.setScheduler((cb) => cb());
// The app's query client: no garbage-collection timers left running after the tests.
queryClient.setDefaultOptions({
  queries: { retry: false, gcTime: Infinity },
  mutations: { retry: false, gcTime: Infinity },
});
// Screen flows with many steps: more than the default 5 s on a slow machine.
jest.setTimeout(30_000);

// ---------------------------------------------------------------------------
// Sample family
// ---------------------------------------------------------------------------

const pin = (set: boolean, managed_by: 'self' | 'admin' | null, can_change_own: boolean) => ({
  set,
  managed_by,
  locked_until: null,
  can_change_own,
});

const member = (over: Partial<Member> & Pick<Member, 'id' | 'nickname'>): Member =>
  ({
    user_id: over.id,
    avatar: 'fox',
    role: 'member',
    age_band: 'child',
    is_child: true,
    difficulty_override: null,
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: null },
    default_ui_theme: 'playful',
    status: 'active',
    joined_at: '2026-10-10T14:00:00Z',
    ...over,
  }) as Member;

const MOM = member({
  id: 1,
  nickname: 'Mom',
  role: 'admin',
  age_band: 'adult',
  is_child: false,
  pin: pin(true, 'self', true),
});
const SAM = member({ id: 7, nickname: 'Sam', pin: pin(false, null, false) });
const LEA = member({ id: 4, nickname: 'Léa', pin: pin(true, 'admin', false) });
const DAD = member({
  id: 2,
  nickname: 'Dad',
  role: 'admin',
  age_band: 'adult',
  is_child: false,
  pin: pin(true, 'self', true),
});
const ROSE = member({
  id: 6,
  nickname: 'Rose',
  age_band: 'senior',
  is_child: false,
  pin: pin(false, null, true),
});

function meAs(me: Member, purchases: boolean, maxPlayers = 6): MePayload {
  return {
    user: { id: me.id, display_name: me.nickname, avatar: null, email: null, locale: 'en' },
    member: me,
    family: {
      id: 1,
      name: 'Fam',
      timezone: 'UTC',
      country_code: 'CA',
      tier: 'family',
      owner_user_id: 1,
      member_count: 5,
    },
    policy: {
      purchases_allowed: purchases,
      family_round: { max_players: maxPlayers, turns_per_player: [3, 5] },
    },
  } as unknown as MePayload;
}

function familyOf(members: Member[]): FamilyPayload {
  return { family: mockState.me!.family!, members };
}

// ---------------------------------------------------------------------------
// Sample round: Mom then Sam, 2 turns each
// ---------------------------------------------------------------------------

const roundPlayer = (m: Member, theme: string, answered = 0, points = 0): RoundPlayer => ({
  member_id: m.id,
  nickname: m.nickname,
  avatar: m.avatar,
  theme,
  answered,
  correct: points,
  points,
});

const item = (id: number, turn: number, memberId: number, answered = false): RoundItem => ({
  id,
  turn,
  member_id: memberId,
  category_id: 3,
  type: 'multiple_choice',
  points: 1,
  payload: {
    question: `Question ${turn}?`,
    choices: [
      { id: 'a', text: `Answer A${turn}` },
      { id: 'b', text: `Answer B${turn}` },
    ],
    image_url: null,
  },
  answered,
  is_correct: answered ? true : null,
});

function round(over: Partial<Round> = {}): Round {
  return {
    id: 4,
    status: 'active',
    turns_per_player: 2,
    category_id: null,
    started_by_member_id: 1,
    current_turn: { member_id: 7, round_item_id: 32, turn: 2, of: 4 },
    players: [roundPlayer(MOM, 'modern', 1, 1), roundPlayer(SAM, 'jungle')],
    started_at: '2026-12-13T10:00:00Z',
    completed_at: null,
    ...over,
  };
}

const ITEMS = [item(31, 1, 1, true), item(32, 2, 7), item(33, 3, 1), item(34, 4, 7)];

function seed(payload: RoundPayload) {
  queryClient.setQueryData(queryKeys.familyRound(payload.round.id), payload);
}

// ---------------------------------------------------------------------------
// Rendering helpers (same patterns as the shared-device screen tests)
// ---------------------------------------------------------------------------

const mounted: ReactTestRenderer[] = [];

function render(ui: ReactNode): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider themeKey="modern" schemePreference="light" textScale={1} reducedMotion>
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

const flush = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

async function layout(tree: ReactTestRenderer) {
  for (let i = 0; i < 3; i++) {
    // Nothing rendered (e.g. a card that hides itself): nothing to lay out.
    if (!tree.toJSON()) return;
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

async function typePin(tree: ReactTestRenderer, value: string) {
  for (const d of value) await press(byLabel(tree, d));
  await press(byLabel(tree, 'pin.pad.submit'));
  await settle(tree);
}

const tile = (name: string, order?: number) =>
  order === undefined
    ? `round.setup.a11yAdd ${JSON.stringify({ name })}`
    : `round.setup.a11yRemove ${JSON.stringify({ name, order })}`;

const started = (id = 4): RoundPayload => ({ round: round({ id }), items: ITEMS });

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPlaySound.mockReset();
  (router.push as jest.Mock).mockReset();
  (router.replace as jest.Mock).mockReset();
  (router.back as jest.Mock).mockReset();
  queryClient.clear();
  mockState.me = meAs(MOM, true);
  mockState.family = familyOf([MOM, SAM, LEA, DAD, ROSE]);
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop()!;
    act(() => tree.unmount());
  }
});

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

describe('RoundSetupScreen: picking players', () => {
  it('preselects me and adds players in tap order (numbered), up to the maximum', async () => {
    mockState.me = meAs(MOM, true, 3);
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    expect(byLabel(tree, tile('family.you {"name":"Mom"}', 1))).toBeTruthy();
    await press(byLabel(tree, tile('Léa')));
    await press(byLabel(tree, tile('Sam')));
    expect(byLabel(tree, tile('Léa', 2))).toBeTruthy();
    expect(byLabel(tree, tile('Sam', 3))).toBeTruthy();
    expect(texts(tree)).toContain('round.setup.count {"count":3,"max":3}');
    // Full: Dad is not added, and the screen says why.
    await press(byLabel(tree, tile('Dad')));
    expect(byLabel(tree, tile('Dad'))).toBeTruthy();
    expect(texts(tree)).toContain('round.setup.full {"max":3}');
    // Removing Léa moves Sam up.
    await press(byLabel(tree, tile('Léa', 2)));
    expect(byLabel(tree, tile('Sam', 2))).toBeTruthy();
  });

  it('needs two players to start', async () => {
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    expect(byTitle(tree, 'round.setup.start').props.disabled).toBe(true);
    expect(texts(tree)).toContain('round.setup.needMore');
    await press(byLabel(tree, tile('Sam')));
    expect(byTitle(tree, 'round.setup.start').props.disabled).toBe(false);
  });
});

describe('RoundSetupScreen: PINs per player', () => {
  it('an adult admin starts with an open child and an admin-PIN child without any PIN', async () => {
    mockPost.mockResolvedValue({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Sam')));
    await press(byLabel(tree, tile('Léa')));
    // Topic and turns go along.
    await press(byLabel(tree, 'Animals'));
    await press(byLabel(tree, 'round.setup.turnsA11y {"count":5}'));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(mockPost).toHaveBeenCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 7 }, { member_id: 4 }],
      turns_per_player: 5,
      category_id: 3,
    });
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/family-round/[round]',
      params: { round: '4' },
    });
  });

  it('asks an adult for their own PIN in turn order, then starts with it', async () => {
    mockPost.mockResolvedValue({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Dad')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(mockPost).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('round.pin.title {"name":"Dad"}');
    await typePin(tree, '5931');
    expect(mockPost).toHaveBeenCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 2, pin: '5931' }],
      turns_per_player: 3,
      category_id: null,
    });
  });

  it("a child starter tries without a PIN, then types the player's PIN the server asks for", async () => {
    // Léa's `pin` is not visible to a child: the app tries without it.
    const lea = { ...LEA, pin: undefined };
    const sam = { ...SAM, pin: undefined };
    mockState.me = meAs(SAM, false);
    mockState.family = familyOf([MOM, sam, lea]);
    mockPost
      .mockRejectedValueOnce(
        new ApiError(422, 'Wrong PIN', 'pin_incorrect', {
          code: 'pin_incorrect',
          member_id: 4,
          attempts_left: 4,
        }),
      )
      .mockResolvedValueOnce({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Léa')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(mockPost).toHaveBeenLastCalledWith('/family-rounds', {
      players: [{ member_id: 7 }, { member_id: 4 }],
      turns_per_player: 3,
      category_id: null,
    });
    // No "wrong PIN" (none was typed): Léa is asked for hers.
    expect(texts(tree)).toContain('round.pin.title {"name":"Léa"}');
    expect(texts(tree)).toContain('round.pin.needed {"name":"Léa"}');
    expect(texts(tree)).not.toContain('pin.wrong');
    await typePin(tree, '2468');
    expect(mockPost).toHaveBeenLastCalledWith('/family-rounds', {
      players: [{ member_id: 7 }, { member_id: 4, pin: '2468' }],
      turns_per_player: 3,
      category_id: null,
    });
    expect(router.replace).toHaveBeenCalled();
  });

  it('a child starter is asked for an adult PIN up front', async () => {
    mockState.me = meAs({ ...SAM, pin: undefined }, false);
    mockState.family = familyOf([
      { ...MOM, pin: undefined },
      { ...SAM, pin: undefined },
    ]);
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Mom')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(mockPost).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('round.pin.title {"name":"Mom"}');
  });

  it('a wrong PIN shows the tries left (member_id) and asks that player again', async () => {
    mockPost
      .mockRejectedValueOnce(
        new ApiError(422, 'Wrong PIN', 'pin_incorrect', {
          code: 'pin_incorrect',
          member_id: 2,
          attempts_left: 3,
        }),
      )
      .mockResolvedValueOnce({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Dad')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    await typePin(tree, '1357');
    expect(texts(tree)).toContain('round.pin.title {"name":"Dad"}');
    expect(texts(tree)).toContain('pin.wrong {"count":3}');
    await typePin(tree, '5931');
    expect(mockPost).toHaveBeenLastCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 2, pin: '5931' }],
      turns_per_player: 3,
      category_id: null,
    });
  });

  it('a locked PIN shows the countdown; "Play without Dad" starts without him', async () => {
    mockPost
      .mockRejectedValueOnce(
        new ApiError(
          429,
          'Locked',
          'pin_locked',
          { code: 'pin_locked', member_id: 2, retry_after: 300 },
          {},
          300,
        ),
      )
      .mockResolvedValueOnce({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Sam')));
    await press(byLabel(tree, tile('Dad')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    await typePin(tree, '1357');
    expect(texts(tree)).toContain('pin.lockedTitle');
    await press(byTitle(tree, 'round.pin.remove {"name":"Dad"}'));
    await settle(tree);
    expect(mockPost).toHaveBeenLastCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 7 }],
      turns_per_player: 3,
      category_id: null,
    });
  });

  it('a player without a PIN yet: explains Profile → My PIN and offers to remove them', async () => {
    mockPost.mockResolvedValue({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Sam')));
    await press(byLabel(tree, tile('Rose')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(mockPost).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('round.setupNeeded.title {"name":"Rose"}');
    expect(texts(tree)).toContain('round.setupNeeded.body {"name":"Rose"}');
    await press(byTitle(tree, 'round.pin.remove {"name":"Rose"}'));
    await settle(tree);
    expect(mockPost).toHaveBeenCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 7 }],
      turns_per_player: 3,
      category_id: null,
    });
  });

  it('pin_setup_required from the server (member_id) shows the same explanation', async () => {
    mockState.me = meAs({ ...SAM, pin: undefined }, false);
    mockState.family = familyOf([
      { ...SAM, pin: undefined },
      { ...LEA, pin: undefined },
    ]);
    mockPost.mockRejectedValueOnce(
      new ApiError(409, 'Setup', 'pin_setup_required', {
        code: 'pin_setup_required',
        member_id: 4,
      }),
    );
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Léa')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(texts(tree)).toContain('round.setupNeeded.title {"name":"Léa"}');
    // Removing her leaves one player: back to picking, with a note.
    await press(byTitle(tree, 'round.pin.remove {"name":"Léa"}'));
    await settle(tree);
    expect(texts(tree)).toContain('round.setup.tooFew');
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('round_content_unavailable names the player and offers to play without them', async () => {
    mockPost
      .mockRejectedValueOnce(
        new ApiError(409, 'No content', 'round_content_unavailable', {
          code: 'round_content_unavailable',
          member_id: 4,
        }),
      )
      .mockResolvedValueOnce({ data: started() });
    const tree = render(<RoundSetupScreen />);
    await settle(tree);
    await press(byLabel(tree, tile('Sam')));
    await press(byLabel(tree, tile('Léa')));
    await press(byTitle(tree, 'round.setup.start'));
    await settle(tree);
    expect(texts(tree)).toContain('round.noContent.title {"name":"Léa"}');
    await press(byTitle(tree, 'round.pin.remove {"name":"Léa"}'));
    await settle(tree);
    expect(mockPost).toHaveBeenLastCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 7 }],
      turns_per_player: 3,
      category_id: null,
    });
  });

  it('"Play again" goes straight to the PINs for the same players', async () => {
    const tree = render(
      <RoundSetupScreen preset={{ players: [1, 2, 7], turns: 5, categoryId: null }} autoStart />,
    );
    await settle(tree);
    expect(texts(tree)).toContain('round.pin.title {"name":"Dad"}');
    mockPost.mockResolvedValue({ data: started(5) });
    await typePin(tree, '5931');
    expect(mockPost).toHaveBeenCalledWith('/family-rounds', {
      players: [{ member_id: 1 }, { member_id: 2, pin: '5931' }, { member_id: 7 }],
      turns_per_player: 5,
      category_id: null,
    });
  });
});

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

const answerResult = (next: Round, correct = true) => ({
  data: {
    is_correct: correct,
    correct_response: { choice_id: 'a' },
    explanation: 'Spiders have eight legs.',
    points_awarded: correct ? 1 : 0,
    round: next,
  },
});

describe('RoundPlayScreen: turns', () => {
  it('pass screen → question → feedback → "Next: Mom" → pass screen for Mom', async () => {
    seed({ round: round(), items: ITEMS });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    // The question stays hidden until Sam asks for it.
    expect(texts(tree)).toContain('round.pass.title {"name":"Sam"}');
    expect(texts(tree)).toContain('round.pass.turn {"turn":2,"of":4}');
    expect(texts(tree)).not.toContain('Question 2?');
    await press(byTitle(tree, 'round.pass.show {"name":"Sam"}'));
    await settle(tree);
    expect(texts(tree)).toContain('Question 2?');
    expect(texts(tree)).toContain('round.turnOf {"name":"Sam"}');

    const next = round({
      current_turn: { member_id: 1, round_item_id: 33, turn: 3, of: 4 },
      players: [roundPlayer(MOM, 'modern', 1, 1), roundPlayer(SAM, 'jungle', 1, 1)],
    });
    mockPost.mockResolvedValueOnce(answerResult(next));
    await press(byLabel(tree, 'Answer A2'));
    await settle(tree);
    expect(mockPost).toHaveBeenCalledWith(
      '/family-rounds/4/answers',
      expect.objectContaining({ round_item_id: 32, response: { choice_id: 'a' } }),
      { timeoutMs: 10_000 },
    );
    expect(texts(tree)).toContain('play.feedback.correct');
    expect(texts(tree)).toContain('Spiders have eight legs.');
    expect(mockPlaySound).toHaveBeenCalledWith('correct');

    await press(byTitle(tree, 'round.next {"name":"Mom"}'));
    await settle(tree);
    expect(texts(tree)).toContain('round.pass.title {"name":"Mom"}');
    // Sam's answer is not on Mom's pass screen.
    expect(texts(tree)).not.toContain('Question 2?');
  });

  it('the first turn says "Sam\'s turn!"', async () => {
    seed({
      round: round({
        current_turn: { member_id: 1, round_item_id: 31, turn: 1, of: 4 },
        players: [roundPlayer(MOM, 'modern'), roundPlayer(SAM, 'jungle')],
      }),
      items: ITEMS.map((it) => ({ ...it, answered: false, is_correct: null })),
    });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    expect(texts(tree)).toContain('round.pass.first {"name":"Mom"}');
  });

  it('round_turn_mismatch: reloads the round and continues at its current turn', async () => {
    seed({ round: round(), items: ITEMS });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    await press(byTitle(tree, 'round.pass.show {"name":"Sam"}'));
    await settle(tree);
    mockPost.mockRejectedValueOnce(
      new ApiError(409, 'Mismatch', 'round_turn_mismatch', { code: 'round_turn_mismatch' }),
    );
    mockGet.mockResolvedValueOnce({
      data: {
        round: round({
          current_turn: { member_id: 1, round_item_id: 33, turn: 3, of: 4 },
          players: [roundPlayer(MOM, 'modern', 1, 1), roundPlayer(SAM, 'jungle', 1, 0)],
        }),
        items: ITEMS.map((it) =>
          it.id === 32 ? { ...it, answered: true, is_correct: false } : it,
        ),
      },
    });
    await press(byLabel(tree, 'Answer B2'));
    await settle(tree);
    expect(mockGet).toHaveBeenCalledWith('/family-rounds/4', expect.anything());
    expect(texts(tree)).toContain('round.pass.title {"name":"Mom"}');
    expect(texts(tree)).toContain('round.pass.caughtUp');
    await press(byTitle(tree, 'round.pass.show {"name":"Mom"}'));
    await settle(tree);
    expect(texts(tree)).toContain('Question 3?');
  });

  it('round_not_active: reloads and shows the scoreboard', async () => {
    seed({ round: round(), items: ITEMS });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    await press(byTitle(tree, 'round.pass.show {"name":"Sam"}'));
    await settle(tree);
    mockPost.mockRejectedValueOnce(
      new ApiError(409, 'Over', 'round_not_active', { code: 'round_not_active' }),
    );
    mockGet.mockResolvedValueOnce({
      data: { round: round({ status: 'completed', current_turn: null }), items: ITEMS },
    });
    await press(byLabel(tree, 'Answer A2'));
    await settle(tree);
    expect(texts(tree)).toContain('round.results.title');
  });

  it('keeps the shared-device lock stretched only while the round is played', async () => {
    seed({ round: round(), items: ITEMS });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    expect(isAutoLockStretched()).toBe(true);
    const done = round({
      status: 'completed',
      current_turn: null,
      players: [roundPlayer(MOM, 'modern', 2, 2), roundPlayer(SAM, 'jungle', 2, 1)],
    });
    await act(async () => {
      queryClient.setQueryData(queryKeys.familyRound(4), { round: done, items: ITEMS });
    });
    await settle(tree);
    expect(texts(tree)).toContain('round.results.title');
    expect(isAutoLockStretched()).toBe(false);
    act(() => tree.unmount());
    mounted.pop();
    expect(isAutoLockStretched()).toBe(false);
  });

  it('the last answer leads to "See the scores" and the celebration', async () => {
    seed({
      round: round({ current_turn: { member_id: 7, round_item_id: 34, turn: 4, of: 4 } }),
      items: ITEMS,
    });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    await press(byTitle(tree, 'round.pass.show {"name":"Sam"}'));
    await settle(tree);
    mockPost.mockResolvedValueOnce(
      answerResult(
        round({
          status: 'completed',
          current_turn: null,
          players: [roundPlayer(MOM, 'modern', 2, 1), roundPlayer(SAM, 'jungle', 2, 2)],
        }),
      ),
    );
    await press(byLabel(tree, 'Answer A4'));
    await settle(tree);
    await press(byTitle(tree, 'round.seeScores'));
    await settle(tree);
    expect(texts(tree)).toContain('round.results.winner {"name":"Sam"}');
    expect(mockPlaySound).toHaveBeenCalledWith('celebrate');
  });
});

describe('RoundPlayScreen: results and stopping', () => {
  const finished = (points: number[]) =>
    round({
      status: 'completed',
      current_turn: null,
      completed_at: '2026-12-13T10:09:00Z',
      players: [
        roundPlayer(MOM, 'modern', 2, points[0]),
        roundPlayer(SAM, 'jungle', 2, points[1]),
        roundPlayer(LEA, 'space', 2, points[2]),
      ],
    });

  it('ranks by points and shows ties fairly (shared first place, "Tie!")', async () => {
    seed({ round: finished([2, 2, 1]), items: [] });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    const all = texts(tree);
    expect(all).toContain('round.results.sharedWin');
    expect(all).toContain('round.results.tie');
    const rows = tree.root
      .findAll(
        (n) =>
          typeof n.type === 'string' &&
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith('round.results.rankA11y'),
      )
      .map((n) => n.props.accessibilityLabel as string);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('"name":"Mom","rank":1');
    expect(rows[0]).toContain('round.results.tieA11y');
    expect(rows[1]).toContain('"name":"Sam","rank":1');
    expect(rows[2]).toContain('"name":"Léa","rank":3');
    expect(rows[2]).not.toContain('tieA11y');
  });

  it('everyone tied: a warm "It\'s a tie!"', async () => {
    seed({ round: finished([1, 1, 1]), items: [] });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    expect(texts(tree)).toContain('round.results.allTied');
  });

  it('"Play again" opens the setup with the same players, turns and topic', async () => {
    seed({ round: { ...finished([2, 1, 0]), category_id: 3 }, items: [] });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    await press(byTitle(tree, 'round.results.playAgain'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/family-round',
      params: { players: '1,7,4', turns: '2', category: '3', again: '1' },
    });
    await press(byTitle(tree, 'common.done'));
    expect(router.back).toHaveBeenCalled();
  });

  it('the X asks "Stop the round?" and stopping keeps the points', async () => {
    seed({ round: round(), items: ITEMS });
    const tree = render(<RoundPlayScreen roundId={4} />);
    await settle(tree);
    await press(byLabel(tree, 'round.stop.button'));
    expect(texts(tree)).toContain('round.stop.title');
    expect(texts(tree)).toContain('round.stop.body');
    // "Keep playing" closes it.
    await press(byTitle(tree, 'round.stop.keep'));
    expect(texts(tree)).not.toContain('round.stop.title');

    await press(byLabel(tree, 'round.stop.button'));
    mockPost.mockResolvedValueOnce({ data: round({ status: 'abandoned', current_turn: null }) });
    await press(byTitle(tree, 'round.stop.button'));
    await settle(tree);
    expect(mockPost).toHaveBeenCalledWith('/family-rounds/4/abandon');
    expect(texts(tree)).toContain('round.results.stoppedTitle');
    expect(texts(tree)).toContain('round.results.stoppedBody');
  });
});

// ---------------------------------------------------------------------------
// Home / Play entry
// ---------------------------------------------------------------------------

describe('FamilyRoundCard', () => {
  it('"Continue the family round" opens my active round at its current turn', async () => {
    mockGet.mockResolvedValue({ data: { round: round(), items: ITEMS } });
    const tree = render(<FamilyRoundCard />);
    await settle(tree);
    expect(mockGet).toHaveBeenCalledWith('/family-rounds/current', expect.anything());
    expect(texts(tree)).toContain('round.card.progress {"turn":2,"of":4,"name":"Sam"}');
    await press(byTitle(tree, 'round.card.familyContinue'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/family-round/[round]',
      params: { round: '4' },
    });
    expect(queryClient.getQueryData(queryKeys.familyRound(4))).toBeTruthy();
  });

  it('offers a round with two active members, nothing with one', async () => {
    mockGet.mockResolvedValue({ data: null });
    const tree = render(<FamilyRoundCard />);
    await settle(tree);
    expect(texts(tree)).toContain('round.familyTitle');
    await press(byTitle(tree, 'round.card.setUp'));
    expect(router.push).toHaveBeenCalledWith('/family-round');

    mockState.family = familyOf([MOM, { ...SAM, status: 'removed' }]);
    const alone = render(<FamilyRoundCard />);
    await settle(alone);
    expect(texts(alone)).toBe('');
  });

  it('says "Class round" in a Classroom', async () => {
    mockGet.mockResolvedValue({ data: null });
    mockState.me = {
      ...meAs(MOM, true),
      family: { ...meAs(MOM, true).family!, tier: 'classroom' },
    };
    const tree = render(<FamilyRoundCard />);
    await settle(tree);
    expect(texts(tree)).toContain('round.classTitle');
  });
});
