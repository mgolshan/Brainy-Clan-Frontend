import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import type {
  Category,
  MePayload,
  Member,
  Round,
  RoundItem,
  RoundPayload,
  RoundPlayer,
  ThemeKey,
} from '@/api/types';
import {
  RoundSetupScreen,
  type SetupPreview,
  type SetupStep,
} from '@/features/familyRound/screens/RoundSetupScreen';
import { FamilyRoundCard } from '@/features/familyRound/components/FamilyRoundCard';
import { RoundPlayScreen } from '@/features/familyRound/screens/RoundPlayScreen';
import i18n from '@/i18n';
import { Screen, ThemeProvider, WORLD_ORDER } from '@/ui';

/**
 * Dev-only preview of the family round screens with sample data (no backend): `/dev/round`.
 * Query: view (setup | pin | setup-needed | pass | question | results | tie | stopped | card |
 * card-continue), world
 * (the device member's world for setup and results; the current player's world for pass and
 * question), scheme, scale, lang.
 */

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

const MEMBERS: Member[] = [
  member({
    id: 1,
    nickname: 'Mom',
    avatar: 'owl-mom',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    default_ui_theme: 'modern',
    pin: { set: true, managed_by: 'self', locked_until: null, can_change_own: true },
  }),
  member({
    id: 7,
    nickname: 'Sam',
    avatar: 'fox',
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: 'jungle' },
    pin: { set: false, managed_by: null, locked_until: null, can_change_own: false },
  }),
  member({
    id: 4,
    nickname: 'Léa',
    avatar: 'unicorn',
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: 'space' },
    pin: { set: true, managed_by: 'admin', locked_until: null, can_change_own: false },
  }),
  member({
    id: 2,
    nickname: 'Dad',
    avatar: 'bear-dad',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    default_ui_theme: 'modern',
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: 'castle' },
    pin: { set: true, managed_by: 'self', locked_until: null, can_change_own: true },
  }),
  member({
    id: 5,
    nickname: 'Max',
    avatar: 'tiger-teen',
    age_band: 'teen',
    is_child: false,
    default_ui_theme: 'sleek',
    accessibility: { text_scale: 1, reduced_motion: false, calm_timers: false, theme: 'neon' },
    pin: { set: false, managed_by: null, locked_until: null, can_change_own: false },
  }),
  member({
    id: 6,
    nickname: 'Grandma Rose',
    avatar: 'panda-grandma',
    age_band: 'senior',
    is_child: false,
    default_ui_theme: 'classic',
    pin: { set: false, managed_by: null, locked_until: null, can_change_own: true },
  }),
];

const ME: MePayload = {
  user: { id: 1, display_name: 'Mom', avatar: 'owl-mom', email: 'mom@example.com', locale: 'en' },
  member: MEMBERS[0],
  family: {
    id: 1,
    name: 'The Golshans',
    timezone: 'America/Toronto',
    country_code: 'CA',
    tier: 'family',
    owner_user_id: 1,
    member_count: 6,
  },
  policy: {
    purchases_allowed: true,
    family_round: { max_players: 6, turns_per_player: [3, 5] },
  },
  shared_device: null,
} as unknown as MePayload;

const category = (id: number, name: string): Category => ({
  id,
  slug: name.toLowerCase(),
  name,
  icon: null,
  parent_id: null,
  min_age: null,
  max_age: null,
  is_locked: false,
  challenge_types: ['multiple_choice'],
  children: [],
});

const CATEGORIES: Category[] = [
  category(1, 'Animals'),
  category(2, 'Space'),
  category(3, 'Math'),
  category(4, 'Geography'),
  category(5, 'Music'),
];

const QUESTIONS = [
  {
    question: 'Which animal is the largest on Earth?',
    choices: ['Elephant', 'Blue whale', 'Giraffe', 'Great white shark'],
  },
  {
    question: 'How many legs does a spider have?',
    choices: ['Six', 'Eight', 'Ten', 'Twelve'],
  },
  {
    question: 'Which planet is known as the Red Planet?',
    choices: ['Venus', 'Jupiter', 'Mars', 'Mercury'],
  },
];

function player(m: Member, theme: string, answered: number, correct: number): RoundPlayer {
  return {
    member_id: m.id,
    nickname: m.nickname,
    avatar: m.avatar,
    theme,
    answered,
    correct,
    points: correct,
  };
}

/** Sample round: Mom, Sam, Léa; 3 turns each; turn 5 of 9 (Sam's) with `world` for Sam. */
function sampleRound(id: number, world: string, view: string): RoundPayload {
  const order = [MEMBERS[0], MEMBERS[1], MEMBERS[2]];
  const players: RoundPlayer[] = [
    player(order[0], 'modern', 2, 1),
    player(order[1], world, 1, 1),
    player(order[2], 'space', 1, 0),
  ];
  const items: RoundItem[] = [];
  for (let turn = 1; turn <= 9; turn++) {
    const q = QUESTIONS[(turn - 1) % QUESTIONS.length];
    items.push({
      id: id * 100 + turn,
      turn,
      member_id: order[(turn - 1) % 3].id,
      category_id: 1,
      type: 'multiple_choice',
      points: 1,
      payload: {
        question: q.question,
        choices: q.choices.map((text, i) => ({ id: String.fromCharCode(97 + i), text })),
        image_url: null,
      },
      answered: turn < 5,
      is_correct: turn < 5 ? turn !== 3 && turn !== 4 : null,
    });
  }
  let round: Round = {
    id,
    status: 'active',
    turns_per_player: 3,
    category_id: null,
    started_by_member_id: 1,
    current_turn: { member_id: 7, round_item_id: id * 100 + 5, turn: 5, of: 9 },
    players,
    started_at: '2026-12-13T18:00:00Z',
    completed_at: null,
  };
  if (view === 'results' || view === 'tie' || view === 'stopped') {
    const done = view === 'tie' ? [3, 3, 1] : view === 'stopped' ? [2, 1, 1] : [2, 3, 1];
    round = {
      ...round,
      status: view === 'stopped' ? 'abandoned' : 'completed',
      current_turn: null,
      completed_at: '2026-12-13T18:09:00Z',
      players: players.map((p, i) => ({
        ...p,
        theme: i === 1 ? world : p.theme,
        answered: view === 'stopped' ? 2 : 3,
        correct: done[i],
        points: done[i],
      })),
    };
  }
  return { round, items };
}

function RoundView({ view, world }: { view: string; world: string }) {
  const [roundId] = useState(() => {
    const id = 9000 + Math.floor(Math.random() * 900);
    queryClient.setQueryData(queryKeys.familyRound(id), sampleRound(id, world, view));
    return id;
  });
  return <RoundPlayScreen roundId={roundId} revealCurrent={view === 'question'} />;
}

/** The Home entry card: "Family round", or "Continue the family round" (seeded queries). */
function CardView({ view, world }: { view: string; world: string }) {
  useState(() => {
    queryClient.setQueryData(queryKeys.family, { family: ME.family, members: MEMBERS });
    queryClient.setQueryData(
      queryKeys.currentRound,
      view === 'card-continue' ? sampleRound(9999, world, 'pass') : null,
    );
    return true;
  });
  return (
    <Screen title={i18n.t('tabs.home')}>
      <FamilyRoundCard />
    </Screen>
  );
}

function View({ view, world }: { view: string; world: string }) {
  const base: SetupPreview = {
    me: ME,
    members: MEMBERS,
    categories: CATEGORIES,
    order: [1, 7, 4, 2],
  };
  const step = (s: SetupStep): SetupPreview => ({ ...base, step: s });
  switch (view) {
    case 'pin':
      return <RoundSetupScreen preview={step({ kind: 'pin', memberId: 2 })} />;
    case 'setup-needed':
      return <RoundSetupScreen preview={step({ kind: 'setup', memberId: 6 })} />;
    case 'card':
    case 'card-continue':
      return <CardView view={view} world={world} />;
    case 'pass':
    case 'question':
    case 'results':
    case 'tie':
    case 'stopped':
      return <RoundView view={view} world={world} />;
    default:
      return <RoundSetupScreen preview={base} />;
  }
}

export function FamilyRoundPreview({
  view = 'setup',
  world,
  scheme,
  scale,
  lang,
}: {
  view?: string;
  world?: string;
  scheme?: string;
  scale?: string;
  lang?: string;
}) {
  const { i18n: inst } = useTranslation();
  useEffect(() => {
    if (lang === 'fr' || lang === 'en') void inst.changeLanguage(lang);
  }, [lang, inst]);
  const themeKey = (WORLD_ORDER as readonly string[]).includes(world ?? '')
    ? (world as ThemeKey)
    : 'modern';
  return (
    <ThemeProvider
      themeKey={themeKey}
      schemePreference={scheme === 'dark' ? 'dark' : 'light'}
      textScale={Number(scale) || 1}>
      <View key={`${view}-${lang}-${themeKey}`} view={view} world={themeKey} />
    </ThemeProvider>
  );
}
