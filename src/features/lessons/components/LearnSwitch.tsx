import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text, useTheme, type IconName } from '@/ui';
import type { LearnView } from '@/store/preferences';

const OPTIONS: {
  value: LearnView;
  label: 'lessons.switch.games' | 'lessons.switch.videos';
  icon: IconName;
}[] = [
  { value: 'games', label: 'lessons.switch.games', icon: 'game-controller' },
  { value: 'videos', label: 'lessons.switch.videos', icon: 'play-circle' },
];

/**
 * "Games | Videos" at the top of the Explore tab: one track, two equal halves; the chosen half is
 * filled with the world's primary colour.
 */
export function LearnSwitch({
  value,
  onChange,
}: {
  value: LearnView;
  onChange: (value: LearnView) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const outer = theme.key === 'classic' ? theme.radius.md : theme.radius.pill;
  const inner = theme.key === 'classic' ? Math.max(4, theme.radius.md - 3) : theme.radius.pill;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={t('lessons.switch.label')}
      style={[
        styles.track,
        {
          backgroundColor: c.surfaceAlt,
          borderColor: theme.key === 'classic' ? c.borderStrong : c.border,
          borderWidth: Math.max(1, theme.borderWidth),
          borderRadius: outer,
          padding: 3,
        },
      ]}>
      {OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(option.label)}
            testID={`learn-switch-${option.value}`}
            style={[
              styles.half,
              {
                minHeight: theme.touchTarget - 6,
                borderRadius: inner,
                backgroundColor: selected ? c.primary : 'transparent',
                gap: theme.spacing.xs,
              },
            ]}>
            <Icon name={option.icon} size={20} color={selected ? c.onPrimary : c.textMuted} />
            <Text weight="bold" color={selected ? c.onPrimary : c.textMuted} numberOfLines={1}>
              {t(option.label)}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignSelf: 'stretch' },
  half: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
