import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

/** The Explore tab's two sides: games (categories) or videos (lessons). */
export type LearnView = 'games' | 'videos';

/** The Explore tab side last chosen by `memberId` on this device (games until chosen). */
export function learnViewFor(
  views: Record<string, LearnView> | undefined,
  memberId: number | undefined,
): LearnView {
  if (memberId === undefined) return 'games';
  return views?.[String(memberId)] === 'videos' ? 'videos' : 'games';
}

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
  /** Explore tab "Games | Videos" per member (a shared device has several), by member id. */
  learnViews: Record<string, LearnView>;
  setLearnView: (memberId: number, view: LearnView) => void;
  /** Lesson player captions on (default) or off. */
  lessonCaptions: boolean;
  setLessonCaptions: (value: boolean) => void;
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
      learnViews: {},
      setLearnView: (memberId, view) =>
        set((state) => ({ learnViews: { ...state.learnViews, [String(memberId)]: view } })),
      lessonCaptions: true,
      setLessonCaptions: (lessonCaptions) => set({ lessonCaptions }),
    }),
    {
      name: 'brainyclan.preferences',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
