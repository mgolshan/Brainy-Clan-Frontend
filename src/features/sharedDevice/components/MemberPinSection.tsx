import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/api/client';
import type { FamilyTier, Member } from '@/api/types';
import { NewPinFlow } from '@/features/sharedDevice/components/NewPinFlow';
import { useClearMemberPin, useSetMemberPin } from '@/features/sharedDevice/hooks';
import { usePinLock } from '@/features/sharedDevice/pinLock';
import { errorMessage } from '@/lib/errorMessage';
import { Button, Card, SectionHeader, Text, useTheme } from '@/ui';

/**
 * Which PIN tools an admin gets for another member:
 * - `managed`: a family-plan child or teen (`can_change_own` false) — Set / Change / Remove.
 * - `student`: a Classroom student — Reset only (they choose a new one themselves).
 * - `adult`: anyone else who sets their own PIN — Clear only.
 */
export type MemberPinKind = 'managed' | 'student' | 'adult';

export function memberPinKind(member: Member, tier: FamilyTier | undefined): MemberPinKind {
  if (tier === 'classroom') return member.role === 'admin' ? 'adult' : 'student';
  return member.pin?.can_change_own === false ? 'managed' : 'adult';
}

/** "14:05" in the app language (the lock end from `locked_until`). */
function lockTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(iso),
    );
  } catch {
    return iso;
  }
}

/**
 * Member edit → "PIN" (admins, never for themselves). Shows whether a PIN is set and a running
 * lockout, and the actions the contract allows for this member (see `memberPinKind`).
 */
export function MemberPinSection({
  member,
  tier,
  isSelf,
}: {
  member: Member;
  tier: FamilyTier | undefined;
  isSelf: boolean;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const setPin = useSetMemberPin(member.id);
  const clearPin = useClearMemberPin(member.id);
  const [editing, setEditing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [done, setDone] = useState<'saved' | 'cleared' | null>(null);
  const lock = usePinLock(null, member.pin?.locked_until);

  const pin = member.pin;
  if (!pin || isSelf) return null;
  const kind = memberPinKind(member, tier);
  const name = member.nickname;
  const lockedUntil = lock.locked && pin.locked_until ? pin.locked_until : null;

  const status = !pin.set
    ? kind === 'managed'
      ? t('pin.memberOpen')
      : t('pin.memberNoPin', { name })
    : kind === 'managed' && pin.managed_by === 'admin'
      ? t('pin.memberSetByAdmin')
      : t('pin.memberSetBySelf', { name });

  const clearTitle =
    kind === 'managed' ? t('pin.remove') : kind === 'student' ? t('pin.reset') : t('pin.clear');
  const clearHint =
    kind === 'managed'
      ? t('pin.removeHint')
      : kind === 'student'
        ? t('pin.studentResetHint', { name })
        : t('pin.adultClearHint', { name });
  const clearError = clearPin.error ? errorMessage(clearPin.error, t) : null;
  const setError =
    setPin.error instanceof ApiError && setPin.error.code !== 'validation_failed'
      ? errorMessage(setPin.error, t)
      : null;

  return (
    <>
      <SectionHeader title={t('pin.memberTitle')} />
      <Card padding="lg" style={{ gap: theme.spacing.sm }}>
        <Text tone="muted" testID="member-pin-status">
          {status}
        </Text>
        {lockedUntil ? (
          <Text tone="warning" weight="bold">
            {t('pin.lockedUntil', { time: lockTime(lockedUntil, i18n.language) })}
          </Text>
        ) : null}
        {done ? (
          <Text tone="success" accessibilityLiveRegion="polite">
            {done === 'saved' ? t('pin.saved') : t('pin.cleared')}
          </Text>
        ) : null}

        {editing ? (
          <>
            <NewPinFlow
              busy={setPin.isPending}
              error={
                setPin.error instanceof ApiError && setPin.error.code === 'validation_failed'
                  ? setPin.error
                  : null
              }
              enterPrompt={t('pin.setFor', { name })}
              testID="member-new-pin"
              onComplete={(value) =>
                setPin.mutate(
                  { pin: value, pin_confirmation: value },
                  {
                    onSuccess: () => {
                      setEditing(false);
                      setDone('saved');
                    },
                  },
                )
              }
            />
            {setError ? <Text tone="danger">{setError}</Text> : null}
            <Button
              title={t('common.cancel')}
              variant="ghost"
              onPress={() => {
                setPin.reset();
                setEditing(false);
              }}
            />
          </>
        ) : (
          <>
            {kind === 'managed' ? (
              <Button
                title={pin.set ? t('pin.change') : t('pin.set')}
                variant="outline"
                icon="keypad-outline"
                onPress={() => {
                  setPin.reset();
                  setDone(null);
                  setConfirmClear(false);
                  setEditing(true);
                }}
              />
            ) : null}
            {pin.set || lockedUntil ? (
              <>
                <Text variant="caption" tone="muted">
                  {clearHint}
                </Text>
                <Button
                  title={confirmClear ? t('pin.confirmClear') : clearTitle}
                  variant={confirmClear ? 'danger' : 'outline'}
                  icon="close-circle-outline"
                  loading={clearPin.isPending}
                  testID="member-pin-clear"
                  onPress={() => {
                    if (!confirmClear) {
                      setDone(null);
                      setConfirmClear(true);
                      return;
                    }
                    clearPin.mutate(undefined, {
                      onSuccess: () => {
                        setConfirmClear(false);
                        setDone('cleared');
                      },
                    });
                  }}
                />
              </>
            ) : null}
            {clearError ? <Text tone="danger">{clearError}</Text> : null}
          </>
        )}
      </Card>
    </>
  );
}
