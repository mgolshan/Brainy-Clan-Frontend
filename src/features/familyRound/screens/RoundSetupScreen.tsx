import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import type { Category, MePayload, Member, PickerProfile } from '@/api/types';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { useMe } from '@/features/auth/hooks';
import { useFamily } from '@/features/family/hooks';
import { useStartRound } from '@/features/familyRound/api';
import { PlayerWorld } from '@/features/familyRound/components/RoundChrome';
import {
  activeMembers,
  canStart,
  maxPlayers,
  memberWorld,
  nextPinStep,
  pinNeed,
  roundNoun,
  startPlayers,
  togglePlayer,
  turnOptions,
  type PinNeed,
  type RoundPreset,
  type Starter,
} from '@/features/familyRound/model';
import { HelpLink } from '@/features/help/HelpLink';
import { useCategories } from '@/features/play/api';
import { PinPad, useShortWindow } from '@/features/sharedDevice/components/PinPad';
import { ProfileTile } from '@/features/sharedDevice/components/ProfileTile';
import { isWrongPin, usePinLock, wrongPinMessage } from '@/features/sharedDevice/pinLock';
import { errorMessage } from '@/lib/errorMessage';
import {
  Avatar,
  Button,
  Card,
  ErrorState,
  Loading,
  PressableScale,
  Screen,
  SectionHeader,
  Text,
  gridColumns,
  useTheme,
} from '@/ui';
import { classCopy } from '@/lib/classroomCopy';

/** Where the setup is: picking, or a step for one player before the round can start. */
export type SetupStep =
  | { kind: 'pick' }
  /** `error`: the server's answer for this player's last PIN; `asked`: the server asked for one. */
  | { kind: 'pin'; memberId: number; error?: unknown; asked?: boolean }
  | { kind: 'setup'; memberId: number }
  | { kind: 'noContent'; memberId: number };

/** A family member as a "Who's playing?" tile (their world, a lock badge when a PIN is asked). */
function asProfile(member: Member, need: PinNeed, nickname: string): PickerProfile {
  return {
    member_id: member.id,
    nickname,
    avatar: member.avatar,
    role: member.role,
    age_band: member.age_band,
    is_child: member.is_child,
    theme: memberWorld(member),
    // A player without a PIN yet also shows the lock: "Start" then explains what to do.
    lock: need === 'pin' || need === 'setup' ? 'pin' : 'open',
    setup_with: [],
    admin_pin_unlocks: false,
    locked_until: member.pin?.locked_until ?? null,
  };
}

/** A big selectable pill (44 pt and up), for turns and topics. */
function OptionPill({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <PressableScale
      onPress={onPress}
      haptic
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, checked: selected }}
      style={[
        styles.pill,
        {
          minHeight: Math.max(44, theme.touchTarget),
          minWidth: 56,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.surface === 'outlined' ? theme.radius.md : theme.radius.pill,
          backgroundColor: selected ? c.primary : c.surface,
          borderColor: selected
            ? c.primary
            : theme.surface === 'outlined'
              ? c.borderStrong
              : c.border,
          borderWidth: Math.max(1, theme.borderWidth),
        },
      ]}>
      <Text variant="label" weight="bold" color={selected ? c.onPrimary : c.text}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Avatar + title (+ text) over a step for one player. */
function StepHeader({ member, title, body }: { member: Member; title: string; body?: string }) {
  const theme = useTheme();
  const short = useShortWindow();
  return (
    <View style={[styles.stepHeader, { gap: theme.spacing.xs }]}>
      <Avatar avatar={member.avatar} size={short ? 56 : 80} ring />
      <Text
        variant={short ? 'heading' : 'title'}
        align="center"
        accessibilityRole="header"
        accessibilityLiveRegion="polite">
        {title}
      </Text>
      {body ? (
        <Text tone="muted" align="center">
          {body}
        </Text>
      ) : null}
    </View>
  );
}

/** "Sam, type your PIN": the player types their own PIN (kept on the device until the start). */
function PinStepView({
  member,
  error,
  asked,
  busy,
  onSubmit,
  onRemove,
  onBack,
}: {
  member: Member;
  error: unknown;
  asked: boolean;
  busy: boolean;
  onSubmit: (pin: string) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const short = useShortWindow();
  const [value, setValue] = useState('');
  const [shake] = useState(() => (isWrongPin(error) ? 1 : 0));
  const lock = usePinLock(error, member.pin?.locked_until);
  const name = member.nickname;

  const message = lock.locked
    ? `${t('pin.lockedTitle')} ${lock.countdown}`
    : isWrongPin(error)
      ? wrongPinMessage(t, error)
      : error
        ? errorMessage(error, t)
        : asked
          ? t('round.pin.needed', { name })
          : null;

  return (
    <PlayerWorld theme={memberWorld(member)}>
      <Screen back onBack={onBack} width="reading" compact={short}>
        <StepHeader
          member={member}
          title={t('round.pin.title', { name })}
          body={short ? undefined : t('round.pin.body', { name })}
        />
        <Card padding={short ? 'md' : 'lg'} style={{ gap: theme.spacing.xs }}>
          <PinPad
            value={value}
            onChange={setValue}
            onSubmit={onSubmit}
            disabled={busy || lock.locked}
            message={message}
            messageTone={lock.locked ? 'warning' : error ? 'danger' : 'muted'}
            shakeKey={shake}
            label={t('round.pin.title', { name })}
            testID="round-pin-pad"
          />
        </Card>
        <Button
          title={t('round.pin.remove', { name })}
          variant="ghost"
          icon="person-remove-outline"
          onPress={onRemove}
          disabled={busy}
        />
      </Screen>
    </PlayerWorld>
  );
}

/** A player who can't join as things are (no PIN yet, no questions): remove them or go back. */
function ProblemView({
  member,
  title,
  body,
  onRemove,
  onBack,
}: {
  member: Member;
  title: string;
  body: string;
  onRemove: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <PlayerWorld theme={memberWorld(member)}>
      <Screen back onBack={onBack} width="reading" contentStyle={styles.centerFill}>
        <StepHeader member={member} title={title} body={body} />
        <View style={{ gap: theme.spacing.sm }}>
          <Button
            title={t('round.pin.remove', { name: member.nickname })}
            icon="person-remove-outline"
            onPress={onRemove}
          />
          <Button title={t('round.pin.back')} variant="outline" onPress={onBack} />
        </View>
      </Screen>
    </PlayerWorld>
  );
}

function PlayerGrid({
  members,
  order,
  needs,
  meId,
  onToggle,
}: {
  members: Member[];
  order: number[];
  needs: Record<number, PinNeed>;
  meId: number | undefined;
  onToggle: (id: number) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [width, onLayout] = useMeasuredWidth();
  const gap = theme.spacing.sm;
  const columns = gridColumns(width, 100, gap, 5);
  const tileWidth = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  return (
    <View onLayout={onLayout} style={[styles.grid, { gap }]}>
      {tileWidth > 0
        ? members.map((m) => {
            const index = order.indexOf(m.id);
            const name = m.id === meId ? t('family.you', { name: m.nickname }) : m.nickname;
            return (
              <ProfileTile
                key={m.id}
                profile={asProfile(m, needs[m.id] ?? 'none', name)}
                width={tileWidth}
                order={index >= 0 ? index + 1 : null}
                accessibilityLabel={
                  index >= 0
                    ? t('round.setup.a11yRemove', { name, order: index + 1 })
                    : t('round.setup.a11yAdd', { name })
                }
                onPress={() => onToggle(m.id)}
              />
            );
          })
        : null}
    </View>
  );
}

export interface SetupPreview {
  me: MePayload;
  members: Member[];
  categories: Category[];
  order?: number[];
  step?: SetupStep;
}

/**
 * Family round setup: pick the players in turn order (2 to `policy.family_round.max_players`,
 * the signed-in member preselected), questions per player (3 or 5) and a topic (Mix or a
 * top-level category). "Start the round" then asks each player who needs one for their own PIN
 * ("Sam, type your PIN", in Sam's world), and handles the server's answer about a player
 * (`member_id`): wrong or locked PIN, no PIN yet, no questions — each with "Play without Sam".
 * With a "Play again" preset it goes straight to the PINs (or the start).
 */
export function RoundSetupScreen({
  preset,
  autoStart = false,
  preview,
}: {
  preset?: RoundPreset | null;
  autoStart?: boolean;
  /** Dev preview (`/dev/round`): fixed data and step instead of the server's. */
  preview?: SetupPreview;
}) {
  const { t } = useTranslation();
  const copyTier = useMe().data?.family?.tier;
  const theme = useTheme();
  const meQuery = useMe();
  const familyQuery = useFamily();
  const categoriesQuery = useCategories();
  const start = useStartRound();

  const me = preview?.me ?? meQuery.data;
  const policy = me?.policy;
  const meId = me?.member?.id;
  const max = maxPlayers(policy);
  const turnChoices = turnOptions(policy);
  const noun = roundNoun(me?.family?.tier);

  const members = useMemo(() => {
    const list = activeMembers(preview?.members ?? familyQuery.data?.members);
    // Me first, the others in family order.
    return [...list.filter((m) => m.id === meId), ...list.filter((m) => m.id !== meId)];
  }, [preview?.members, familyQuery.data?.members, meId]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const categories = useMemo(
    () => (preview?.categories ?? categoriesQuery.data ?? []).filter((c) => !c.is_locked),
    [preview?.categories, categoriesQuery.data],
  );

  const [order, setOrder] = useState<number[] | null>(preview?.order ?? null);
  const [turns, setTurns] = useState<number>(preset?.turns ?? turnChoices[0]);
  const [categoryId, setCategoryId] = useState<number | null>(preset?.categoryId ?? null);
  const [step, setStep] = useState<SetupStep>(preview?.step ?? { kind: 'pick' });
  const [notice, setNotice] = useState<string | null>(null);
  /** What the server told us a player needs (beats the client's guess). */
  const [overrides, setOverrides] = useState<Record<number, PinNeed>>({});
  /** Typed PINs: only on this device, only until the round starts. */
  const pins = useRef<Record<number, string>>({});
  const autoStarted = useRef(false);

  // Default selection once the members are known: the preset's players, else me.
  const selected = useMemo(() => {
    if (order) return order.filter((id) => byId.has(id)).slice(0, max);
    if (preset) return preset.players.filter((id) => byId.has(id)).slice(0, max);
    return meId !== undefined && byId.has(meId) ? [meId] : [];
  }, [order, preset, byId, meId, max]);

  const starter: Starter | null =
    me?.member && policy ? { member: me.member, policy, tier: me.family?.tier } : null;
  const needs = useMemo(() => {
    const out: Record<number, PinNeed> = {};
    for (const m of members) out[m.id] = starter ? pinNeed(starter, m) : 'try';
    return { ...out, ...overrides };
    // `starter` is rebuilt each render from `me`; its inputs are listed instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, overrides, me?.member, policy, me?.family?.tier]);

  const send = (players: number[]) => {
    setNotice(null);
    start.mutate(
      {
        players: startPlayers(players, pins.current),
        turns_per_player: turns,
        category_id: categoryId,
      },
      {
        onSuccess: (payload) => {
          pins.current = {};
          router.replace({
            pathname: '/family-round/[round]',
            params: { round: String(payload.round.id) },
          });
        },
        onError: (error) => {
          const id = error instanceof ApiError ? error.memberId : null;
          if (!(error instanceof ApiError) || id === null || !players.includes(id)) {
            setStep({ kind: 'pick' });
            return;
          }
          const hadPin = !!pins.current[id];
          switch (error.code) {
            case 'pin_incorrect':
              delete pins.current[id];
              setOverrides((o) => ({ ...o, [id]: 'pin' }));
              setStep({ kind: 'pin', memberId: id, error: hadPin ? error : null, asked: !hadPin });
              return;
            case 'pin_locked':
              delete pins.current[id];
              setOverrides((o) => ({ ...o, [id]: 'pin' }));
              setStep({ kind: 'pin', memberId: id, error });
              return;
            case 'pin_setup_required':
              delete pins.current[id];
              setOverrides((o) => ({ ...o, [id]: 'setup' }));
              setStep({ kind: 'setup', memberId: id });
              return;
            case 'round_content_unavailable':
              setStep({ kind: 'noContent', memberId: id });
              return;
            default:
              setStep({ kind: 'pick' });
          }
        },
      },
    );
  };

  /** The next player step, or the start itself once nobody needs anything. */
  const proceed = (players: number[], needsNow: Record<number, PinNeed> = needs) => {
    const next = nextPinStep(players, needsNow, pins.current);
    if (next) {
      start.reset();
      setStep(
        next.kind === 'setup'
          ? { kind: 'setup', memberId: next.memberId }
          : { kind: 'pin', memberId: next.memberId },
      );
      return;
    }
    send(players);
  };

  const removePlayer = (id: number) => {
    const rest = selected.filter((p) => p !== id);
    delete pins.current[id];
    setOrder(rest);
    start.reset();
    if (!canStart(rest, max)) {
      setStep({ kind: 'pick' });
      setNotice(t('round.setup.tooFew'));
      return;
    }
    proceed(rest);
  };

  const toPick = () => {
    start.reset();
    setStep({ kind: 'pick' });
  };

  // "Play again": straight to the PINs (or the start) once the family is known.
  const ready = members.length > 0 && !!starter;
  useEffect(() => {
    if (!autoStart || !ready || autoStarted.current || preview) return;
    autoStarted.current = true;
    if (canStart(selected, max)) proceed(selected);
    // Once, when the data first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, ready]);

  const title = noun === 'class' ? t('round.classTitle') : t('round.familyTitle');

  if (!preview && (meQuery.isPending || familyQuery.isPending)) {
    return <Loading label={t('common.loading')} />;
  }
  if (!preview && familyQuery.isError && !familyQuery.data) {
    return (
      <Screen back title={title}>
        <ErrorState error={familyQuery.error} onRetry={() => void familyQuery.refetch()} />
      </Screen>
    );
  }

  const stepMember = step.kind === 'pick' ? undefined : byId.get(step.memberId);
  if (step.kind === 'pin' && stepMember) {
    return (
      <PinStepView
        key={`${stepMember.id}-${String((step.error as ApiError | undefined)?.receivedAt ?? '')}`}
        member={stepMember}
        error={step.error ?? null}
        asked={!!step.asked}
        busy={start.isPending}
        onBack={toPick}
        onRemove={() => removePlayer(stepMember.id)}
        onSubmit={(pin) => {
          pins.current[stepMember.id] = pin;
          proceed(selected);
        }}
      />
    );
  }
  if (step.kind === 'setup' && stepMember) {
    return (
      <ProblemView
        member={stepMember}
        title={t('round.setupNeeded.title', { name: stepMember.nickname })}
        body={t('round.setupNeeded.body', { name: stepMember.nickname })}
        onBack={toPick}
        onRemove={() => removePlayer(stepMember.id)}
      />
    );
  }
  if (step.kind === 'noContent' && stepMember) {
    return (
      <ProblemView
        member={stepMember}
        title={t('round.noContent.title', { name: stepMember.nickname })}
        body={t('round.noContent.body', { name: stepMember.nickname })}
        onBack={toPick}
        onRemove={() => removePlayer(stepMember.id)}
      />
    );
  }

  const toggle = (id: number) => {
    const next = togglePlayer(selected, id, max);
    setOrder(next.order);
    setNotice(next.full ? t('round.setup.full', { max }) : null);
  };

  const startable = canStart(selected, max);
  const generalError =
    start.error && !(start.error instanceof ApiError && start.error.memberId !== null)
      ? start.error
      : null;

  return (
    <Screen
      back
      title={title}
      subtitle={noun === 'class' ? t('round.setup.classSubtitle') : t('round.setup.familySubtitle')}
      footer={
        <View style={{ gap: theme.spacing.xs }}>
          {generalError ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {errorMessage(generalError, t)}
            </Text>
          ) : null}
          <Button
            title={t('round.setup.start')}
            icon="play"
            size="lg"
            disabled={!startable}
            loading={start.isPending}
            accessibilityHint={startable ? undefined : t('round.setup.needMore')}
            onPress={() => proceed(selected)}
            testID="round-start"
          />
        </View>
      }>
      <SectionHeader
        title={t('round.setup.players')}
        action={
          <Text variant="caption" tone="muted" weight="bold">
            {t('round.setup.count', { count: selected.length, max })}
          </Text>
        }
      />
      <Text tone="muted">{t('round.setup.playersHint')}</Text>
      {members.length < 2 ? (
        <Card variant="tinted">
          <Text>{t(classCopy('round.setup.alone', copyTier))}</Text>
        </Card>
      ) : (
        <PlayerGrid
          members={members}
          order={selected}
          needs={needs}
          meId={meId}
          onToggle={toggle}
        />
      )}
      {notice || (!startable && members.length >= 2) ? (
        <Text
          variant="caption"
          weight="bold"
          tone={notice ? 'warning' : 'muted'}
          accessibilityLiveRegion="polite">
          {notice ?? t('round.setup.needMore')}
        </Text>
      ) : null}

      <SectionHeader title={t('round.setup.turns')} />
      <Options label={t('round.setup.turns')}>
        {turnChoices.map((n) => (
          <OptionPill
            key={n}
            label={String(n)}
            selected={turns === n}
            accessibilityLabel={t('round.setup.turnsA11y', { count: n })}
            onPress={() => setTurns(n)}
          />
        ))}
      </Options>

      <SectionHeader title={t('round.setup.topic')} />
      <Options label={t('round.setup.topic')}>
        <OptionPill
          label={t('round.setup.mix')}
          selected={categoryId === null}
          onPress={() => setCategoryId(null)}
        />
        {categories.map((c) => (
          <OptionPill
            key={c.id}
            label={c.name}
            selected={categoryId === c.id}
            onPress={() => setCategoryId(c.id)}
          />
        ))}
      </Options>
      {categoryId === null ? (
        <Text variant="caption" tone="muted">
          {t('round.setup.mixHint')}
        </Text>
      ) : null}

      <HelpLink
        anchor="family-round"
        title={noun === 'class' ? t('round.setup.classHelp') : t('round.setup.familyHelp')}
      />
    </Screen>
  );
}

function Options({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.options, { gap: theme.spacing.sm }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  options: { flexDirection: 'row', flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  stepHeader: { alignItems: 'center' },
  centerFill: { justifyContent: 'center' },
});
