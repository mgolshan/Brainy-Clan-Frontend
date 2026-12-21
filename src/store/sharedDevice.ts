import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PinResetRequest } from '@/features/sharedDevice/pinGate';
import { secureStorage } from '@/store/secureStorage';

/** The member a switch is loading ("Loading Sam's world…"), shown until their data is in. */
export interface SwitchingTo {
  memberId: number;
  nickname: string;
  avatar: string | null;
  theme: string;
}

interface SharedDeviceState {
  /**
   * This device's shared-device key (`sdk_…`), or null on a personal device. A secret like the
   * auth token: kept only in secure storage (web: local storage, like the token).
   */
  key: string | null;
  /** True once the key has been read back from storage. */
  hydrated: boolean;
  /** Set during a profile switch (not persisted). */
  switchingTo: SwitchingTo | null;
  /**
   * "Forgot PIN?": after signing out, open the sign-in screen once (the fresh token then lets the
   * member set a new PIN without the old one). Not persisted.
   */
  signInNext: boolean;
  setSignInNext: (value: boolean) => void;
  /**
   * "Forgot PIN?": the member who asked to sign in again. Once they are signed in again (fresh
   * token) the app opens the new-PIN screen for them (`pinGate` "reset"). Not persisted.
   */
  resetPin: PinResetRequest | null;
  setResetPin: (request: PinResetRequest | null) => void;
  /** The picker's `auto_lock_minutes` (fallback when the policy has none). Not persisted. */
  pickerAutoLockMinutes: number | null;
  setKey: (key: string | null) => void;
  /** Forget the key (turned off, or the server answered `shared_device_invalid`). */
  forget: () => void;
  setSwitchingTo: (value: SwitchingTo | null) => void;
}

export const useSharedDevice = create<SharedDeviceState>()(
  persist(
    (set) => ({
      key: null,
      hydrated: false,
      switchingTo: null,
      signInNext: false,
      resetPin: null,
      pickerAutoLockMinutes: null,
      setSignInNext: (signInNext) => set({ signInNext }),
      setResetPin: (resetPin) => set({ resetPin }),
      setKey: (key) => set({ key }),
      forget: () => set({ key: null, switchingTo: null }),
      setSwitchingTo: (switchingTo) => set({ switchingTo }),
    }),
    {
      // SecureStore keys may only contain alphanumerics, ".", "-" and "_".
      name: 'brainyclan.shared-device',
      storage: createJSONStorage(() => secureStorage),
      partialize: (state) => ({ key: state.key }),
    },
  ),
);

// Storage may hydrate synchronously (web) or asynchronously (SecureStore): handle both.
const markHydrated = () => useSharedDevice.setState({ hydrated: true });
if (useSharedDevice.persist.hasHydrated()) markHydrated();
else useSharedDevice.persist.onFinishHydration(markHydrated);

/** Paths that take the `X-Shared-Device-Key` header (API.md "Shared devices"). */
export function takesSharedDeviceKey(path: string): boolean {
  return (
    path === '/shared-device' ||
    path.startsWith('/shared-device/') ||
    path === '/auth/login' ||
    path === '/auth/code' ||
    path.startsWith('/auth/social/')
  );
}

/** Device-key calls are made without the bearer token. */
export function isDeviceKeyCall(path: string): boolean {
  return path === '/shared-device' || path.startsWith('/shared-device/');
}
