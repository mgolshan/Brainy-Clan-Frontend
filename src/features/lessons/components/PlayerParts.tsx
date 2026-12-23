import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { LessonScene } from '@/api/types';
import { effectiveMotion, motionFrames } from '@/features/lessons/model';
import { Icon, PressableScale, Text, useTheme, withAlpha, type IconName } from '@/ui';

/**
 * The scene's picture with a slow pan/zoom (`motion`, `still` with reduced motion) driven by the
 * player's `progress` (0 → 1 over the scene, frozen while paused). A picture that fails to load
 * gives way to the caption on a themed background (API.md "Lessons").
 */
export function ScenePicture({
  scene,
  progress,
  color,
  failed,
  onError,
}: {
  scene: LessonScene;
  progress: SharedValue<number>;
  color: string;
  /** No picture, or it failed to load: the caption shows in the frame instead. */
  failed: boolean;
  onError: (url: string) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const motion = effectiveMotion(scene.motion, theme.reducedMotion);
  const frames = motionFrames(motion);

  const animated = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.get()));
    const scale = frames.from.scale + (frames.to.scale - frames.from.scale) * p;
    const x = (frames.from.x + (frames.to.x - frames.from.x) * p) * width;
    return { transform: [{ translateX: x }, { scale }] };
  });

  const dark = theme.scheme === 'dark';
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.frame,
        {
          borderRadius: theme.radius.lg,
          backgroundColor: withAlpha(color, dark ? 0.3 : 0.18),
          borderColor: theme.key === 'classic' ? theme.colors.borderStrong : theme.colors.border,
          borderWidth: theme.borderWidth,
        },
      ]}
      testID="scene-picture">
      {failed ? (
        <View
          style={[styles.fallback, { padding: theme.spacing.lg }]}
          testID="scene-picture-fallback">
          {scene.caption ? (
            <Text variant="title" align="center" accessibilityLiveRegion="polite">
              {scene.caption}
            </Text>
          ) : (
            <Icon name="image-outline" size={40} color={withAlpha(color, 0.9)} />
          )}
        </View>
      ) : (
        <Animated.View style={[StyleSheet.absoluteFill, motion === 'still' ? null : animated]}>
          <Image
            key={scene.image_url}
            source={{ uri: scene.image_url ?? undefined }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={theme.reducedMotion ? 0 : 250}
            onError={() => {
              if (scene.image_url) onError(scene.image_url);
            }}
            accessible={!!scene.image_alt}
            accessibilityLabel={scene.image_alt ?? undefined}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      )}
    </View>
  );
}

/** Thin progress bar, one segment per scene; the current one fills with `progress`. */
export function SceneProgress({
  count,
  index,
  finished,
  progress,
}: {
  count: number;
  index: number;
  finished: boolean;
  progress: SharedValue<number>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const track = withAlpha(theme.colors.text, theme.scheme === 'dark' ? 0.22 : 0.14);
  const fill = useAnimatedStyle(() => ({
    width: `${Math.min(1, Math.max(0, progress.get())) * 100}%`,
  }));
  return (
    <View
      style={styles.segments}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('lessons.player.sceneA11y', {
        current: Math.min(count, index + 1),
        total: count,
      })}>
      {Array.from({ length: count }, (_, i) => {
        const full = finished || i < index;
        return (
          <View key={i} style={[styles.segment, { backgroundColor: track }]}>
            {full ? (
              <View style={[styles.full, { backgroundColor: theme.colors.primary }]} />
            ) : i === index ? (
              <Animated.View
                style={[styles.part, { backgroundColor: theme.colors.primary }, fill]}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Round icon button of the player controls. */
export function ControlButton({
  icon,
  label,
  onPress,
  size = 'md',
  disabled,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: 'md' | 'lg';
  disabled?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const big = size === 'lg';
  const dim = big ? Math.max(64, theme.touchTarget + 16) : Math.max(44, theme.touchTarget);
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      hitSlop={6}
      style={[
        styles.control,
        {
          width: dim,
          height: dim,
          borderRadius: theme.key === 'classic' ? theme.radius.md : dim / 2,
          backgroundColor: big ? c.primary : c.surface,
          borderColor: big ? c.primaryPressed : theme.key === 'classic' ? c.borderStrong : c.border,
          borderWidth: big ? 0 : theme.borderWidth,
          opacity: disabled ? 0.4 : 1,
        },
      ]}>
      <Icon name={icon} size={big ? 34 : 22} color={big ? c.onPrimary : c.text} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  fallback: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  segments: { flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center' },
  segment: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  full: { ...StyleSheet.absoluteFill },
  part: { height: 5 },
  control: { alignItems: 'center', justifyContent: 'center' },
});
