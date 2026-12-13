import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/api/client';
import { lockoutCountdown } from '@/features/auth/lockout';
import { errorMessage } from '@/lib/errorMessage';
import { pinProblem, type PinProblem } from '@/features/sharedDevice/pin';

/**
 * When a PIN lock ends (ms), from a 429 `pin_locked` (`retry_after`, counted from when the answer
 * arrived) and/or the picker's `locked_until`; the later one wins. `null` when not locked.
 */
export function pinLockEndsAt(error: unknown, lockedUntil?: string | null): number | null {
  let end: number | null = null;
  if (error instanceof ApiError && error.code === 'pin_locked' && error.retryAfter) {
    end = error.receivedAt + error.retryAfter * 1000;
  }
  const until = lockedUntil ? Date.parse(lockedUntil) : NaN;
  if (Number.isFinite(until)) end = end === null ? until : Math.max(end, until);
  return end;
}

/** True for a wrong PIN (422 `pin_incorrect`), which shakes the pad. */
export function isWrongPin(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === 'pin_incorrect';
}

/** "Wrong PIN. 3 tries left." (or without a count when the server sent none). */
export function wrongPinMessage(t: TFunction, error: ApiError): string {
  return error.attemptsLeft !== null
    ? t('pin.wrong', { count: error.attemptsLeft })
    : t('pin.wrongNoCount');
}

/** Message for a PIN step: wrong PIN, a field message from a 422 (server rule), else generic. */
export function pinErrorMessage(t: TFunction, error: unknown, fields: string[] = ['pin']): string {
  if (isWrongPin(error)) return wrongPinMessage(t, error);
  if (error instanceof ApiError && error.code === 'validation_failed') {
    for (const field of fields) {
      const message = error.fieldError(field);
      if (message) return message;
    }
  }
  return errorMessage(error, t);
}

const PROBLEM_KEYS = {
  length: 'pin.problem.length',
  digits: 'pin.problem.digits',
  same: 'pin.problem.same',
  sequence: 'pin.problem.sequence',
} as const satisfies Record<PinProblem, string>;

/** Client-side rule message for a new PIN (instant feedback; the server checks it too). */
export function newPinProblemMessage(t: TFunction, pin: string): string | null {
  const problem = pinProblem(pin);
  return problem ? t(PROBLEM_KEYS[problem]) : null;
}

/** Live lock state for a PIN pad: ticks every second while locked and ends by itself. */
export function usePinLock(
  error: unknown,
  lockedUntil?: string | null,
): { locked: boolean; countdown: string | null } {
  const { t } = useTranslation();
  const end = pinLockEndsAt(error, lockedUntil);
  const [now, setNow] = useState(() => Date.now());
  const left = end === null ? 0 : Math.ceil((end - now) / 1000);
  const active = left > 0;

  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);

  return active
    ? { locked: true, countdown: lockoutCountdown(t, left) }
    : { locked: false, countdown: null };
}
