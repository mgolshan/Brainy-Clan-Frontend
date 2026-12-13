import { ApiError } from '@/api/client';
import type { PickerProfile } from '@/api/types';
import {
  appendDigit,
  canSubmitPin,
  isValidPin,
  PIN_MAX_LENGTH,
  pinProblem,
} from '@/features/sharedDevice/pin';
import { filterProfiles, isLockedNow, tileState, unlockers } from '@/features/sharedDevice/picker';
import {
  newPinProblemMessage,
  pinErrorMessage,
  pinLockEndsAt,
  wrongPinMessage,
} from '@/features/sharedDevice/pinLock';

const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as never;

describe('pinProblem (API.md "Profile PINs")', () => {
  it.each(['1357', '2580', '19870', '4096', '13572468', '8901', '1123', '0912'])(
    'accepts %s',
    (pin) => {
      expect(pinProblem(pin)).toBeNull();
      expect(isValidPin(pin)).toBe(true);
    },
  );

  it.each(['', '1', '135', '123456789', '135792468'])('rejects the length of "%s"', (pin) => {
    expect(pinProblem(pin)).toBe('length');
  });

  it.each(['12a4', '13 57', '１３５７', '-135'])('rejects non-digits in "%s"', (pin) => {
    expect(pinProblem(pin)).toBe('digits');
  });

  it.each(['0000', '7777', '777777', '11111111'])('rejects all the same digit %s', (pin) => {
    expect(pinProblem(pin)).toBe('same');
  });

  it.each(['1234', '0123', '3456789', '12345678', '4321', '987654', '9876', '76543210'])(
    'rejects the straight run %s',
    (pin) => {
      expect(pinProblem(pin)).toBe('sequence');
    },
  );
});

describe('pad helpers', () => {
  it('adds digits up to 8 and ignores anything else', () => {
    let pin = '';
    for (const d of '1357924680') pin = appendDigit(pin, d);
    expect(pin).toBe('13579246');
    expect(pin).toHaveLength(PIN_MAX_LENGTH);
    expect(appendDigit('12', 'x')).toBe('12');
    expect(appendDigit('12', '10')).toBe('12');
  });

  it('can submit from 4 to 8 digits', () => {
    expect(canSubmitPin('123')).toBe(false);
    expect(canSubmitPin('1234')).toBe(true);
    expect(canSubmitPin('12345678')).toBe(true);
    expect(canSubmitPin('123456789')).toBe(false);
  });
});

describe('PIN messages', () => {
  it('names the rule that a new PIN breaks', () => {
    expect(newPinProblemMessage(t, '1234')).toBe('pin.problem.sequence');
    expect(newPinProblemMessage(t, '5555')).toBe('pin.problem.same');
    expect(newPinProblemMessage(t, '12')).toBe('pin.problem.length');
    expect(newPinProblemMessage(t, '2580')).toBeNull();
  });

  it('shows the attempts left on a wrong PIN', () => {
    const wrong = new ApiError(422, 'Wrong', 'pin_incorrect', {
      message: 'Wrong',
      code: 'pin_incorrect',
      attempts_left: 3,
    });
    expect(wrong.attemptsLeft).toBe(3);
    expect(wrongPinMessage(t, wrong)).toBe('pin.wrong {"count":3}');
    const noCount = new ApiError(422, 'Wrong', 'pin_incorrect', { message: 'Wrong' });
    expect(wrongPinMessage(t, noCount)).toBe('pin.wrongNoCount');
  });

  it("prefers the server's 422 message for a weak PIN", () => {
    const weak = new ApiError(
      422,
      'Invalid',
      'validation_failed',
      { message: 'Invalid' },
      { pin: ['The PIN is too easy to guess.'] },
    );
    expect(pinErrorMessage(t, weak)).toBe('The PIN is too easy to guess.');
  });
});

describe('pinLockEndsAt', () => {
  it('uses retry_after from a pin_locked answer', () => {
    const locked = new ApiError(429, 'Locked', 'pin_locked', {}, {}, 300);
    expect(pinLockEndsAt(locked)).toBe(locked.receivedAt + 300_000);
  });

  it('uses the picker locked_until, the later one wins', () => {
    const until = '2030-01-01T00:00:00Z';
    expect(pinLockEndsAt(null, until)).toBe(Date.parse(until));
    const locked = new ApiError(429, 'Locked', 'pin_locked', {}, {}, 60);
    expect(pinLockEndsAt(locked, until)).toBe(Date.parse(until));
    expect(pinLockEndsAt(new ApiError(422, 'x', 'pin_incorrect'))).toBeNull();
  });
});

const p = (over: Partial<PickerProfile>): PickerProfile => ({
  member_id: 1,
  nickname: 'Sam',
  avatar: 'fox',
  role: 'member',
  age_band: 'child',
  is_child: true,
  theme: 'jungle',
  lock: 'open',
  setup_with: [],
  admin_pin_unlocks: false,
  locked_until: null,
  ...over,
});

describe('picker helpers', () => {
  it('finds names ignoring case and accents', () => {
    const list = [p({ nickname: 'Zoé' }), p({ nickname: 'Léo' }), p({ nickname: 'Adam' })];
    expect(filterProfiles(list, 'zoe').map((x) => x.nickname)).toEqual(['Zoé']);
    expect(filterProfiles(list, ' LE ').map((x) => x.nickname)).toEqual(['Léo']);
    expect(filterProfiles(list, '')).toHaveLength(3);
  });

  it('offers adult admins with a PIN to unlock or set up', () => {
    const list = [
      p({ member_id: 1, role: 'admin', lock: 'pin' }),
      p({ member_id: 2, role: 'admin', lock: 'setup' }),
      p({ member_id: 3, role: 'member', lock: 'pin' }),
    ];
    expect(unlockers(list).map((x) => x.member_id)).toEqual([1]);
  });

  it('shows a lock state while locked_until is in the future', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    expect(isLockedNow(p({ locked_until: '2026-12-12T10:05:00Z' }), now)).toBe(true);
    expect(isLockedNow(p({ locked_until: '2026-12-12T09:55:00Z' }), now)).toBe(false);
    expect(tileState(p({ lock: 'pin', locked_until: '2026-12-12T10:05:00Z' }), now)).toBe('locked');
    expect(tileState(p({ lock: 'setup' }), now)).toBe('setup');
    expect(tileState(p({ lock: 'open' }), now)).toBe('open');
  });
});
