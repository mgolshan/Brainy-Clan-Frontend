/**
 * Profile PIN rules (API.md "Profile PINs"), checked on the client only for instant feedback:
 * the server checks the same rule and its 422 message wins. Pure, so it is unit-tested.
 */

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 8;

/** Why a new PIN is not accepted, or null when it is fine. */
export type PinProblem = 'length' | 'digits' | 'same' | 'sequence';

/**
 * `^[0-9]{4,8}$`, not all the same digit (`0000`, `777777`), not a straight run up or down
 * (`1234`, `987654`, `0123`). Runs don't wrap around (`8901` is allowed).
 */
export function pinProblem(pin: string): PinProblem | null {
  if (!/^[0-9]*$/.test(pin)) return 'digits';
  if (pin.length < PIN_MIN_LENGTH || pin.length > PIN_MAX_LENGTH) return 'length';
  const digits = [...pin].map(Number);
  if (digits.every((d) => d === digits[0])) return 'same';
  const steps = digits.slice(1).map((d, i) => d - digits[i]);
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1)) return 'sequence';
  return null;
}

export function isValidPin(pin: string): boolean {
  return pinProblem(pin) === null;
}

/** Adds a digit (ignored at the maximum length or for anything but 0–9). */
export function appendDigit(pin: string, digit: string): string {
  if (!/^[0-9]$/.test(digit) || pin.length >= PIN_MAX_LENGTH) return pin;
  return pin + digit;
}

/** Submit is possible from the minimum length on. */
export function canSubmitPin(pin: string): boolean {
  return pin.length >= PIN_MIN_LENGTH && pin.length <= PIN_MAX_LENGTH;
}
