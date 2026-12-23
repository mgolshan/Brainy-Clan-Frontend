/**
 * Types for the Brainy Clan API v1.
 * Source of truth: ../Brainy-Clan-Backend/docs/API.md — keep these in sync with it, never guess.
 */

import { AVATAR_KEYS, type AvatarKey } from '@/ui/avatars/keys';

// ---------------------------------------------------------------------------
// Envelope & errors
// ---------------------------------------------------------------------------

/** Every success body is `{ data: ... }`. */
export interface Envelope<T> {
  data: T;
}

export type ApiErrorCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'invalid_credentials'
  | 'forbidden'
  | 'member_limit_reached'
  | 'adult_limit_reached'
  | 'category_not_allowed'
  | 'no_family'
  | 'already_in_family'
  | 'invite_invalid'
  | 'sign_in_code_invalid'
  | 'social_token_invalid'
  | 'social_signup_incomplete'
  | 'social_account_taken'
  | 'last_sign_in_method'
  | 'session_not_active'
  | 'item_already_answered'
  | 'family_owner_cannot_leave'
  | 'second_chance_unavailable'
  | 'ad_reward_pending'
  | 'app_update_required'
  | 'goal_limit_reached'
  | 'rate_limited'
  | 'login_locked'
  | 'world_locked'
  | 'chat_disabled'
  | 'chat_read_only'
  | 'chat_off'
  | 'plan_required'
  | 'subscription_exists'
  | 'web_checkout_unavailable'
  | 'referral_code_invalid'
  | 'referral_code_locked'
  | 'owner_too_young'
  | 'classroom_consent_required'
  | 'warmup_unavailable'
  // Shared devices and profile PINs (contract 2026-12-12)
  | 'pin_incorrect'
  | 'pin_locked'
  | 'pin_setup_required'
  | 'pin_setup_unavailable'
  | 'pin_managed_by_admin'
  | 'pin_managed_by_member'
  | 'shared_device_invalid'
  | 'shared_device_limit_reached'
  | 'already_shared_device'
  // Family round (contract 2026-12-13)
  | 'round_content_unavailable'
  | 'round_turn_mismatch'
  | 'round_not_active'
  // Lessons ("Watch & Learn", contract 2026-12-22)
  | 'lesson_locked'
  | 'not_found';

/** Error body: `errors` only on 422. */
export interface ApiErrorBody {
  message: string;
  code?: ApiErrorCode | (string & {});
  errors?: Record<string, string[]>;
  /**
   * `login_locked` / `pin_locked` (429): seconds until it may be tried again (also the
   * `Retry-After` header).
   */
  retry_after?: number;
  /** `pin_incorrect` (422): wrong PINs left before the next lock. */
  attempts_left?: number;
  /**
   * Family round (contract 2026-12-13): the player a `pin_incorrect` / `pin_locked` /
   * `pin_setup_required` / `round_content_unavailable` error is about.
   */
  member_id?: number;
  /**
   * `owner_too_young` (403): the minimum owner age that was missed (18 to create a family or
   * own a Classroom plan).
   */
  min_age?: number;
}

// ---------------------------------------------------------------------------
// Shared objects
// ---------------------------------------------------------------------------

/** The Clan avatar keys (22 species × kid/teen/mom/dad/grandma/grandpa), see `@/ui/avatars`. */
export { AVATAR_KEYS, type AvatarKey };

/**
 * Theme "world" keys (contract 2026-10-23): `playful` is shown as "Candy Land", `sleek` as
 * "Glass". Any member may pick any world.
 */
export const THEME_KEYS = [
  'playful',
  'sleek',
  'modern',
  'classic',
  'jungle',
  'space',
  'neon',
  // Phase 2 (contract 2026-10-23): unlocks come from `GET /me/worlds`.
  'sea',
  'dino',
  'sticker',
  'lofi',
  'nature',
  'midnight',
  // Contract 2026-11-08: three more Family-plan worlds.
  'castle',
  'arctic',
  'robot',
] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];

/** Age band codes come from the backend `age_bands` table; these are the seeded ones. */
export type AgeBand = 'child' | 'teen' | 'adult' | 'senior' | (string & {});

export type Platform = 'ios' | 'android' | 'web';

export interface User {
  id: number;
  display_name: string;
  /** One of AVATAR_KEYS (typed loosely so an unknown key never crashes the app). */
  avatar: string | null;
  /** `null` for children. */
  email: string | null;
  locale: string;
  /** Only for the user themself and family admins. */
  birth_year?: number | null;
  birth_month?: number | null;
}

/**
 * Family plan tier (B12). Paid tiers rank `family` < `big_clan` < `classroom`; an unknown value
 * is treated like a paid plan named by `tier` (never crash on it).
 */
export type FamilyTier = 'free' | 'family' | 'big_clan' | 'classroom' | (string & {});

export interface Family {
  id: number;
  name: string;
  timezone: string;
  country_code: string;
  tier: FamilyTier;
  owner_user_id: number;
  member_count: number;
  /** Admin view of `GET /family` only (B10): the family's referral code, once set. */
  referral_code?: string | null;
  /**
   * Chat profanity filter (B12 step 2, every plan, default on). Optional until every backend
   * serves it (absent = on).
   */
  chat_filter?: boolean;
  /**
   * The **effective** chat mode (B12 step 2): always `normal` when `policy.chat.modes_allowed`
   * is false. Optional until served (absent = `normal`); unknown values are treated as `normal`.
   */
  chat_mode?: ChatMode;
  /**
   * Classroom setup state (B12 step 3): set only on the `classroom` tier, else `null`. Optional
   * until every backend serves it (absent = not a Classroom).
   */
  classroom?: ClassroomState | null;
}

/** Family `classroom` (B12 step 3): what the teacher has set up so far. */
export interface ClassroomState {
  /** The consent version a teacher of this family accepted (`null` = not yet). */
  consent_version: string | null;
  consent_accepted_at: string | null;
  students_count: number;
  /** Last time code cards were issued (`null` = never). */
  codes_issued_at: string | null;
  /** Start of the current season (points cleared by "new year"); `null` = no season yet. */
  season_started_at: string | null;
}

/** Family chat mode (B12 step 2, Classroom only): `announcements` = only family admins post. */
export type ChatMode = 'normal' | 'announcements' | 'off' | (string & {});

export interface Accessibility {
  text_scale: number;
  reduced_motion: boolean;
  calm_timers: boolean;
  /** `null` = use the policy default (`ui_theme`). */
  theme: ThemeKey | null;
  /**
   * Sound effects + haptics: `null` = use the policy default
   * (`accessibility_defaults.sound_effects`). Optional until every backend serves it.
   */
  sound_effects?: boolean | null;
}

export type MemberRole = 'admin' | 'member';
export type MemberStatus = 'active' | (string & {});

export interface Member {
  id: number;
  user_id: number;
  nickname: string;
  avatar: string | null;
  role: MemberRole;
  age_band: AgeBand;
  is_child: boolean;
  /** Only for the member themself and for admins. */
  birth_year?: number | null;
  birth_month?: number | null;
  difficulty_override: number | null;
  accessibility: Accessibility;
  /** Theme the member's age-band policy gives (what "Automatic" resolves to). */
  default_ui_theme: ThemeKey;
  /**
   * `false` when the stored `accessibility.theme` is no longer unlocked for this member (e.g. the
   * family plan ended): the app then shows `default_ui_theme`; the stored choice is kept.
   * `true` when `theme` is null. Optional until every backend serves it (absent = unlocked).
   */
  theme_unlocked?: boolean;
  status: MemberStatus;
  joined_at: string;
  /**
   * Email login (`null` = signs in with codes only). Only present for the member themself and
   * for admins (omitted otherwise).
   */
  email?: string | null;
  /** Whether the email login has a password yet. Same visibility as `email`. */
  has_password?: boolean;
  /**
   * The member's band policy lets an admin give them an email login. Same visibility as
   * `email`.
   */
  email_login_allowed?: boolean;
  /**
   * The member can sign in without the family (email login or a linked Google/Apple/Facebook
   * account); members without one are erased with the family. Same visibility as `email`.
   */
  has_own_login?: boolean;
  /**
   * Family chat on for this member (contract 2026-10-23, default true; an admin turns it off).
   * Optional until every backend serves it (absent = on).
   */
  chat_enabled?: boolean;
  /**
   * Profile PIN state (contract 2026-12-12). Same visibility as `email` (the member themself and
   * admins); optional until every backend serves it.
   */
  pin?: MemberPin;
}

/** Who set a profile PIN: the member themself or a family admin. */
export type PinManagedBy = 'self' | 'admin';

/** Member `pin` (the PIN itself is never returned). */
export interface MemberPin {
  set: boolean;
  /** `null` when no PIN is set. */
  managed_by: PinManagedBy | null;
  /** Set while too many wrong PINs keep this profile locked. */
  locked_until: string | null;
  /** Adult band, or the family is a Classroom: the member sets their own PIN (`PUT /me/pin`). */
  can_change_own: boolean;
}

export interface Policy {
  age_band: AgeBand;
  age: number | null;
  is_child: boolean;
  ui_theme: ThemeKey;
  tier: FamilyTier;
  ads_allowed: boolean;
  purchases_allowed: boolean;
  collect_email: boolean;
  /** An admin may give a member of this band an email login. */
  email_login_allowed: boolean;
  difficulty: { min: number; max: number; default: number };
  second_chance: {
    free_per_day: number;
    free_used_today: number;
    ad_allowed: boolean;
    redemption_allowed: boolean;
  };
  /**
   * How rewarded ads must be requested (AdMob request configuration), from the band policy.
   * Optional until the B9 backend serves it: the app then keeps safe defaults
   * (non-personalized, rating G).
   */
  ad_request?: AdRequestPolicy;
  /**
   * `max_active_goals`: `null` = unlimited. `max_adults` (B12 step 3, every tier): seats for
   * adults (age bands with `purchases_allowed`, i.e. adult / senior); `null` = unlimited (2 on
   * classroom). Optional until every backend serves it (absent = unlimited).
   */
  limits: {
    max_members: number;
    max_categories: number;
    max_active_goals: number | null;
    max_adults?: number | null;
  };
  accessibility_defaults: Omit<Accessibility, 'theme'>;
  feature_flags: Record<string, unknown>;
  /**
   * Family chat tier settings (server data). Optional until served. `modes_allowed` (B12 step 2,
   * Classroom only): the admin may set `chat_mode`; absent = false.
   */
  chat?: { retention_days: number; modes_allowed?: boolean };
  /**
   * Shared devices (contract 2026-12-12): idle minutes before a shared device goes back to the
   * picker, and the tier's limit of shared devices. Optional until every backend serves it.
   */
  shared_devices?: { auto_lock_minutes: number; max: number };
  /**
   * Family round (contract 2026-12-13): most players in one round (global setting, 2–6) and the
   * allowed turns per player. Optional until every backend serves it.
   */
  family_round?: FamilyRoundPolicy;
  /**
   * Lessons (contract 2026-12-22): open lesson categories and lessons per category on this tier;
   * `null` = no limit. Optional until every backend serves it. The app only renders `is_locked`
   * from the API; it never applies these numbers itself.
   */
  lessons?: { max_categories: number | null; max_lessons_per_category: number | null };
}

/** Policy `family_round`. */
export interface FamilyRoundPolicy {
  max_players: number;
  turns_per_player: number[];
}

/** Policy `ad_request`: AdMob `requestNonPersonalizedAdsOnly`, `tagForUnderAgeOfConsent`, `maxAdContentRating`. */
export interface AdRequestPolicy {
  non_personalized: boolean;
  under_age_of_consent: boolean;
  max_ad_content_rating: 'G' | 'PG' | 'T' | 'MA' | (string & {});
}

// ---------------------------------------------------------------------------
// Legal, consent and privacy (B9)
// ---------------------------------------------------------------------------

export interface LegalDocument {
  /** e.g. `2026-10-16`. */
  version: string;
  /** HTML page (`?lang=fr` for French). */
  url: string;
  /** Short localized "what changed in this version" text for re-acceptance (`?lang=fr`). */
  summary: string | null;
}

/** `GET /legal` (public). */
export interface LegalInfo {
  terms: LegalDocument;
  privacy: LegalDocument;
  /**
   * Classroom consent statement (B12 step 3): its current version and the website page
   * (`/legal/classroom`) with the statement and the Classroom terms. Optional until served.
   */
  classroom_consent?: { version: string; text_url: string };
}

/** `me.legal`: adults whose accepted versions are older than the current ones must re-accept. */
export interface MeLegal {
  /** True for non-child users whose accepted versions differ from the current ones. */
  needs_acceptance: boolean;
  /** Current versions. */
  terms_version: string;
  privacy_version: string;
  /** The user's last accepted versions (`null` = never accepted). */
  accepted_terms_version: string | null;
  accepted_privacy_version: string | null;
}

/** `POST /me/legal-acceptance` (must equal the current versions) → 204. */
export interface LegalAcceptanceBody {
  terms_version: string;
  privacy_version: string;
}

/**
 * `GET /me/export` (any non-child user; children get 403; 1 per hour → 429): the user's own data
 * (right of access). Record contents are server-defined (devices and social accounts without
 * tokens); the app saves the whole payload as a JSON file and never interprets the records.
 */
export interface MeExport {
  exported_at: string;
  user: Record<string, unknown>;
  memberships: Record<string, unknown>[];
  point_entries: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
  goals: Record<string, unknown>[];
  consents: Record<string, unknown>[];
  devices: Record<string, unknown>[];
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

export interface Health {
  status: 'ok' | (string & {});
  api_version: string;
  min_app_version: string;
  time: string;
}

// ---------------------------------------------------------------------------
// Auth & me
// ---------------------------------------------------------------------------

export interface DeviceInfo {
  device_name: string;
  platform: Platform;
}

export interface MePayload {
  user: User;
  member: Member | null;
  family: Family | null;
  policy: Policy;
  /** B9: absent on older backends (treated as "nothing to accept"). */
  legal?: MeLegal;
  /**
   * The shared device this token is bound to, `null` on a personal device (contract 2026-12-12;
   * optional until every backend serves it).
   */
  shared_device?: SharedDevice | null;
}

export interface AuthPayload extends MePayload {
  token: string;
}

export interface RegisterBody extends DeviceInfo {
  display_name: string;
  email: string;
  password: string;
  birth_year: number;
  birth_month: number;
  locale?: string;
  /** B9: the user agreed to the current Terms and Privacy Policy (422 on `accept_terms` otherwise). */
  accept_terms: true;
}

export interface LoginBody extends DeviceInfo {
  email: string;
  password: string;
}

export interface JoinBody extends DeviceInfo {
  code: string;
  email?: string;
  password?: string;
  /** B9: required when joining as an adult with an email login. */
  accept_terms?: true;
}

/** `POST /auth/code`: sign in with an admin-issued one-time sign-in code. */
export interface CodeSignInBody extends DeviceInfo {
  code: string;
}

/**
 * `POST /auth/password/forgot` (public). Always **202** `{ data: { sent: true } }`, whether or not
 * the email has an account (no account discovery); the reset itself happens on the website page
 * linked from the email.
 */
export interface ForgotPasswordBody {
  email: string;
  locale?: 'en' | 'fr';
}

export interface ForgotPasswordResult {
  sent: true;
}

/** Social sign-in providers (`/auth/social/{provider}`, `/me/social-accounts/{provider}`). */
export type SocialProvider = 'google' | 'facebook' | 'apple';

/**
 * `POST /auth/social/{provider}` (adults only). `token`: Google **ID token** / Facebook **access
 * token** / Apple **identity token**. Birth data only for a first-time sign-up (after 422
 * `social_signup_incomplete`). Apple: `nonce` is the raw nonce whose SHA-256 went to Apple, and
 * `display_name` carries the name Apple shares only on the first authorization.
 */
export interface SocialSignInBody extends DeviceInfo {
  token: string;
  nonce?: string;
  /** Apple only: the sign-in result's authorization code (server revokes Apple tokens later). */
  authorization_code?: string;
  birth_year?: number;
  birth_month?: number;
  display_name?: string;
  locale?: string;
  /** B9: required with the birth data of a first-time sign-up. */
  accept_terms?: true;
}

/** A Google/Facebook/Apple account linked to the signed-in user (`GET /me/social-accounts`). */
export interface SocialAccount {
  provider: SocialProvider;
  email: string | null;
  linked_at: string;
}

/** `PUT /me/password`; `current_password` only when the member already `has_password`. */
/**
 * Why `DELETE /me` is not possible: `family_owner` (owner of a family with other members),
 * `child_account` (below the adult band — a family admin removes them).
 */
export type DeletionBlocker = 'family_owner' | 'child_account' | (string & {});

/** `GET /me/deletion-check`. */
export interface DeletionCheck {
  can_delete: boolean;
  blockers: DeletionBlocker[];
  /** The caller owns the family and is its only member: the family is deleted too. */
  deletes_family: boolean;
  /** Active/grace store subscription: must be cancelled in the store (deletion doesn't). */
  active_subscription: boolean;
  store: SubscriptionStore | null;
}

/** `DELETE /me` body. */
export interface DeleteAccountBody {
  confirm: 'DELETE';
}

/** `DELETE /family` body (owner). `confirm` is the family name. */
export interface DeleteFamilyBody {
  confirm: string;
  delete_my_account?: boolean;
}

export interface UpdatePasswordBody {
  password: string;
  password_confirmation: string;
  current_password?: string;
}

export interface UpdateMeBody {
  display_name?: string;
  avatar?: AvatarKey;
  locale?: string;
}

export interface UpdateAccessibilityBody {
  text_scale?: number;
  reduced_motion?: boolean;
  calm_timers?: boolean;
  theme?: ThemeKey | null;
  sound_effects?: boolean | null;
}

/**
 * FTUE onboarding progress (B12 step 4, `docs/FTUE-CONTRACT.md`): `GET /me/onboarding`,
 * `POST /me/onboarding/{step}`, `POST /me/onboarding/dismiss`, `POST /me/onboarding/restore`. Older servers answer 404 (the app
 * then hides the checklist, coach marks and sheets).
 */
export type OnboardingStepKey =
  | 'welcome'
  | 'create_family'
  | 'pick_world'
  | 'add_member'
  | 'co_admin'
  | 'first_game'
  | 'first_goal'
  | 'say_hi'
  | 'welcome_family'
  | 'avatar_world'
  | 'family_goal'
  | 'classroom_welcome'
  | 'class_details'
  | 'roster'
  | 'code_cards'
  | 'chat_mode'
  | 'end_of_year'
  | 'code_sign_in'
  | 'tip_play'
  | 'tip_goals'
  | 'tip_chat'
  | 'upgrade_family'
  | 'upgrade_big_clan'
  | 'upgrade_classroom';

/** The FTUE flow the server picked (owner, other member, teacher, student). */
export type OnboardingFlow = 'owner' | 'member' | 'teacher' | 'student';

export interface Onboarding {
  /** Every known key → `done_at` (ISO UTC) or `null`; a missing key reads as `null`. */
  steps: Partial<Record<OnboardingStepKey, string | null>>;
  /** When the user hid the "Getting started" checklist (`null` = shown). */
  dismissed_at: string | null;
  /** The server's flow (absent on older servers: the app derives it from `GET /me`). */
  flow?: OnboardingFlow;
  /** The flow's ordered required steps from the server (absent: the app derives them). */
  required_steps?: OnboardingStepKey[];
  /** The flow's optional steps from the server (shown after the required ones). */
  optional_steps?: OnboardingStepKey[];
}

export interface MeStats {
  points_today: number;
  points_week: number;
  points_total: number;
  streak: { current: number; longest: number };
}

// ---------------------------------------------------------------------------
// Family
// ---------------------------------------------------------------------------

export interface CreateFamilyBody {
  name: string;
  timezone: string;
  country_code: string;
}

export interface FamilyPayload {
  family: Family;
  members: Member[];
}

export interface UpdateFamilyBody {
  name?: string;
  timezone?: string;
  /** Admin: chat profanity filter (every plan). */
  chat_filter?: boolean;
  /** Admin, only when `policy.chat.modes_allowed` (else 403 `plan_required`). */
  chat_mode?: ChatMode;
}

export interface UpdateMemberBody {
  nickname?: string;
  avatar?: AvatarKey;
  difficulty_override?: number | null;
  birth_year?: number;
  birth_month?: number;
  /** `admin` only for adults (adult / senior band): a child or teen gets 422 on `role`. */
  role?: MemberRole;
  accessibility?: Partial<Accessibility>;
  /** Adds, changes or removes (`null`) the member's email login. */
  email?: string | null;
  /** Family chat on/off for the member. */
  chat_enabled?: boolean;
}

/** `POST /family/members/{member}/sign-in-codes` (valid 15 minutes, single use). */
export interface SignInCode {
  code: string;
  member_id: number;
  expires_at: string;
}

/** A signed-in device of a member (`GET /family/members/{member}/devices`). */
export interface MemberDevice {
  id: number;
  name: string;
  platform: Platform | (string & {});
  app_version: string | null;
  last_seen_at: string | null;
  /** The device making this request. */
  is_current: boolean;
  /** The shared device this sign-in is on (contract 2026-12-12), `null` on a personal device. */
  shared_device_id?: number | null;
}

export interface Invite {
  id: number;
  code: string;
  nickname: string;
  avatar: string | null;
  age_band: AgeBand;
  birth_year: number;
  birth_month: number;
  expires_at: string;
  created_at: string;
}

export interface CreateInviteBody {
  nickname: string;
  birth_year: number;
  birth_month: number;
  avatar?: AvatarKey;
  /**
   * B9: the admin is the child's parent/guardian (or has their permission) and agrees to the
   * privacy policy for the child's data. Required (422 on `parental_consent`) when the birth date
   * falls in a band with `is_child`; the server decides.
   */
  parental_consent?: boolean;
}

/**
 * `GET /family/invites/preview?birth_year=&birth_month=` (admin): what an invite for this birth
 * date means, so the form shows the parental-consent checkbox only when needed.
 */
export interface InvitePreview {
  age_band: AgeBand;
  is_child: boolean;
  parental_consent_required: boolean;
  email_login_allowed: boolean;
}

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

export type CategoryIcon =
  | 'grid'
  | 'puzzle'
  | 'quote'
  | 'globe'
  | 'landmark'
  | 'leaf'
  | 'calculator'
  | 'book'
  | 'bulb'
  | 'language'
  | 'rocket'
  | 'earth'
  | 'palette'
  | 'restaurant'
  | 'football'
  | 'shield'
  | 'sparkles'
  | 'crossmath'
  | 'maze'
  | 'lock';

export interface Category {
  id: number;
  slug: string;
  name: string;
  /** Short key, see CategoryIcon (typed loosely: unknown keys fall back to a default icon). */
  icon: string | null;
  parent_id: number | null;
  min_age: number | null;
  max_age: number | null;
  is_locked: boolean;
  challenge_types: string[];
  children: Category[];
}

// ---------------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------------

export type SessionStatus = 'active' | 'redemption' | 'failed' | 'completed' | 'abandoned';

/**
 * `normal` game, or the FTUE `warmup` (API.md "Warm-up game (FTUE, 2026-12-12)"): a couple of
 * easy multiple-choice items that completes after the last answer, right or wrong.
 */
/** `play` / `lesson` from the lessons contract (2026-12-22); older servers send `normal`. */
export type SessionMode = 'normal' | 'play' | 'warmup' | 'family_round' | 'lesson';

export interface PlaySession {
  id: number;
  category_id: number;
  status: SessionStatus;
  target_points: number;
  blunder_cap: number;
  mistakes: number;
  points: number;
  answered: number;
  second_chances_used: number;
  second_chance: {
    free_remaining_today: number;
    ad_available: boolean;
    redemption_available: boolean;
  };
  started_at: string;
  completed_at: string | null;
  /** Absent on servers older than 2026-12-12 (read as `normal`). */
  mode?: SessionMode;
}

/** `type` is a challenge type key; unknown keys must be skipped by the app. */
export interface SessionItem<TPayload = unknown> {
  id: number;
  position: number;
  type: string;
  is_redemption: boolean;
  /** What a correct answer is worth (1 for most types; bigger puzzles more). */
  points: number;
  payload: TPayload;
  answered: boolean;
}

export interface SessionPayload {
  session: PlaySession;
  items: SessionItem[];
}

/** `GET /play/sessions/current`: the member's most recent unfinished session, or `null`. */
export type CurrentSession = SessionPayload | null;

/**
 * `POST /play/sessions`: a normal game needs `category_id`; a warm-up (`mode: "warmup"`) lets the
 * server pick the category.
 */
export type StartSessionBody = { category_id: number; mode?: 'normal' } | { mode: 'warmup' };

export interface AnswerBody {
  session_item_id: number;
  response: unknown;
  time_ms: number;
}

export interface AnswerResult {
  is_correct: boolean;
  correct_response: unknown;
  explanation: string | null;
  points_awarded: number;
  session: PlaySession;
}

export type SecondChanceMethod = 'free' | 'ad';

export interface SecondChanceBody {
  method: SecondChanceMethod;
  reward_ref?: string;
}

// Challenge payloads ---------------------------------------------------------

export interface Choice {
  id: string;
  text: string;
}

export interface MultipleChoicePayload {
  question: string;
  choices: Choice[];
  image_url: string | null;
}

export interface WisdomCardPayload {
  card: { text: string; author: string | null; source: string | null };
  question: string;
  choices: Choice[];
}

export interface ChoiceResponse {
  choice_id: string;
}

/** `sudoku`: 0 = empty cell. `box` = [rows, cols] of one box. */
export interface SudokuPayload {
  size: 4 | 6 | 9;
  box: [number, number];
  grid: number[][];
}

/** `sudoku` response and correct_response (the full grid / the solution). */
export interface SudokuResponse {
  grid: number[][];
}

export type MathAnswerFormat = 'integer' | 'decimal' | 'fraction';

export interface MathSprintPayload {
  question: string;
  answer_format: MathAnswerFormat;
  /** Advisory countdown; `null` = no timer. Answering late still counts. */
  time_limit_ms: number | null;
}

/** `math_sprint` response and correct_response (fractions as "3/4"). */
export interface MathSprintResponse {
  value: string;
}

export interface AnagramPayload {
  variant: 'anagram';
  letters: string[];
  hint: string | null;
}

export interface MissingLetterPayload {
  variant: 'missing_letter';
  /** `_` = one missing letter (maybe several). */
  pattern: string;
  hint: string | null;
}

export interface WordSearchPayload {
  variant: 'word_search';
  grid: string[][];
  words: string[];
}

export type WordPuzzlePayload = AnagramPayload | MissingLetterPayload | WordSearchPayload;

/** [row, col], zero-based. */
export type GridCell = [number, number];

export interface WordPlacement {
  word: string;
  start: GridCell;
  end: GridCell;
}

/** `anagram` / `missing_letter` response and correct_response. */
export interface WordResponse {
  word: string;
}

/** `word_search` response and correct_response (all placements). */
export interface WordSearchResponse {
  found: WordPlacement[];
}

/**
 * `memory_match` (brain game): `cards` are the face-down positions (row-major, zero-based), each
 * face a Clan kid avatar key appearing exactly twice; 3–10 pairs.
 */
export interface MemoryMatchPayload {
  cols: number;
  cards: string[];
  max_attempts: number;
}

/** `memory_match` response: every pair of positions turned over, in order. */
export interface MemoryMatchResponse {
  attempts: [number, number][];
}

/** `memory_match` correct_response. */
export interface MemoryMatchCorrectResponse {
  attempts: null;
  cards: string[];
}

/**
 * `pattern_sequence` (brain game): 3–6 pads (Clan kid avatar keys), the sequence of pad indexes
 * to repeat (length 3–9) and how long each step is shown.
 */
export interface PatternSequencePayload {
  pads: string[];
  sequence: number[];
  show_ms: number;
}

/** `pattern_sequence` response and correct_response (the sequence). */
export interface PatternSequenceResponse {
  input: number[];
}

/** `nonogram` (brain games): clue runs per row (top→bottom) and column (left→right). */
export interface NonogramPayload {
  rows: number;
  cols: number;
  row_clues: number[][];
  col_clues: number[][];
}

/** `nonogram` response: 1 = filled, 0 = empty (row-major). */
export interface NonogramResponse {
  grid: number[][];
}

/** `nonogram` correct_response: the solution and its localized picture name. */
export interface NonogramCorrectResponse {
  grid: number[][];
  title: string | null;
}

/** Named palette colors of the spot-the-difference art. */
export type SpotColor =
  'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'brown' | 'white';

/** One object of a spot-the-difference picture; `x`/`y`/`size` are fractions of the width. */
export interface SpotObject {
  id: string;
  /** Clan kid avatar key or a prop key (tree, sun, cloud, …). */
  kind: string;
  x: number;
  y: number;
  size: number;
  color: SpotColor;
  flip: boolean;
}

export type SpotChangeKind = 'missing' | 'color' | 'size' | 'flip';

/** A change applied to the right picture (`value`: color key, new size, true, or null). */
export interface SpotChange {
  id: string;
  object_id: string;
  change: SpotChangeKind;
  value: SpotColor | number | boolean | null;
}

export interface SpotDifferencePayload {
  /** Picture width / height. */
  aspect: number;
  objects: SpotObject[];
  changes: SpotChange[];
  max_misses: number;
}

/** `spot_difference` response: taps normalized 0–1 within the tapped picture, [x, y]. */
export interface SpotDifferenceResponse {
  taps: [number, number][];
}

/** A Cross Math operator as sent by the API (the app shows `*` as ×, `/` as ÷). */
export type CrossMathOperator = '+' | '-' | '*' | '/' | '=';

/**
 * One Cross Math cell: a given number, `"?"` (a blank to fill), an operator or `=`, or `null`
 * (an empty square of the lattice).
 */
export type CrossMathCell = number | '?' | CrossMathOperator | null;

/**
 * `cross_math` (level-up puzzle): a number lattice, row-major. Numbers on even rows and even
 * columns, operators between them; every even row and column is one equation (normal
 * precedence). `bank` = the numbers to place, one per blank, sorted ascending (may repeat).
 */
export interface CrossMathPayload {
  rows: number;
  cols: number;
  cells: CrossMathCell[][];
  bank: number[];
}

/** `[row, col, value]` for one blank. */
export type CrossMathFill = [number, number, number];

/** `cross_math` response: one fill per blank. */
export interface CrossMathResponse {
  fills: CrossMathFill[];
}

/** `cross_math` correct_response: the generator's solution. */
export interface CrossMathCorrectResponse {
  fills: CrossMathFill[];
}

/**
 * `maze` (level-up puzzle): `cells[r][c]` is a wall bitmask (1 north, 2 east, 4 south, 8 west).
 * Perfect maze; every star must be collected on the way from `start` to `goal`.
 */
export interface MazePayload {
  rows: number;
  cols: number;
  cells: number[][];
  start: GridCell;
  goal: GridCell;
  stars: GridCell[];
}

/** `maze` response: every cell walked through, in order (revisits allowed). */
export interface MazeResponse {
  path: GridCell[];
}

/** `maze` correct_response: a shortest route through all stars. */
export interface MazeCorrectResponse {
  path: GridCell[];
}

/**
 * `code_breaker` (level-up puzzle): `pegs` are Clan kid avatar keys (4–8), `code` indices into
 * `pegs` (distinct when `repeats` is false). The app scores every guess itself.
 */
export interface CodeBreakerPayload {
  pegs: string[];
  length: number;
  repeats: boolean;
  max_guesses: number;
  code: number[];
}

/** `code_breaker` response: every guess, in order (indices into `pegs`). */
export interface CodeBreakerResponse {
  guesses: number[][];
}

/** `code_breaker` correct_response. */
export interface CodeBreakerCorrectResponse {
  guesses: null;
  code: number[];
}

// ---------------------------------------------------------------------------
// Goals (B6)
// ---------------------------------------------------------------------------

export type GoalMode = 'competition' | 'cooperation';
export type GoalPeriodType = 'daily' | 'weekly' | 'monthly';
export type GoalPeriodStatus = 'open' | 'closed';

export interface GoalScope {
  category_id: number;
  name: string;
}

export interface GoalPlanMember {
  member_id: number;
  nickname: string;
  avatar: string | null;
  target_override: number | null;
}

export interface GoalProgressEntry {
  member_id: number;
  nickname: string;
  avatar: string | null;
  points: number;
  target: number;
  reached: boolean;
  rank: number;
}

export interface GoalProgress {
  period_id: number;
  starts_at: string;
  ends_at: string;
  status: GoalPeriodStatus;
  team_total: number;
  target_points: number;
  reached: boolean;
  /** Sorted by rank (ties share a rank). */
  entries: GoalProgressEntry[];
}

export interface GoalPlan {
  id: number;
  name: string;
  mode: GoalMode;
  period_type: GoalPeriodType;
  target_points: number;
  reward_text: string | null;
  /** Date only, `YYYY-MM-DD`. */
  starts_on: string;
  ends_on: string | null;
  is_active: boolean;
  /**
   * 2026-11-11: the team is the whole family; members who join later are added automatically
   * (`target_override: null`).
   */
  everyone: boolean;
  /** 2026-11-11: points in any category count; `scopes` is then `[]`. */
  all_categories: boolean;
  /** Empty when `all_categories`. */
  scopes: GoalScope[];
  members: GoalPlanMember[];
  current_period: GoalProgress | null;
}

export interface GoalHistoryEntry extends GoalProgress {
  /**
   * Competition: everyone tied at rank 1 with more than 0 points (empty when nobody scored);
   * cooperation: everyone when reached, else [].
   */
  winner_member_ids: number[];
}

export interface PageMeta {
  current_page: number;
  last_page: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface CreateGoalBody {
  name: string;
  mode: GoalMode;
  period_type: GoalPeriodType;
  target_points: number;
  reward_text?: string;
  starts_on: string;
  ends_on?: string;
  /** 2026-11-11: any category counts; `category_ids` must then be absent or empty. */
  all_categories?: boolean;
  /** ≥ 1 unless `all_categories` is true. */
  category_ids?: number[];
  /**
   * 2026-11-11: whole family (default `true` when `members` is absent). With `true`, `members`
   * only carries `target_override`s; with `false`, `members` (≥ 1) is the team.
   */
  everyone?: boolean;
  members?: { member_id: number; target_override?: number }[];
}

/** `PATCH /goals/{plan}`: all optional; `reward_text: null` clears the reward. */
export type UpdateGoalBody = Omit<Partial<CreateGoalBody>, 'reward_text'> & {
  reward_text?: string | null;
  is_active?: boolean;
};

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

export type LeaderboardPeriod = 'today' | 'week' | 'month' | 'all';

export interface LeaderboardEntry {
  member_id: number;
  nickname: string;
  avatar: string | null;
  points: number;
  rank: number;
}

export interface Leaderboard {
  period: LeaderboardPeriod;
  starts_at: string | null;
  ends_at: string | null;
  team_total: number;
  entries: LeaderboardEntry[];
}

// ---------------------------------------------------------------------------
// Billing and notifications (B8)
// ---------------------------------------------------------------------------

export type SubscriptionStatus = 'active' | 'grace' | 'expired' | 'none' | (string & {});
/** `paddle`: bought on the website (Paddle web checkout, B10). */
export type SubscriptionStore = 'app_store' | 'play_store' | 'stripe' | 'paddle' | (string & {});

/** One billing period of a tier in `GET /pricing` (public; the website's price list). */
export interface PricingPlan {
  id: string;
  price: string;
  per_month?: string | null;
  saving_percent?: number | null;
  trial_days?: number | null;
  highlighted?: boolean;
}

/** One tier of `GET /pricing` (B12: `tiers[]` in rank order). */
export interface PricingTier {
  id: FamilyTier;
  /** That tier's `limits.max_members`. */
  members: number;
  highlighted?: boolean;
  /** False when web checkout isn't configured for the tier. */
  available?: boolean;
  /**
   * Minimum age of the family owner for this tier (18 for `classroom`, null otherwise).
   * Optional until every backend serves it.
   */
  min_owner_age?: number | null;
  plans: PricingPlan[];
}

/** `GET /pricing` (public). Older backends answer `plans[]` without `tiers`. */
export interface Pricing {
  currency: string;
  tiers?: PricingTier[];
}

/** `GET /family/subscription` (admin). The tier comes only from RevenueCat webhooks. */
export interface Subscription {
  tier: FamilyTier;
  status: SubscriptionStatus;
  store: SubscriptionStore | null;
  product_id: string | null;
  expires_at: string | null;
  will_renew: boolean;
  /** Passed to `Purchases.logIn()` (RevenueCat app user id, `family-{id}`). */
  revenuecat_app_user_id: string;
  /**
   * RevenueCat entitlement behind `tier` (B12: `family` | `big_clan` | `classroom`), or null.
   * Optional until every backend serves it.
   */
  entitlement?: string | null;
}

/**
 * `POST /family/subscription/manage-link` (admin, B10): the Paddle customer portal for `paddle`
 * plans, the store's subscription page for store plans.
 */
export interface ManageLink {
  url: string;
}

/**
 * `GET /family/web-checkout/availability?storefront=USA&tier=big_clan` (admin, B10; `tier` B12,
 * default `family`). `url` is set only when
 * `link_allowed`; the app shows no web prices or links otherwise.
 */
export interface WebCheckoutAvailability {
  link_allowed: boolean;
  url: string | null;
}

/** `POST /family/referral-code` body (admin, B10): letters/digits/dash, ≤ 20, any case. */
export interface ReferralCodeBody {
  code: string;
}

/** `POST /family/referral-code` → the attribution now stored for the family. */
export interface ReferralCodeResult {
  code: string;
  source: 'code' | 'link' | 'offer_code' | 'web_checkout' | (string & {});
}

export type NotificationType =
  | 'goal_reached'
  | 'period_closed'
  | 'family_activity'
  | 'daily_reminder'
  | 'family_chat'
  /** Admins only (2026-10-24): a member reported a chat message. Default on. */
  | 'family_chat_report';

/** `GET /me/notification-preferences`. Times are `HH:MM` in the family timezone. */
export interface NotificationPreferences {
  /** Keys newer than the backend may be missing (the app then shows the default). */
  types: Partial<Record<NotificationType, boolean>>;
  quiet_from: string | null;
  quiet_to: string | null;
  reminder_time: string | null;
}

/** `PATCH /me/notification-preferences`: same shape, all optional. */
export interface UpdateNotificationPreferencesBody {
  types?: Partial<Record<NotificationType, boolean>>;
  quiet_from?: string | null;
  quiet_to?: string | null;
  reminder_time?: string | null;
}

/** `PUT /me/push-token`. */
export interface PushTokenBody {
  token: string;
  platform: string;
}

// ---------------------------------------------------------------------------
// Worlds and unlocks (contract 2026-10-23, phase 2)
// ---------------------------------------------------------------------------

/** Points / streak unlocks carry the server's threshold and the member's current value. */
export interface WorldProgressUnlock {
  type: 'points' | 'streak';
  required: number;
  progress: number;
}

/**
 * How a world unlocks: `free` (always), `points` (lifetime points ≥ required), `streak`
 * (longest streak days ≥ required), `family_plan` (any paid plan: `family`, `big_clan` or
 * `classroom`, B12). Thresholds are server data.
 */
export type WorldUnlock = { type: 'free' } | WorldProgressUnlock | { type: 'family_plan' };

export type WorldUnlockType = WorldUnlock['type'];

/**
 * One entry of `GET /me/worlds` / `GET /family/members/{member}/worlds` (display order). `key`
 * stays a plain string: the server may know worlds this app version doesn't (skipped).
 */
export interface WorldCatalogEntry {
  key: string;
  unlock: WorldUnlock;
  unlocked: boolean;
}

// ---------------------------------------------------------------------------
// Family chat (contract 2026-10-23)
// ---------------------------------------------------------------------------

/**
 * One family chat message. `body` is plain UTF-8 text (any emoji) and `null` when `deleted`
 * ("Message deleted"). It must only ever be rendered as plain text (`<Text>`): never as HTML or
 * Markdown, never in a WebView, never with link detection. `member_id` is `null` for an author
 * who left the family ("Former member").
 */
export interface ChatMessage {
  id: number;
  member_id: number | null;
  nickname: string | null;
  avatar: string | null;
  body: string | null;
  deleted: boolean;
  client_id: string | null;
  created_at: string;
  /**
   * `true` when a member reported this message (2026-10-24). Only admins ever see `true`; other
   * members always get `false`. Optional until every backend serves it (absent = not reported).
   */
  reported?: boolean;
  /**
   * `true` when the profanity filter masked words in `body` with `★` (B12 step 2). The app
   * tells the author "Some words were hidden". Optional until served (absent = false).
   */
  filtered?: boolean;
  /**
   * Reactions (2026-11-11): fixed order, only keys with a count above 0; `[]` for deleted
   * messages. Unknown keys must be skipped.
   */
  reactions: ChatReaction[];
}

/** The fixed reaction set (2026-11-11), in display order. */
export type ChatReactionKey = 'heart' | 'thumbs_up' | 'laugh' | 'wow' | 'party' | 'star';

export interface ChatReaction {
  /** Typed loosely: the server may add keys later; the app skips unknown ones. */
  key: string;
  count: number;
  /** The viewer's own reaction. */
  mine: boolean;
  /** In reaction order; members who left the family are not listed. */
  member_ids: number[];
}

/** `PUT /family/chat/messages/{id}/reaction` → `{ data: ChatMessage }`. */
export interface SetChatReactionBody {
  key: ChatReactionKey;
}

/** One row of `GET /family/chat/reactions?since=<cursor>` (oldest change first, ≤ 200 rows). */
export interface ChatReactionChange {
  message_id: number;
  reactions: ChatReaction[];
}

export interface ChatReactionChangesPage {
  data: ChatReactionChange[];
  meta: { cursor: string };
}

export interface ChatMessagesMeta {
  has_more: boolean;
  retention_days: number;
  last_read_id: number | null;
  unread: number;
}

/**
 * `GET /family/chat/messages?before=&after=&limit=` (limit ≤ 100): newest first for `before` /
 * no cursor, oldest first for `after` (polling).
 */
export interface ChatMessagesPage {
  data: ChatMessage[];
  meta: ChatMessagesMeta;
}

/**
 * `POST /family/chat/messages` → 201 (200 when this `client_id` was already stored: re-sends
 * never duplicate). `body`: 1–1000 characters after trimming.
 */
export interface SendChatMessageBody {
  body: string;
  client_id: string;
}

/** `POST /family/chat/read` (only moves forward) → 204. */
export interface ChatReadBody {
  last_read_id: number;
}

/** `GET /family/chat/unread`. */
export interface ChatUnread {
  unread: number;
}

// --- Support messages (contract 2026-11-08) ---

/** What a support message is about (`content`: a question or answer looks wrong). */
export type SupportTopic = 'account' | 'billing' | 'bug' | 'content' | 'privacy' | 'idea' | 'other';

/** `open` = received, not answered yet · `answered` = staff replied by email · `closed`. */
export type SupportStatus = 'open' | 'answered' | 'closed';

export interface SupportMessage {
  id: number;
  topic: SupportTopic;
  message: string;
  /** Typed loosely: an unknown future status shows as "Received". */
  status: SupportStatus | (string & {});
  created_at: string;
  answered_at: string | null;
}

/**
 * `POST /support/messages` (family admins; others 403 `forbidden`) → 201 `{ data }`, or 200 with
 * the stored message when this `client_id` was already sent. `message`: 10–5000 code points
 * after trimming; `app_version` ≤ 20; `device` ≤ 80 (model + OS only). 429 `rate_limited`
 * (5/hour, 20/day).
 */
export interface SendSupportMessageBody {
  topic: SupportTopic;
  message: string;
  client_id: string;
  app_version: string;
  platform: Platform;
  device?: string;
}

// ---------------------------------------------------------------------------
// Classroom tools (B12 step 3)
// ---------------------------------------------------------------------------

/** `POST /family/classroom/consent` (admin, classroom) → `{ data: Family }`; stale version → 422. */
export interface ClassroomConsentBody {
  version: string;
}

/** One student of `POST /family/classroom/roster`; `birth_year` overrides the class year. */
export interface RosterStudentInput {
  nickname: string;
  birth_year?: number;
}

/** `POST /family/classroom/roster` (admin): 1–35 students → 201 `{ data: Member[] }`. */
export interface RosterBody {
  /** The year most of the class was born. */
  birth_year: number;
  students: RosterStudentInput[];
}

/** `POST /family/classroom/sign-in-codes` (admin); no `member_ids` = every non-admin member. */
export interface ClassroomCodesBody {
  member_ids?: number[];
}

/** One printed code card. The code is secret: never put it in a URL or a log. */
export interface ClassroomCodeCard {
  member_id: number;
  nickname: string;
  avatar: string | null;
  code: string;
  expires_at: string;
}

export type ClassroomSummaryPeriod = 'season' | 'all';

/** One row of `GET /family/classroom/summary`. */
export interface ClassroomSummaryRow {
  member_id: number;
  nickname: string;
  role: MemberRole;
  points: number;
  games: number;
  /** `null` when the member has not answered anything yet. */
  accuracy_percent: number | null;
  current_streak: number;
  longest_streak: number;
  last_played_at: string | null;
}

/** `GET /family/classroom/summary?period=season|all` (admin). */
export interface ClassroomSummary {
  generated_at: string;
  season_started_at: string | null;
  rows: ClassroomSummaryRow[];
}

/** What `POST /family/classroom/new-year` clears; at least one must be true. */
export interface NewYearClear {
  students: boolean;
  points: boolean;
  chat: boolean;
  goals: boolean;
}

/** `POST /family/classroom/new-year` (admin) → `{ data: Family }`. */
export interface NewYearBody {
  /** Must equal the class (family) name, ignoring case and surrounding spaces. */
  confirm_name: string;
  clear: NewYearClear;
}

// ---------------------------------------------------------------------------
// Shared devices and profile PINs (contract 2026-12-12)
// ---------------------------------------------------------------------------

/** A family's shared device ("Family device" / "Class device"). */
export interface SharedDevice {
  id: number;
  name: string;
  platform: Platform | (string & {});
  created_at: string;
  created_by_member_id: number;
  last_switch_at: string | null;
  /** The member signed in on it right now, `null` while the picker shows. */
  current_member_id: number | null;
}

/** How a picker profile is entered: no PIN, its PIN, or it needs a PIN first. */
export type ProfileLock = 'open' | 'pin' | 'setup';

/** Ways to set up a `setup` profile. */
export type ProfileSetupWith = 'sign_in' | 'sign_in_code' | 'admin_pin';

/** One tile of the "Who's playing?" picker (`GET /shared-device`). */
export interface PickerProfile {
  member_id: number;
  nickname: string;
  avatar: string | null;
  role: MemberRole;
  age_band: AgeBand;
  is_child: boolean;
  /** The member's unlocked world, else their default (tints the tile). */
  theme: ThemeKey | (string & {});
  lock: ProfileLock;
  /** Only for `setup`: `["sign_in"]` (adult) or `["sign_in_code", "admin_pin"]` (Classroom student). */
  setup_with: ProfileSetupWith[];
  /** A family-plan child or teen whose PIN an admin set: a parent's PIN also unlocks it. */
  admin_pin_unlocks: boolean;
  locked_until: string | null;
}

/** `GET /shared-device` (device key). */
export interface SharedDevicePicker {
  shared_device: SharedDevice;
  family: { id: number; name: string; tier: FamilyTier };
  auto_lock_minutes: number;
  profiles: PickerProfile[];
}

/** `POST /shared-device/switch`. */
export interface SwitchProfileBody {
  member_id: number;
  pin?: string;
  /** With `admin_pin_unlocks`: the adult admin whose PIN is typed in `pin`. */
  unlock_member_id?: number;
}

/** `POST /shared-device/setup-pin`: a Classroom student's first PIN with a teacher's PIN. */
export interface SetupPinBody {
  member_id: number;
  unlock_member_id: number;
  unlock_pin: string;
  pin: string;
  pin_confirmation: string;
}

/** `PUT /me/pin`. `current_pin` only when a PIN exists and the token isn't fresh. */
export interface UpdateMyPinBody {
  pin: string;
  pin_confirmation: string;
  current_pin?: string;
}

/** `PUT /family/members/{member}/pin` (admin, family-plan child or teen). */
export interface SetMemberPinBody {
  pin: string;
  pin_confirmation: string;
}

/** `POST /family/shared-devices` (adult admin). */
export interface CreateSharedDeviceBody {
  name: string;
  current_pin: string;
}

/** `POST /family/shared-devices` → 201. The key is shown once. */
export interface CreatedSharedDevice {
  shared_device: SharedDevice;
  device_key: string;
}

/** `PATCH /family/shared-devices/{id}`. */
export interface RenameSharedDeviceBody {
  name: string;
}

// ---------------------------------------------------------------------------
// Family round ("Pass the tablet", contract 2026-12-13)
// ---------------------------------------------------------------------------

export type RoundStatus = 'active' | 'completed' | 'abandoned';

/** Whose turn it is (`null` unless the round is `active`). `turn` is 1-based. */
export interface RoundTurn {
  member_id: number;
  round_item_id: number;
  turn: number;
  /** Players × `turns_per_player`. */
  of: number;
}

/** One player of a round, in turn order. `points` = points earned in this round. */
export interface RoundPlayer {
  member_id: number;
  nickname: string;
  avatar: string | null;
  /** The player's unlocked world, else their default (each turn shows in it). */
  theme: ThemeKey | (string & {});
  answered: number;
  correct: number;
  points: number;
}

export interface Round {
  id: number;
  status: RoundStatus;
  turns_per_player: number;
  /** `null` = Mix. */
  category_id: number | null;
  started_by_member_id: number;
  current_turn: RoundTurn | null;
  players: RoundPlayer[];
  started_at: string;
  completed_at: string | null;
}

/** A round item (answers stripped, like a session item). `is_correct` once answered. */
export interface RoundItem<TPayload = unknown> {
  id: number;
  turn: number;
  member_id: number;
  category_id: number;
  type: string;
  points: number;
  payload: TPayload;
  answered: boolean;
  is_correct: boolean | null;
}

export interface RoundPayload {
  round: Round;
  items: RoundItem[];
}

/** `POST /family-rounds` player: `pin` only for a player who needs one. */
export interface RoundPlayerInput {
  member_id: number;
  pin?: string;
}

/** `POST /family-rounds`. `category_id` null or absent = Mix. */
export interface StartRoundBody {
  players: RoundPlayerInput[];
  turns_per_player?: number;
  category_id?: number | null;
}

/** `POST /family-rounds/{round}/answers`. */
export interface RoundAnswerBody {
  round_item_id: number;
  response: unknown;
  time_ms: number;
}

/** `POST /family-rounds/{round}/answers` → the verdict and the updated round. */
export interface RoundAnswerResult {
  is_correct: boolean;
  correct_response: unknown;
  explanation: string | null;
  points_awarded: number;
  round: Round;
}

// ---------------------------------------------------------------------------
// Lessons ("Watch & Learn", contract 2026-12-22)
// ---------------------------------------------------------------------------

/** Lesson category icon keys; unknown keys get a generic icon. */
export type LessonIcon =
  'heart' | 'paw' | 'flask' | 'rocket' | 'shield' | 'coins' | 'gear' | 'leaf' | 'globe' | 'book';

export interface LessonCategory {
  id: number;
  slug: string;
  name: string;
  icon: LessonIcon | (string & {}) | null;
  sort: number;
  /** Lessons the member can see, locked ones included. */
  lesson_count: number;
  /** Of those, completed at least once. */
  completed_count: number;
  /** The tier's `lessons.max_categories` is reached: every lesson in it is locked. */
  is_locked: boolean;
}

/** Lesson list item. */
export interface Lesson {
  id: number;
  slug: string;
  category_id: number;
  title: string;
  summary: string | null;
  duration_seconds: number;
  /** Absolute CDN URL, or `null` when the lesson has no picture at all. */
  thumbnail_url: string | null;
  question_count: number;
  is_locked: boolean;
  completed: boolean;
  /** Most correct answers in one completed run; `null` before the first completion. */
  best_score: number | null;
}

export type SceneMotion = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'still';

export interface LessonScene {
  position: number;
  image_url: string | null;
  image_alt: string | null;
  caption: string;
  /** `null`: no narration yet (the caption shows for `duration_ms`). */
  audio_url: string | null;
  duration_ms: number;
  motion: SceneMotion;
}

/** `GET /lessons/{lesson}` (`scenes` only for an unlocked lesson). */
export interface LessonDetail {
  lesson: Lesson;
  scenes: LessonScene[];
}

/** A lesson's questions as a play session (`POST /lessons/{lesson}/start`). */
export interface LessonSession extends Omit<PlaySession, 'blunder_cap'> {
  /** `null` for lesson sessions (no blunder cap). */
  blunder_cap: number | null;
  mode?: SessionMode;
  lesson_id?: number | null;
  /** A later run of a completed lesson: no points. */
  practice?: boolean;
}

export interface LessonSessionPayload {
  session: LessonSession;
  items: SessionItem[];
}

/** `POST /play/sessions/{session}/answers` for a lesson session. */
export interface LessonAnswerResult extends Omit<AnswerResult, 'session'> {
  session: LessonSession;
}

/** `GET /family/members/{member}/lessons` entry. */
export interface MemberLessonEntry {
  lesson: Lesson;
  completed_at: string;
  best_score: number;
  question_count: number;
}
