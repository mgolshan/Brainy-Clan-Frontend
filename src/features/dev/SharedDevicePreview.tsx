import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type {
  MePayload,
  Member,
  PickerProfile,
  SharedDevice,
  SharedDevicePicker,
  ThemeKey,
} from '@/api/types';
import { FamilyDeviceSection } from '@/features/sharedDevice/components/FamilyDeviceSection';
import { MemberPinSection } from '@/features/sharedDevice/components/MemberPinSection';
import { MyPinSection } from '@/features/sharedDevice/components/MyPinSection';
import { CreatePinScreen } from '@/features/sharedDevice/screens/CreatePinScreen';
import { PickerScreen, type PickerStep } from '@/features/sharedDevice/screens/PickerScreen';
import i18n from '@/i18n';
import { Screen, ThemeProvider, WORLD_ORDER } from '@/ui';

/**
 * Dev-only preview of the shared-device screens with sample data (no backend): `/dev/shared`.
 * Query: view (picker | class | pin | parent | setup | student | create | device-off |
 * device-on | member), world, scheme, scale, lang.
 */

const DEVICE: SharedDevice = {
  id: 2,
  name: 'Living room tablet',
  platform: 'android',
  created_at: '2026-12-01T10:00:00Z',
  created_by_member_id: 1,
  last_switch_at: '2026-12-12T09:00:00Z',
  current_member_id: null,
};

const profile = (over: Partial<PickerProfile> & Pick<PickerProfile, 'member_id' | 'nickname'>) =>
  ({
    avatar: 'fox',
    role: 'member',
    age_band: 'child',
    is_child: true,
    theme: 'playful',
    lock: 'open',
    setup_with: [],
    admin_pin_unlocks: false,
    locked_until: null,
    ...over,
  }) as PickerProfile;

const FAMILY: PickerProfile[] = [
  profile({
    member_id: 1,
    nickname: 'Mom',
    avatar: 'owl-mom',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    theme: 'modern',
    lock: 'pin',
  }),
  profile({
    member_id: 2,
    nickname: 'Dad',
    avatar: 'bear-dad',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    theme: 'castle',
    lock: 'setup',
    setup_with: ['sign_in'],
  }),
  profile({ member_id: 3, nickname: 'Sam', avatar: 'fox', theme: 'jungle' }),
  profile({
    member_id: 4,
    nickname: 'Léa',
    avatar: 'unicorn',
    theme: 'space',
    lock: 'pin',
    admin_pin_unlocks: true,
  }),
  profile({
    member_id: 5,
    nickname: 'Max',
    avatar: 'tiger-teen',
    age_band: 'teen',
    is_child: false,
    theme: 'neon',
    lock: 'pin',
    locked_until: '2099-01-01T00:00:00Z',
  }),
  profile({ member_id: 6, nickname: 'Grandma Rose', avatar: 'panda-grandma', theme: 'classic' }),
];

const NAMES = [
  'Adam',
  'Aïcha',
  'Alex',
  'Amélie',
  'Ben',
  'Chloé',
  'Daniel',
  'Emma',
  'Ethan',
  'Farah',
  'Gabriel',
  'Hana',
  'Hugo',
  'Inès',
  'Jade',
  'Jules',
  'Kenji',
  'Léo',
  'Lina',
  'Lucas',
  'Maya',
  'Mila',
  'Noah',
  'Nora',
  'Omar',
  'Paul',
  'Rose',
  'Sacha',
  'Sofia',
  'Théo',
  'Tom',
  'Victor',
  'Yara',
  'Zoé',
  'Zack',
];
const SPECIES = ['fox', 'owl', 'panda', 'lion', 'koala', 'penguin', 'tiger', 'rabbit', 'frog'];
const CLASS: PickerProfile[] = [
  profile({
    member_id: 100,
    nickname: 'Ms. Martin',
    avatar: 'owl-mom',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    theme: 'modern',
    lock: 'pin',
  }),
  profile({
    member_id: 101,
    nickname: 'Mr. Diaz',
    avatar: 'lion-dad',
    role: 'admin',
    age_band: 'adult',
    is_child: false,
    theme: 'sea',
    lock: 'pin',
  }),
  ...NAMES.map((name, i) =>
    profile({
      member_id: 200 + i,
      nickname: name,
      avatar: SPECIES[i % SPECIES.length],
      theme: WORLD_ORDER[i % WORLD_ORDER.length],
      lock: i % 5 === 0 ? 'setup' : 'pin',
      setup_with: i % 5 === 0 ? ['sign_in_code', 'admin_pin'] : [],
    }),
  ),
];

function picker(profiles: PickerProfile[], tier: string, name: string): SharedDevicePicker {
  return {
    shared_device: { ...DEVICE, name },
    family: { id: 1, name: tier === 'classroom' ? 'Grade 3 – Room 12' : 'The Golshans', tier },
    auto_lock_minutes: 5,
    profiles,
  };
}

function me(shared: boolean, tier = 'family'): MePayload {
  const member = {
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
    joined_at: '2026-10-10T14:00:00Z',
    pin: { set: true, managed_by: 'self', locked_until: null, can_change_own: true },
  } as unknown as Member;
  return {
    user: { id: 1, display_name: 'Mom', avatar: 'owl-mom', email: 'mom@example.com', locale: 'en' },
    member,
    family: {
      id: 1,
      name: 'The Golshans',
      timezone: 'America/Toronto',
      country_code: 'CA',
      tier,
      owner_user_id: 1,
      member_count: 6,
    },
    policy: {
      purchases_allowed: true,
      shared_devices: { auto_lock_minutes: 5, max: 3 },
    },
    shared_device: shared ? DEVICE : null,
  } as unknown as MePayload;
}

const CHILD = {
  ...me(false).member,
  id: 4,
  nickname: 'Léa',
  avatar: 'unicorn',
  role: 'member',
  age_band: 'child',
  is_child: true,
  pin: {
    set: true,
    managed_by: 'admin',
    locked_until: '2099-01-01T15:05:00Z',
    can_change_own: false,
  },
} as Member;

function View({ view }: { view: string }) {
  const family = picker(FAMILY, 'family', 'Living room tablet');
  const lea = FAMILY[3];
  switch (view) {
    case 'class':
      return <PickerScreen preview={{ data: picker(CLASS, 'classroom', 'Class tablet') }} />;
    case 'pin':
      return <PickerScreen preview={{ data: family, step: { kind: 'pin', profile: lea } }} />;
    case 'parent':
      return (
        <PickerScreen
          preview={{ data: family, step: { kind: 'parentPin', profile: lea, parent: FAMILY[0] } }}
        />
      );
    case 'setup':
      return (
        <PickerScreen preview={{ data: family, step: { kind: 'setup', profile: FAMILY[1] } }} />
      );
    case 'student': {
      const step: PickerStep = { kind: 'setup', profile: CLASS[2] };
      return <PickerScreen preview={{ data: picker(CLASS, 'classroom', 'Class tablet'), step }} />;
    }
    case 'create':
      return <CreatePinScreen />;
    case 'device-off':
    case 'device-on': {
      const data = me(view === 'device-on');
      return (
        <Screen title={i18n.t('tabs.profile')}>
          <MyPinSection member={data.member!} />
          <FamilyDeviceSection me={data} />
        </Screen>
      );
    }
    case 'member':
      return (
        <Screen title="Léa" back>
          <MemberPinSection member={CHILD} tier="family" isSelf={false} />
        </Screen>
      );
    default:
      return <PickerScreen preview={{ data: family }} />;
  }
}

export function SharedDevicePreview({
  view = 'picker',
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
      <View key={`${view}-${lang}`} view={view} />
    </ThemeProvider>
  );
}
