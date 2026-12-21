import type { Member } from '@/api/types';

/** A token from a real sign-in is "fresh" this long (server: 10 min; a little margin here). */
export const FRESH_TOKEN_MS = 9.5 * 60_000;

/** True when `PUT /me/pin` may skip the current PIN (fresh sign-in token). */
export function isFreshSignIn(signedInAt: number | null, now: number = Date.now()): boolean {
  return signedInAt !== null && now - signedInAt < FRESH_TOKEN_MS;
}

/** "Forgot PIN? → Sign in again": who asked, and when (before signing out). */
export interface PinResetRequest {
  memberId: number;
  requestedAt: number;
}

/**
 * Which PIN screen must show before the tabs, if any (pure, unit-tested):
 * - `create`: on a shared device, a member who needs a PIN (adult, Classroom member) and has none;
 * - `reset`: the member who tapped "Forgot PIN? → Sign in again" signed in again for real after
 *   that (fresh token), so they choose a new PIN without the old one, then go Home.
 */
export type PinGate = 'create' | 'reset' | null;

export function pinGate(input: {
  onSharedDevice: boolean;
  hasFamily: boolean;
  memberId: number | null | undefined;
  pin: Member['pin'] | null | undefined;
  resetRequest: PinResetRequest | null;
  /** `useSession.signedInAt`: set by a real sign-in only (not a switch). */
  signedInAt: number | null;
  now?: number;
}): PinGate {
  const { onSharedDevice, hasFamily, memberId, pin, resetRequest, signedInAt } = input;
  if (!hasFamily || !pin || !pin.can_change_own) return null;
  if (onSharedDevice && !pin.set) return 'create';
  if (
    pin.set &&
    resetRequest !== null &&
    memberId === resetRequest.memberId &&
    signedInAt !== null &&
    signedInAt >= resetRequest.requestedAt &&
    isFreshSignIn(signedInAt, input.now)
  ) {
    return 'reset';
  }
  return null;
}
