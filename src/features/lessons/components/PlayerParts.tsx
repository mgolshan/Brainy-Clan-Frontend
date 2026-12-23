import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { LessonScene } from '@/api/types';
import { effectiveMotion, motionFrames } from '@/features/lessons/model';
import { subtitleLayout } from '@/features/lessons/subtitles';
import { Icon, OutlinedText, PressableScale, Text, useTheme, withAlpha, type IconName } from '@/ui';

/** Before the frame is measured (first render, tests): a phone-sized picture. */
const DEFAULT_FRAME_WIDTH = 340;

/**
 * The scene's picture with a slow pan/zoom (`motion`, `still` with reduced motion) driven by the
 * player's `progress` (0 → 1 over the scene, frozen while paused), and the caption drawn over its
 * bottom as outlined subtitles when `subtitles` is on. A picture that fails to load gives way to
 * a themed background (API.md "Lessons"): the caption in the middle when subtitles are on, a small
 * neutral placeholder when they are off.
 */
export function ScenePicture({
  scene,
  progress,
  color,
  failed,
  onError,
  subtitles = true,
}: {
  scene: LessonScene;
  progress: SharedValue<number>;
  color: string;
  /** No picture, or it failed to load. */
  failed: boolean;
  onError: (url: string) => void;
  /** Show the caption over the picture (member preference). */
  subtitles?: boolean;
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

  const caption = scene.caption?.trim() ?? '';
  const showText = subtitles && caption !== '';
  const frameWidth = width || DEFAULT_FRAME_WIDTH;
  const sub = subtitleLayout(
    frameWidth,
    (frameWidth * 9) / 16,
    caption,
    theme.textScale * PixelRatio.getFontScale(),
  );
  const subtitle = showText ? (
    <OutlinedText
      fontSize={sub.fontSize}
      lineHeight={sub.lineHeight}
      outline={sub.outline}
      live
      testID="scene-caption">
      {caption}
    </OutlinedText>
  ) : null;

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
          style={[styles.fallback, { paddingHorizontal: sub.padX }]}
          testID="scene-picture-fallback">
          {subtitle ?? <Icon name="image-outline" size={40} color={withAlpha(color, 0.9)} />}
        </View>
      ) : (
        <>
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
          {subtitle ? (
            <View
              pointerEvents="none"
              style={[
                styles.subtitles,
                { paddingHorizontal: sub.padX, paddingBottom: sub.padBottom },
              ]}>
              {subtitle}
            </View>
          ) : null}
        </>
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
  glyph,
  label,
  onPress,
  size = 'md',
  selected,
  disabled,
  testID,
}: {
  icon?: IconName;
  /** Short text instead of an icon (the "CC" subtitles button). */
  glyph?: string;
  label: string;
  onPress: () => void;
  size?: 'md' | 'lg';
  /** A toggle that is on: tinted with the primary colour. */
  selected?: boolean;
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
      accessibilityState={{
        disabled: !!disabled,
        ...(selected === undefined ? null : { selected }),
      }}
      testID={testID}
      hitSlop={6}
      style={[
        styles.control,
        {
          width: dim,
          height: dim,
          borderRadius: theme.key === 'classic' ? theme.radius.md : dim / 2,
          backgroundColor: big || selected ? c.primary : c.surface,
          borderColor:
            big || selected
              ? c.primaryPressed
              : theme.key === 'classic'
                ? c.borderStrong
                : c.border,
          borderWidth: big ? 0 : theme.borderWidth,
          opacity: disabled ? 0.4 : 1,
        },
      ]}>
      {glyph ? (
        <Text
          variant="label"
          weight="bold"
          color={selected ? c.onPrimary : c.textMuted}
          maxFontSizeMultiplier={1.2}>
          {glyph}
        </Text>
      ) : icon ? (
        <Icon name={icon} size={big ? 34 : 22} color={big || selected ? c.onPrimary : c.text} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  fallback: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  subtitles: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  segments: { flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center' },
  segment: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  full: { ...StyleSheet.absoluteFill },
  part: { height: 5 },
  control: { alignItems: 'center', justifyContent: 'center' },
});
