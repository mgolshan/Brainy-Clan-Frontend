import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/queryKeys';
import { useSharedDevice, type SwitchingTo } from '@/store/sharedDevice';
import { Appear, Avatar, Loading, SceneBackground, Text, useTheme } from '@/ui';

/** Shown at least this long, so the switch reads as a moment (none with reduced motion). */
export const MIN_SWITCH_MS = 700;
/** Never longer than this: a slow network shows the app (with its own loading states). */
export const MAX_SWITCH_MS = 8_000;

/**
 * Loads the new member's `me` after a switch (the cache was emptied, so nothing of the previous
 * member is left), then ends the switch. Resolves within `MAX_SWITCH_MS`.
 */
export async function loadSwitchedMember(
  client: ReturnType<typeof useQueryClient>,
  minMs: number,
): Promise<void> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    client.refetchQueries({ queryKey: queryKeys.me }).catch(() => undefined),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, MAX_SWITCH_MS);
    }),
  ]);
  clearTimeout(timer);
  const rest = minMs - (Date.now() - started);
  if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
}

/**
 * "Loading Sam's world…": the chosen member's avatar in their world (the theme already follows
 * the new `me`) while their data loads after a switch.
 */
export function SwitchingScreen({ member }: { member: SwitchingTo }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useQueryClient();
  const reducedMotion = theme.reducedMotion;

  useEffect(() => {
    let alive = true;
    void loadSwitchedMember(client, reducedMotion ? 0 : MIN_SWITCH_MS).then(() => {
      if (alive) useSharedDevice.getState().setSwitchingTo(null);
    });
    return () => {
      alive = false;
    };
    // Once per switch (the member id keys this screen).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member.memberId]);

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <SceneBackground />
      <View style={[styles.center, { gap: theme.spacing.md }]}>
        <Appear>
          <Avatar avatar={member.avatar} size={120} ring />
        </Appear>
        <Text
          variant="title"
          align="center"
          accessibilityRole="header"
          accessibilityLiveRegion="polite">
          {t('sharedDevice.loadingWorld', { name: member.nickname })}
        </Text>
        <Loading fill={false} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignSelf: 'stretch' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
