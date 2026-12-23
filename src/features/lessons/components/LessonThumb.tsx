import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { lessonVisual } from '@/features/lessons/display';
import { Icon, Text, useTheme, withAlpha } from '@/ui';

/**
 * A lesson's 16:9 thumbnail (expo-image). Until it loads, and when there is none or it fails, a
 * themed placeholder: the category colour with its icon. Optional duration chip and play mark.
 */
export function LessonThumb({
  url,
  color,
  icon,
  duration,
  locked,
  playMark = true,
  radius,
  style,
}: {
  url: string | null;
  color: string;
  icon?: string | null;
  duration?: string;
  locked?: boolean;
  playMark?: boolean;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const [failed, setFailed] = useState(false);
  const visual = lessonVisual(icon);
  const kid = theme.vibe === 'kid';
  const dark = theme.scheme === 'dark';
  const r = radius ?? theme.radius.md;
  const showImage = !!url && !failed;

  return (
    <View
      style={[
        styles.frame,
        { borderRadius: r, backgroundColor: withAlpha(color, dark ? 0.28 : 0.2) },
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.placeholder}>
        {kid ? (
          <RNText style={styles.emoji}>{visual.emoji}</RNText>
        ) : (
          <Icon name={visual.icon} size={34} color={withAlpha(color, 0.9)} />
        )}
      </View>
      {showImage ? (
        <Image
          source={{ uri: url }}
          style={[StyleSheet.absoluteFill, locked ? styles.dim : null]}
          contentFit="cover"
          transition={theme.reducedMotion ? 0 : 180}
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {playMark && !locked ? (
        <View style={styles.center} pointerEvents="none">
          <View
            style={[
              styles.play,
              { backgroundColor: withAlpha(c.surface, 0.92), borderColor: withAlpha(color, 0.6) },
            ]}>
            <Icon name="play" size={20} color={c.text} />
          </View>
        </View>
      ) : null}
      {locked ? (
        <View style={styles.center} pointerEvents="none">
          <View style={[styles.play, { backgroundColor: c.surface, borderColor: c.borderStrong }]}>
            <Icon name="lock-closed" size={18} color={c.text} />
          </View>
        </View>
      ) : null}
      {duration ? (
        <View
          style={[
            styles.chip,
            { backgroundColor: withAlpha(c.surface, 0.94), borderRadius: theme.radius.sm },
          ]}
          pointerEvents="none">
          <Text variant="caption" weight="bold" numberOfLines={1}>
            {duration}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  placeholder: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 36 },
  dim: { opacity: 0.45 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
  chip: { position: 'absolute', right: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2 },
});
