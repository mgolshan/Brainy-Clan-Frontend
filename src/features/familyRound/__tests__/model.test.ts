import type { Member, Round, RoundItem, RoundPayload, RoundPlayer } from '@/api/types';
import {
  activeMembers,
  applyRoundAnswer,
  asSessionItem,
  canOfferRound,
  canStart,
  currentPlayer,
  currentRoundItem,
  joinNames,
  maxPlayers,
  memberWorld,
  nextPinStep,
  parsePreset,
  pinNeed,
  podium,
  presetParams,
  rankPlayers,
  startPlayers,
  togglePlayer,
  turnOptions,
  winners,
  type Starter,
} from '@/features/familyRound/model';

const member = (over: Partial<Member> & Pick<Member, 'id'>): Member =>
  ({
    user_id: over.id,
    nickname: `M${over.id}`,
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

const adultAdmin: Starter = {
  member: { id: 1, role: 'admin' },
  policy: { purchases_allowed: true },
  tier: 'family',
};
const childStarter: Starter = {
  member: { id: 9, role: 'member' },
  policy: { purchases_allowed: false },
  tier: 'family',
};
const teenAdmin: Starter = {
  // An admin whose band has no purchases_allowed is not an "adult admin".
  member: { id: 9, role: 'admin' },
  policy: { purchases_allowed: false },
  tier: 'family',
};

const pin = (set: boolean, managed_by: 'self' | 'admin' | null, can_change_own: boolean) => ({
  set,
  managed_by,
  locked_until: null,
  can_change_own,
});

describe('policy helpers', () => {
  it('reads max players within 2–6 (default 6)', () => {
    expect(maxPlayers(undefined)).toBe(6);
    expect(maxPlayers({ family_round: { max_players: 4, turns_per_player: [3] } })).toBe(4);
    expect(maxPlayers({ family_round: { max_players: 12, turns_per_player: [3] } })).toBe(6);
    expect(maxPlayers({ family_round: { max_players: 1, turns_per_player: [3] } })).toBe(2);
  });

  it('reads the turn options (default 3 and 5)', () => {
    expect(turnOptions(undefined)).toEqual([3, 5]);
    expect(turnOptions({ family_round: { max_players: 6, turns_per_player: [3, 5] } })).toEqual([
      3, 5,
    ]);
    expect(turnOptions({ family_round: { max_players: 6, turns_per_player: [] } })).toEqual([3, 5]);
  });

  it('offers a round from two active members on', () => {
    const list = [member({ id: 1 }), member({ id: 2, status: 'removed' }), member({ id: 3 })];
    expect(activeMembers(list).map((m) => m.id)).toEqual([1, 3]);
    expect(canOfferRound(1)).toBe(false);
    expect(canOfferRound(2)).toBe(true);
  });

  it("uses a member's unlocked world, else their default", () => {
    const pick = { text_scale: 1, reduced_motion: false, calm_timers: false, theme: 'jungle' };
    expect(memberWorld(member({ id: 1, accessibility: pick as Member['accessibility'] }))).toBe(
      'jungle',
    );
    expect(
      memberWorld(
        member({ id: 1, accessibility: pick as Member['accessibility'], theme_unlocked: false }),
      ),
    ).toBe('playful');
    expect(memberWorld(member({ id: 1 }))).toBe('playful');
  });
});

describe('pinNeed (contract "Who may join, and with what")', () => {
  it('the starter needs nothing', () => {
    expect(pinNeed(adultAdmin, member({ id: 1, pin: pin(true, 'self', true) }))).toBe('none');
  });

  it('a family child or teen without a PIN needs nothing', () => {
    expect(pinNeed(childStarter, member({ id: 2, pin: pin(false, null, false) }))).toBe('none');
  });

  it('an admin-set child PIN: nothing for an adult admin, else that PIN', () => {
    const lea = member({ id: 3, pin: pin(true, 'admin', false) });
    expect(pinNeed(adultAdmin, lea)).toBe('none');
    expect(pinNeed(teenAdmin, lea)).toBe('pin');
    expect(pinNeed(childStarter, lea)).toBe('pin');
  });

  it("adults and Classroom students always type their own PIN (an admin's never stands in)", () => {
    const dad = member({ id: 2, age_band: 'adult', is_child: false, pin: pin(true, 'self', true) });
    expect(pinNeed(adultAdmin, dad)).toBe('pin');
    const student = member({ id: 4, pin: pin(true, 'self', true) });
    expect(pinNeed({ ...adultAdmin, tier: 'classroom' }, student)).toBe('pin');
    // A self-set PIN stays self-set after a Classroom became another plan.
    expect(pinNeed(adultAdmin, member({ id: 5, pin: pin(true, 'self', false) }))).toBe('pin');
  });

  it('an adult or Classroom student without a PIN needs to set one up first', () => {
    const rose = member({ id: 6, age_band: 'senior', pin: pin(false, null, true) });
    expect(pinNeed(adultAdmin, rose)).toBe('setup');
  });

  it("when the member's pin is not visible: adults and Classroom members ask, others try", () => {
    expect(pinNeed(childStarter, member({ id: 2, age_band: 'adult' }))).toBe('pin');
    expect(pinNeed(childStarter, member({ id: 2, age_band: 'senior' }))).toBe('pin');
    expect(pinNeed({ ...childStarter, tier: 'classroom' }, member({ id: 3 }))).toBe('pin');
    expect(pinNeed(childStarter, member({ id: 3 }))).toBe('try');
    expect(pinNeed(childStarter, member({ id: 3, age_band: 'teen' }))).toBe('try');
  });
});

describe('player selection', () => {
  it('adds in tap order and removes on a second tap (others move up)', () => {
    let order = [1];
    order = togglePlayer(order, 7, 6).order;
    order = togglePlayer(order, 4, 6).order;
    expect(order).toEqual([1, 7, 4]);
    order = togglePlayer(order, 7, 6).order;
    expect(order).toEqual([1, 4]);
  });

  it('refuses a player past the maximum', () => {
    const result = togglePlayer([1, 2, 3], 4, 3);
    expect(result).toEqual({ order: [1, 2, 3], full: true });
    expect(togglePlayer([1, 2, 3], 2, 3)).toEqual({ order: [1, 3], full: false });
  });

  it('starts with 2 to max players', () => {
    expect(canStart([1], 6)).toBe(false);
    expect(canStart([1, 2], 6)).toBe(true);
    expect(canStart([1, 2, 3, 4, 5, 6], 6)).toBe(true);
    expect(canStart([1, 2, 3, 4, 5, 6, 7], 6)).toBe(false);
  });
});

describe('PIN steps', () => {
  it('asks the players who need a PIN, in turn order, setups first', () => {
    const needs = { 1: 'none', 2: 'pin', 3: 'try', 4: 'pin' } as const;
    expect(nextPinStep([1, 4, 2, 3], needs, {})).toEqual({ memberId: 4, kind: 'pin' });
    expect(nextPinStep([1, 4, 2, 3], needs, { 4: '5931' })).toEqual({ memberId: 2, kind: 'pin' });
    expect(nextPinStep([1, 4, 2, 3], needs, { 4: '5931', 2: '2468' })).toBeNull();
    expect(nextPinStep([1, 2, 5], { ...needs, 5: 'setup' }, {})).toEqual({
      memberId: 5,
      kind: 'setup',
    });
  });

  it('sends a PIN only for players who typed one, in turn order', () => {
    expect(startPlayers([7, 1, 2], { 2: '5931' })).toEqual([
      { member_id: 7 },
      { member_id: 1 },
      { member_id: 2, pin: '5931' },
    ]);
  });
});

const players = (points: number[]): RoundPlayer[] =>
  points.map((p, i) => ({
    member_id: i + 1,
    nickname: ['Mom', 'Sam', 'Léa', 'Dad'][i],
    avatar: null,
    theme: 'modern',
    answered: 3,
    correct: p,
    points: p,
  }));

describe('rankPlayers', () => {
  it('orders by points, most first', () => {
    const ranked = rankPlayers(players([1, 3, 2]));
    expect(ranked.map((p) => [p.nickname, p.rank, p.tied])).toEqual([
      ['Sam', 1, false],
      ['Léa', 2, false],
      ['Mom', 3, false],
    ]);
    expect(winners(ranked).map((p) => p.nickname)).toEqual(['Sam']);
  });

  it('shares ranks on equal points (1, 1, 3) and keeps the turn order among them', () => {
    const ranked = rankPlayers(players([2, 3, 3, 0]));
    expect(ranked.map((p) => [p.nickname, p.rank, p.tied])).toEqual([
      ['Sam', 1, true],
      ['Léa', 1, true],
      ['Mom', 3, false],
      ['Dad', 4, false],
    ]);
    expect(winners(ranked).map((p) => p.nickname)).toEqual(['Sam', 'Léa']);
  });

  it('everyone tied: everyone first', () => {
    const ranked = rankPlayers(players([2, 2, 2]));
    expect(ranked.every((p) => p.rank === 1 && p.tied)).toBe(true);
    expect(winners(ranked)).toHaveLength(3);
  });

  it('puts the podium in display order (second, first, third)', () => {
    const ranked = rankPlayers(players([1, 3, 2, 0]));
    expect(podium(ranked).map((p) => p.nickname)).toEqual(['Léa', 'Sam', 'Mom']);
    expect(podium(rankPlayers(players([1, 3]))).map((p) => p.nickname)).toEqual(['Mom', 'Sam']);
  });

  it('joins winner names for the language', () => {
    expect(joinNames(['Sam'], 'en')).toBe('Sam');
    expect(joinNames(['Sam', 'Léa'], 'en')).toMatch(/^Sam (and|&) Léa$/);
    expect(joinNames(['Sam', 'Léa'], 'fr')).toMatch(/^Sam (et|&) Léa$/);
  });
});

const roundItem = (id: number, turn: number, memberId: number): RoundItem => ({
  id,
  turn,
  member_id: memberId,
  category_id: 4,
  type: 'multiple_choice',
  points: 1,
  payload: { question: 'Q?', choices: [{ id: 'a', text: 'A' }], image_url: null },
  answered: false,
  is_correct: null,
});

const round = (over: Partial<Round> = {}): Round => ({
  id: 4,
  status: 'active',
  turns_per_player: 1,
  category_id: null,
  started_by_member_id: 1,
  current_turn: { member_id: 7, round_item_id: 32, turn: 2, of: 2 },
  players: [
    {
      member_id: 1,
      nickname: 'Mom',
      avatar: null,
      theme: 'modern',
      answered: 1,
      correct: 1,
      points: 1,
    },
    {
      member_id: 7,
      nickname: 'Sam',
      avatar: 'fox',
      theme: 'jungle',
      answered: 0,
      correct: 0,
      points: 0,
    },
  ],
  started_at: '2026-12-13T10:00:00Z',
  completed_at: null,
  ...over,
});

describe('turn helpers', () => {
  const payload: RoundPayload = {
    round: round(),
    items: [roundItem(31, 1, 1), roundItem(32, 2, 7)],
  };

  it('finds the current turn and player', () => {
    expect(currentRoundItem(payload)?.id).toBe(32);
    expect(currentPlayer(payload.round)?.nickname).toBe('Sam');
    expect(
      currentRoundItem({ ...payload, round: round({ status: 'completed', current_turn: null }) }),
    ).toBeUndefined();
  });

  it('turns a round item into a session item for the renderers', () => {
    expect(asSessionItem(payload.items[1])).toEqual({
      id: 32,
      position: 2,
      type: 'multiple_choice',
      is_redemption: false,
      points: 1,
      payload: payload.items[1].payload,
      answered: false,
    });
  });

  it("applies an answer: the server's round, the item marked", () => {
    const next = round({ status: 'completed', current_turn: null });
    const applied = applyRoundAnswer(payload, 32, {
      is_correct: true,
      correct_response: { choice_id: 'a' },
      explanation: null,
      points_awarded: 1,
      round: next,
    });
    expect(applied.round).toBe(next);
    expect(applied.items[1]).toMatchObject({ answered: true, is_correct: true });
    expect(applied.items[0]).toBe(payload.items[0]);
  });
});

describe('"Play again" preset', () => {
  it('round-trips players, turns and topic', () => {
    const params = presetParams(round({ turns_per_player: 5, category_id: 4 }));
    expect(params).toEqual({ players: '1,7', turns: '5', category: '4' });
    expect(parsePreset(params)).toEqual({ players: [1, 7], turns: 5, categoryId: 4 });
    expect(parsePreset(presetParams(round()))).toEqual({
      players: [1, 7],
      turns: 1,
      categoryId: null,
    });
  });

  it('ignores junk', () => {
    expect(parsePreset({})).toBeNull();
    expect(parsePreset({ players: 'x,,-2' })).toBeNull();
    expect(parsePreset({ players: '3,3,4', turns: 'abc', category: 'mix' })).toEqual({
      players: [3, 4],
      turns: 3,
      categoryId: null,
    });
  });
});
