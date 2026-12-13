import type { PickerProfile } from '@/api/types';

/** The picker shows a search field from this many profiles on (a class of 37 fits easily). */
export const SEARCH_FROM = 13;

/** Lower-case, accents removed: "Zoé" matches "zoe". */
function fold(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Profiles whose nickname contains the search text (any case, accents ignored). */
export function filterProfiles(profiles: PickerProfile[], query: string): PickerProfile[] {
  const q = fold(query);
  if (!q) return profiles;
  return profiles.filter((p) => fold(p.nickname).includes(q));
}

/** True while the picker's `locked_until` is in the future. */
export function isLockedNow(profile: PickerProfile, now: number = Date.now()): boolean {
  if (!profile.locked_until) return false;
  const until = Date.parse(profile.locked_until);
  return Number.isFinite(until) && until > now;
}

/**
 * Whose PIN may unlock a child's profile or set up a student: the active adult admins with a
 * PIN (the server only returns active members; adult admins always have `lock: "pin"` once they
 * made one). The server checks it again.
 */
export function unlockers(profiles: PickerProfile[]): PickerProfile[] {
  return profiles.filter((p) => p.role === 'admin' && p.lock === 'pin');
}

/** Which badge a tile shows. */
export type TileState = 'open' | 'pin' | 'setup' | 'locked';

export function tileState(profile: PickerProfile, now: number = Date.now()): TileState {
  if (isLockedNow(profile, now)) return 'locked';
  return profile.lock;
}
