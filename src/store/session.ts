import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { secureStorage } from '@/store/secureStorage';

interface SessionState {
  /** Sanctum personal access token, or null when signed out. */
  token: string | null;
  /** True once the token has been read back from secure storage. */
  hydrated: boolean;
  /**
   * When this token came from a real sign-in (login, code, social, join, register) in this app
   * run; null after a shared-device switch or a restart. Such a token is "fresh" for 10 minutes:
   * `PUT /me/pin` then needs no current PIN (the "Forgot PIN?" path). Not persisted.
   */
  signedInAt: number | null;
  setToken: (token: string | null, options?: { fresh?: boolean }) => void;
  clear: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      hydrated: false,
      signedInAt: null,
      setToken: (token, options) => set({ token, signedInAt: options?.fresh ? Date.now() : null }),
      clear: () => set({ token: null, signedInAt: null }),
    }),
    {
      // SecureStore keys may only contain alphanumerics, ".", "-" and "_".
      name: 'brainyclan.session',
      storage: createJSONStorage(() => secureStorage),
      partialize: (state) => ({ token: state.token }),
    },
  ),
);

// Storage may hydrate synchronously (web) or asynchronously (SecureStore): handle both.
const markHydrated = () => useSession.setState({ hydrated: true });
if (useSession.persist.hasHydrated()) markHydrated();
else useSession.persist.onFinishHydration(markHydrated);
