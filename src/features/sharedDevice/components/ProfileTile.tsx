import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { PickerProfile } from '@/api/types';
import { tileState, type TileState } from '@/features/sharedDevice/picker';
import { usePreferences } from '@/store/preferences';
import {
  Avatar,
  Card,
  Icon,
  Text,
  ThemeProvider,
  isThemeKey,
  useTheme,
  withAlpha,
  type IconName,
} from '@/ui';

const BADGE_ICONS: Record<Exclude<TileState, 'open'>, IconName> = {
  pin: 'lock-closed',
  setup: 'sparkles',
  locked: 'time',
};

const A11Y_KEYS = {
  open: 'picker.a11yOpen',
  pin: 'picker.a11yPin',
  setup: 'picker.a11ySetup',
  locked: 'picker.a11yLocked',
} as const satisfies Record<TileState, string>;

interface TileProps {
  profile: PickerProfile;
  width: number;
  onPress: () => void;
  /**
   * Selection mode (family round setup): `null` = not picked, a number = picked, in that turn
   * order (shown in a bubble). Undefined = a plain picker tile.
   */
  order?: number | null;
  /** Replaces the picker's screen-reader text (selection mode says more). */
  accessibilityLabel?: string;
}

function TileBody({ profile, width, onPress, order, accessibilityLabel }: TileProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const state = tileState(profile);
  const avatar = Math.max(48, Math.min(88, Math.round(width * 0.58)));
  const badge = Math.max(26, Math.round(avatar * 0.34));
  const picked = typeof order === 'number';

  return (
    <Card
      onPress={onPress}
      padding="sm"
      selected={picked}
      accessibilityLabel={accessibilityLabel ?? t(A11Y_KEYS[state], { name: profile.nickname })}
      style={[
        styles.card,
        {
          width,
          // Room for the avatar, two lines of name and a tag: tiles in a row line up.
          minHeight: avatar + theme.type.body.lineHeight * 2 + 40,
        },
      ]}>
      {picked ? (
        <View
          style={[
            styles.order,
            {
              width: badge,
              height: badge,
              borderRadius: badge / 2,
              backgroundColor: c.primary,
              borderColor: c.surface,
            },
          ]}>
          <Text variant="label" weight="bold" color={c.onPrimary}>
            {String(order)}
          </Text>
        </View>
      ) : null}
      <View style={styles.avatarWrap}>
        <Avatar avatar={profile.avatar} size={avatar} />
        {state !== 'open' ? (
          <View
            style={[
              styles.badge,
              {
                width: badge,
                height: badge,
                borderRadius: badge / 2,
                backgroundColor: state === 'locked' ? c.secondary : c.primary,
                borderColor: c.surface,
              },
            ]}>
            <Icon
              name={BADGE_ICONS[state]}
              size={Math.round(badge * 0.55)}
              color={state === 'locked' ? c.onSecondary : c.onPrimary}
            />
          </View>
        ) : null}
      </View>
      {/* Narrow tiles (3 per row on a phone) use the smaller label size: no word split. */}
      <Text variant={width < 128 ? 'label' : 'body'} weight="bold" align="center" numberOfLines={2}>
        {profile.nickname}
      </Text>
      {state === 'setup' || state === 'locked' ? (
        <View style={[styles.tag, { backgroundColor: withAlpha(c.primary, 0.14) }]}>
          <Text variant="caption" weight="bold" tone="primary" numberOfLines={1}>
            {state === 'setup' ? t('picker.new') : t('picker.locked')}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/**
 * One "Who's playing?" tile, drawn in the member's own world (their `theme`: colours, card look
 * and type), with a lock badge for PIN profiles, a "New" tag for profiles that need a PIN first
 * and a "Locked" tag during a PIN lockout. The whole tile is one button for screen readers.
 */
export const ProfileTile = memo(function ProfileTile({
  profile,
  width,
  onPress,
  order,
  accessibilityLabel,
}: TileProps) {
  const outer = useTheme();
  const scheme = usePreferences((s) => s.colorScheme);
  return (
    <View testID={`tile-${profile.member_id}`}>
      <ThemeProvider
        themeKey={isThemeKey(profile.theme) ? profile.theme : 'modern'}
        schemePreference={scheme}
        textScale={outer.textScale}
        reducedMotion={outer.reducedMotion}>
        <TileBody
          profile={profile}
          width={width}
          onPress={onPress}
          order={order}
          accessibilityLabel={accessibilityLabel}
        />
      </ThemeProvider>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: 6 },
  avatarWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  order: {
    position: 'absolute',
    left: 6,
    top: 6,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
});
