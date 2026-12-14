import type {
  Member,
  Policy,
  Round,
  RoundAnswerResult,
  RoundItem,
  RoundPayload,
  RoundPlayer,
  SessionItem,
} from '@/api/types';
import { isAdultBand } from '@/features/family/adults';
import { isThemeKey } from '@/ui/themes';

/**
 * Family round ("Pass the tablet", API.md "Family round"), pure logic: who may join and with
 * what, the tap-order player selection, turn helpers and the fair scoreboard ranking. The server
 * checks every rule again; these helpers only decide what to ask for up front.
 */

/** Fewest players in a round (the contract's lower bound). */
export const MIN_PLAYERS = 2;
/** Most players when the policy does not say (the contract's upper bound). */
export const DEFAULT_MAX_PLAYERS = 6;
/** Turns per player when the policy does not say. */
export const DEFAULT_TURNS: readonly number[] = [3, 5];

/** `policy.family_round.max_players`, kept within the contract's 2–6. */
export function maxPlayers(policy: Pick<Policy, 'family_round'> | null | undefined): number {
  const max = policy?.family_round?.max_players;
  if (typeof max !== 'number' || !Number.isFinite(max)) return DEFAULT_MAX_PLAYERS;
  return Math.min(DEFAULT_MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.floor(max)));
}

/** `policy.family_round.turns_per_player` (positive whole numbers), else 3 and 5. */
export function turnOptions(policy: Pick<Policy, 'family_round'> | null | undefined): number[] {
  const list = policy?.family_round?.turns_per_player;
  const clean = Array.isArray(list)
    ? list.filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0)
    : [];
  return clean.length > 0 ? clean : [...DEFAULT_TURNS];
}

/** A Classroom says "Class round", every other plan "Family round" (like the shared device). */
export type RoundNoun = 'family' | 'class';
export function roundNoun(tier: string | null | undefined): RoundNoun {
  return tier === 'classroom' ? 'class' : 'family';
}

/** Active family members (the only ones who may play). */
export function activeMembers(members: Member[] | undefined): Member[] {
  return (members ?? []).filter((m) => m.status === 'active');
}

/** A family round needs at least two active members. */
export function canOfferRound(activeCount: number): boolean {
  return activeCount >= MIN_PLAYERS;
}

/** The world a member's tile shows: their unlocked pick, else their default. */
export function memberWorld(member: Member): string {
  const own = member.accessibility?.theme;
  if (member.theme_unlocked !== false && isThemeKey(own)) return own;
  return member.default_ui_theme ?? 'modern';
}

/**
 * What a player must give to join (contract "Who may join, and with what"):
 * - `none`: nothing (me; an open family child or teen; a child or teen whose PIN an admin set,
 *   when I am an adult admin)
 * - `pin`: their own PIN, typed by them before the round starts
 * - `setup`: they need a PIN but have none yet (adults, Classroom students): they create one in
 *   Profile → My PIN first
 * - `try`: unknown from here (the member's `pin` is only visible to admins and themselves): start
 *   without one; the server answers `pin_incorrect` / `pin_setup_required` with `member_id` when
 *   it is needed, and the app then asks that player.
 */
export type PinNeed = 'none' | 'pin' | 'setup' | 'try';

export interface Starter {
  member: Pick<Member, 'id' | 'role'>;
  policy: Pick<Policy, 'purchases_allowed'>;
  tier: string | null | undefined;
}

/** "Adult admin" = admin whose band has `purchases_allowed` (read from the policy). */
export function isAdultAdmin(starter: Starter): boolean {
  return starter.member.role === 'admin' && starter.policy.purchases_allowed === true;
}

export function pinNeed(
  starter: Starter,
  player: Pick<Member, 'id' | 'age_band' | 'pin'>,
): PinNeed {
  if (player.id === starter.member.id) return 'none';
  const pin = player.pin;
  if (pin) {
    // Self-set PINs (adults, Classroom students) are never unlocked by anyone else's.
    if (pin.can_change_own || pin.managed_by === 'self') return pin.set ? 'pin' : 'setup';
    if (!pin.set) return 'none';
    return isAdultAdmin(starter) ? 'none' : 'pin';
  }
  // Not visible to me: a Classroom member and an adult always have their own PIN.
  if (starter.tier === 'classroom' || isAdultBand(player.age_band)) return 'pin';
  return 'try';
}

/**
 * Tap order selection: tapping a selected player removes them (the others move up), tapping a
 * new one adds them at the end unless the round is full (`full` is then true).
 */
export function togglePlayer(
  order: readonly number[],
  memberId: number,
  max: number,
): { order: number[]; full: boolean } {
  if (order.includes(memberId))
    return { order: order.filter((id) => id !== memberId), full: false };
  if (order.length >= max) return { order: [...order], full: true };
  return { order: [...order, memberId], full: false };
}

/** Enough players to start (2 to max). */
export function canStart(order: readonly number[], max: number): boolean {
  return order.length >= MIN_PLAYERS && order.length <= max;
}

/** The first player (in turn order) who still needs something before the round can start. */
export function nextPinStep(
  order: readonly number[],
  needs: Readonly<Record<number, PinNeed>>,
  pins: Readonly<Record<number, string>>,
): { memberId: number; kind: 'pin' | 'setup' } | null {
  for (const id of order) {
    if (needs[id] === 'setup') return { memberId: id, kind: 'setup' };
  }
  for (const id of order) {
    if (needs[id] === 'pin' && !pins[id]) return { memberId: id, kind: 'pin' };
  }
  return null;
}

/** `POST /family-rounds` players, in turn order, with a PIN only where one was typed. */
export function startPlayers(
  order: readonly number[],
  pins: Readonly<Record<number, string>>,
): { member_id: number; pin?: string }[] {
  return order.map((id) => (pins[id] ? { member_id: id, pin: pins[id] } : { member_id: id }));
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** The item of the current turn (undefined when the round is over or it is missing). */
export function currentRoundItem(payload: RoundPayload | undefined): RoundItem | undefined {
  const turn = payload?.round.current_turn;
  if (!payload || !turn || payload.round.status !== 'active') return undefined;
  return payload.items.find((it) => it.id === turn.round_item_id);
}

export function findPlayer(round: Round, memberId: number | undefined): RoundPlayer | undefined {
  return memberId === undefined ? undefined : round.players.find((p) => p.member_id === memberId);
}

/** Whose turn it is now (undefined when the round is over). */
export function currentPlayer(round: Round): RoundPlayer | undefined {
  return findPlayer(round, round.current_turn?.member_id);
}

/** A round item in the shape the challenge renderers take. */
export function asSessionItem(item: RoundItem): SessionItem {
  return {
    id: item.id,
    position: item.turn,
    type: item.type,
    is_redemption: false,
    points: item.points,
    payload: item.payload,
    answered: item.answered,
  };
}

/** The cached round after an answer: the server's round, the item marked answered. */
export function applyRoundAnswer(
  payload: RoundPayload,
  itemId: number,
  result: RoundAnswerResult,
): RoundPayload {
  return {
    round: result.round,
    items: payload.items.map((it) =>
      it.id === itemId ? { ...it, answered: true, is_correct: result.is_correct } : it,
    ),
  };
}

// ---------------------------------------------------------------------------
// Scoreboard
// ---------------------------------------------------------------------------

export interface RankedPlayer extends RoundPlayer {
  /** 1-based; equal points share a rank (1, 1, 3). */
  rank: number;
  /** Another player has the same points. */
  tied: boolean;
}

/**
 * Players by points (most first). Equal points share the rank and are marked `tied`; among
 * them the turn order is kept, so nobody is placed above a player with the same score.
 */
export function rankPlayers(players: readonly RoundPlayer[]): RankedPlayer[] {
  const sorted = players
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.points - a.p.points || a.i - b.i)
    .map(({ p }) => p);
  return sorted.map((p) => ({
    ...p,
    rank: 1 + players.filter((o) => o.points > p.points).length,
    tied: players.some((o) => o !== p && o.points === p.points),
  }));
}

/** Everyone sharing first place. */
export function winners(ranked: readonly RankedPlayer[]): RankedPlayer[] {
  return ranked.filter((p) => p.rank === 1);
}

/**
 * "Sam and Léa" / "Sam et Léa" (Intl.ListFormat where the engine has it, else "Sam & Léa").
 */
export function joinNames(names: readonly string[], language: string): string {
  if (names.length < 2) return names[0] ?? '';
  const ListFormat = (Intl as { ListFormat?: typeof Intl.ListFormat }).ListFormat;
  if (typeof ListFormat === 'function') {
    try {
      return new ListFormat(language, { style: 'long', type: 'conjunction' }).format(names);
    } catch {
      // Unknown locale: fall through.
    }
  }
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/**
 * Podium places in display order (second, first, third), from the first three of the ranking.
 * With two players: second, first.
 */
export function podium(ranked: readonly RankedPlayer[]): RankedPlayer[] {
  const top = ranked.slice(0, 3);
  if (top.length < 2) return top;
  return top.length === 2 ? [top[1], top[0]] : [top[1], top[0], top[2]];
}

// ---------------------------------------------------------------------------
// "Play again" preset (route params)
// ---------------------------------------------------------------------------

export interface RoundPreset {
  players: number[];
  turns: number;
  categoryId: number | null;
}

/** Route params for "Play again": same players in the same order, same turns and topic. */
export function presetParams(round: Round): Record<string, string> {
  return {
    players: round.players.map((p) => p.member_id).join(','),
    turns: String(round.turns_per_player),
    category: round.category_id === null ? 'mix' : String(round.category_id),
  };
}

/** Reads `presetParams` back; null when there is no usable preset. */
export function parsePreset(params: {
  players?: string;
  turns?: string;
  category?: string;
}): RoundPreset | null {
  if (!params.players) return null;
  const ids = params.players
    .split(',')
    .map((s) => Number(s))
    .filter((n) => Number.isInteger(n) && n > 0);
  const players = [...new Set(ids)];
  if (players.length === 0) return null;
  const turns = Number(params.turns);
  const category = Number(params.category);
  return {
    players,
    turns: Number.isInteger(turns) && turns > 0 ? turns : DEFAULT_TURNS[0],
    categoryId: Number.isInteger(category) && category > 0 ? category : null,
  };
}
