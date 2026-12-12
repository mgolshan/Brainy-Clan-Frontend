import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContext, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { Button, Icon, PressableScale, Text, useTheme, withAlpha, type IconName } from '@/ui';

/**
 * Which games' "How to play" sheets were dismissed on this device (game keys, no personal data;
 * kept across sign-outs like other UI preferences).
 */
interface SeenHintsState {
  seen: Record<string, true>;
  markSeen: (game: string) => void;
}

export const useSeenHints = create<SeenHintsState>()(
  persist(
    (set) => ({
      seen: {},
      markSeen: (game) => set((s) => (s.seen[game] ? s : { seen: { ...s.seen, [game]: true } })),
    }),
    {
      name: 'brainyclan.seen-hints',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ seen: s.seen }),
    },
  ),
);

/** True once the seen-hints store was read from storage (so "not seen" is really not seen). */
function useHintsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useSeenHints.persist?.onFinishHydration?.(onChange) ?? (() => undefined),
    () => useSeenHints.persist?.hasHydrated?.() ?? true,
    () => true,
  );
}

export interface HowToStep {
  icon: IconName;
  text: string;
}

/**
 * Compact "How to play" of a board game: a small chip (fits in the header row next to the title)
 * that opens the illustrated steps in a bottom sheet. The first time on this device the sheet
 * opens by itself; "Got it" (or closing it) marks the game as seen, like the old inline card.
 */
export function HowToPlay({
  game,
  steps,
  hidden,
}: {
  game: string;
  steps: HowToStep[];
  /** After scoring: no chip, no sheet. */
  hidden?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const seen = useSeenHints((s) => !!s.seen[game]);
  const hydrated = useHintsHydrated();
  const [reopened, setReopened] = useState(false);
  // First time: open by itself until dismissed (only after the store was read, so a returning
  // player never sees a flash of the sheet). Later: only when the chip is tapped.
  const open = reopened || (hydrated && !seen);

  if (hidden) return null;

  const close = () => {
    useSeenHints.getState().markSeen(game);
    setReopened(false);
  };
  const height = 32;

  return (
    <>
      <PressableScale
        onPress={() => setReopened(true)}
        haptic
        hitSlop={(theme.touchTarget - height) / 2 + 2}
        accessibilityRole="button"
        accessibilityLabel={t('challenge.howTo.show')}
        style={[
          styles.chip,
          {
            height,
            gap: theme.spacing.xxs + 2,
            paddingHorizontal: theme.spacing.sm,
            borderRadius: theme.surface === 'outlined' ? theme.radius.sm : theme.radius.pill,
            backgroundColor: withAlpha(c.primary, theme.scheme === 'dark' ? 0.2 : 0.1),
            borderColor: withAlpha(c.primary, 0.4),
          },
        ]}>
        <Icon name="help-circle-outline" size={18} color={c.primary} />
        <Text variant="caption" weight="bold" color={c.primary} numberOfLines={1}>
          {t('challenge.howTo.show')}
        </Text>
      </PressableScale>
      {open ? <HowToSheet steps={steps} onClose={close} /> : null}
    </>
  );
}

function HowToSheet({ steps, onClose }: { steps: HowToStep[]; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  // Tolerates a missing provider (component tests): no inset then.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const bubble = Math.round(theme.touchTarget * 0.7);
  return (
    <Modal
      visible
      transparent
      animationType={theme.reducedMotion ? 'none' : 'slide'}
      onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}>
        {/* The backdrop is a sibling behind the sheet (a button may not contain buttons). */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('challenge.howTo.gotIt')}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              borderTopLeftRadius: theme.radius.lg,
              borderTopRightRadius: theme.radius.lg,
              paddingLeft: theme.spacing.lg,
              paddingRight: theme.spacing.xs,
              paddingTop: theme.spacing.md,
              paddingBottom: theme.spacing.md + bottomInset,
            },
          ]}>
          {/* Right padding inside the scroll view: text never sits under a (web) scrollbar. */}
          <ScrollView
            contentContainerStyle={{
              gap: theme.spacing.sm,
              paddingRight: theme.spacing.md,
              paddingBottom: theme.spacing.xs,
            }}
            bounces={false}>
            <Text variant="title" accessibilityRole="header">
              {t('challenge.howTo.title')}
            </Text>
            {steps.map((step, i) => (
              <View key={i} style={[styles.step, { gap: theme.spacing.sm }]}>
                <View
                  style={[
                    styles.bubble,
                    {
                      width: bubble,
                      height: bubble,
                      borderRadius: bubble,
                      backgroundColor: withAlpha(c.primary, theme.scheme === 'dark' ? 0.16 : 0.08),
                      borderColor: withAlpha(c.primary, 0.4),
                    },
                  ]}>
                  <Icon name={step.icon} size={Math.round(bubble * 0.55)} color={c.primary} />
                </View>
                <Text style={styles.stepText}>{step.text}</Text>
              </View>
            ))}
            <Button
              title={t('challenge.howTo.gotIt')}
              icon="thumbs-up-outline"
              onPress={onClose}
              style={{ marginTop: theme.spacing.xs }}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '85%',
    alignSelf: 'center',
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  step: { flexDirection: 'row', alignItems: 'center' },
  bubble: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  stepText: { flex: 1, flexShrink: 1, minWidth: 0 },
});
