import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

/** Device-local UI preferences (not server data, never secrets). */
interface PreferencesState {
  colorScheme: ColorSchemePreference;
  setColorScheme: (value: ColorSchemePreference) => void;
  /** Index of the boot welcome card's last line, so the next start shows another one. */
  lastWelcomeLine: number | null;
  setLastWelcomeLine: (index: number) => void;
  /** Key of the boot welcome card's last picture, so the next start shows another one. */
  lastWelcomeScene: string | null;
  setLastWelcomeScene: (scene: string) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      colorScheme: 'system',
      setColorScheme: (colorScheme) => set({ colorScheme }),
      lastWelcomeLine: null,
      setLastWelcomeLine: (lastWelcomeLine) => set({ lastWelcomeLine }),
      lastWelcomeScene: null,
      setLastWelcomeScene: (lastWelcomeScene) => set({ lastWelcomeScene }),
    }),
    {
      name: 'brainyclan.preferences',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
