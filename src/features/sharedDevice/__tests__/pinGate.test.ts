import type { Member } from '@/api/types';
import { FRESH_TOKEN_MS, isFreshSignIn, pinGate } from '@/features/sharedDevice/pinGate';

const PIN_SET: Member['pin'] = {
  set: true,
  managed_by: 'self',
  locked_until: null,
  can_change_own: true,
};
const NO_PIN: Member['pin'] = { ...PIN_SET, set: false, managed_by: null };
const NOW = 1_000_000_000;

const base = {
  onSharedDevice: true,
  hasFamily: true,
  memberId: 2,
  pin: PIN_SET,
  resetRequest: null,
  signedInAt: null,
  now: NOW,
};

describe('pinGate', () => {
  it('asks an adult / Classroom member without a PIN to create one on a shared device only', () => {
    expect(pinGate({ ...base, pin: NO_PIN })).toBe('create');
    expect(pinGate({ ...base, pin: NO_PIN, onSharedDevice: false })).toBeNull();
    expect(pinGate({ ...base, pin: { ...NO_PIN, can_change_own: false } })).toBeNull();
    expect(pinGate({ ...base, pin: NO_PIN, hasFamily: false })).toBeNull();
    expect(pinGate(base)).toBeNull();
  });

  it('"Forgot PIN? → Sign in again": the new PIN screen once the same member signed in again', () => {
    const resetRequest = { memberId: 2, requestedAt: NOW - 60_000 };
    // Live check 2026-12-21: the sign-in landed on Home instead.
    expect(pinGate({ ...base, resetRequest, signedInAt: NOW - 30_000 })).toBe('reset');
    // Also on a personal device.
    expect(
      pinGate({ ...base, onSharedDevice: false, resetRequest, signedInAt: NOW - 30_000 }),
    ).toBe('reset');
  });

  it('not before the new sign-in, not for someone else, not with a stale token', () => {
    const resetRequest = { memberId: 2, requestedAt: NOW - 60_000 };
    // Still the old session (a switch token, or a sign-in from before the request).
    expect(pinGate({ ...base, resetRequest, signedInAt: null })).toBeNull();
    expect(pinGate({ ...base, resetRequest, signedInAt: NOW - 120_000 })).toBeNull();
    // Another member signed in.
    expect(pinGate({ ...base, resetRequest, memberId: 1, signedInAt: NOW - 30_000 })).toBeNull();
    // The fresh window is over (the server would want the current PIN again).
    const old = { memberId: 2, requestedAt: NOW - FRESH_TOKEN_MS - 120_000 };
    expect(
      pinGate({ ...base, resetRequest: old, signedInAt: NOW - FRESH_TOKEN_MS - 60_000 }),
    ).toBeNull();
  });
});

describe('isFreshSignIn', () => {
  it('is true only within the fresh window after a real sign-in', () => {
    expect(isFreshSignIn(null, NOW)).toBe(false);
    expect(isFreshSignIn(NOW - 1_000, NOW)).toBe(true);
    expect(isFreshSignIn(NOW - FRESH_TOKEN_MS, NOW)).toBe(false);
  });
});
