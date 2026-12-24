import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { LessonScene } from '@/api/types';
import {
  CAPTION_FADE_MS,
  effectiveMotion,
  motionFrames,
  PICTURE_CROSSFADE_MS,
} from '@/features/lessons/model';
import { subtitleLayout } from '@/features/lessons/subtitles';
import { Icon, OutlinedText, PressableScale, Text, useTheme, withAlpha, type IconName } from '@/ui';

/** Before the frame is measured (first render, tests): a phone-sized picture. */
const DEFAULT_FRAME_WIDTH = 340;

/** One scene's picture inside the frame (kept mounted for as long as it is on screen). */
interface Layer {
  run: number;
  scene: LessonScene;
}

/**
 * The scene's picture with a slow pan/zoom (`motion`, `still` with reduced motion) driven by the
 * player's `progress` (0 → 1 over the whole scene, frozen while paused), and the caption drawn
 * over its bottom as outlined subtitles when `subtitles` is on. A picture that fails to load gives
 * way to a themed background (API.md "Lessons"): the caption in the middle when subtitles are on,
 * a small neutral placeholder when they are off.
 *
 * Stays mounted for the whole lesson. Each scene run gets its own picture layer, mounted once
 * when the scene starts and never re-mounted or re-faded within it (phase changes, play/pause and
 * the voice starting or ending only re-render). On a scene change the new layer cross-fades in
 * over the old one, which stays where its motion stopped — and stays visible underneath until the
 * new picture has loaded. The caption fades in and out with `captionVisible` (opacity only, no
 * layout change). Reduced motion: no fades, the picture and caption simply switch.
 */
export function ScenePicture({
  scene,
  run = 0,
  progress,
  color,
  failed,
  onError,
  subtitles = true,
  captionVisible = true,
  outlineColor,
}: {
  scene: LessonScene;
  /** The player's run: a new run is a new scene (or the same one restarted). */
  run?: number;
  progress: SharedValue<number>;
  color: string;
  /** No picture, or it failed to load. */
  failed: boolean;
  onError: (url: string) => void;
  /** Show the caption over the picture (member preference). */
  subtitles?: boolean;
  /** The caption is in its shown part of the scene (it fades in and out with this). */
  captionVisible?: boolean;
  /** Subtitle outline colour (one per lesson). */
  outlineColor?: string;
}) {
  const theme = useTheme();
  const reduced = theme.reducedMotion;
  const [width, setWidth] = useState(0);
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set());

  // The layers on screen: the current scene's, and the one before it under the cross-fade.
  const [layers, setLayers] = useState<Layer[]>(() => [{ run, scene }]);
  const top = layers[layers.length - 1];
  let current = layers;
  if (top.run !== run) {
    current = [top, { run, scene }];
    setLayers(current);
  } else if (top.scene !== scene) {
    // Same run, new scene object (a refetch): keep the layer, show the new data.
    current = [...layers.slice(0, -1), { run, scene }];
    setLayers(current);
  }

  const captionOpacity = useSharedValue(captionVisible ? 1 : 0);
  useEffect(() => {
    const to = captionVisible ? 1 : 0;
    captionOpacity.set(reduced ? to : withTiming(to, { duration: CAPTION_FADE_MS }));
  }, [captionVisible, reduced, captionOpacity]);
  const captionStyle = useAnimatedStyle(() => ({ opacity: captionOpacity.get() }));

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
      outlineColor={outlineColor}
      live
      testID="scene-caption">
      {caption}
    </OutlinedText>
  ) : null;

  const isFailed = (s: LessonScene) => !s.image_url || failedUrls.has(s.image_url);
  const fail = (url: string) => {
    setFailedUrls((prev) => new Set(prev).add(url));
    onError(url);
  };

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
          {subtitle ? (
            <Animated.View style={captionStyle}>{subtitle}</Animated.View>
          ) : (
            <Icon name="image-outline" size={40} color={withAlpha(color, 0.9)} />
          )}
        </View>
      ) : (
        <>
          {current.map((layer, i) => {
            const isCurrent = i === current.length - 1;
            if (!isCurrent && (reduced || isFailed(layer.scene))) return null;
            return (
              <PictureLayer
                key={layer.run}
                scene={layer.scene}
                current={isCurrent}
                // Only a scene that follows another one on screen fades in.
                fadeIn={!reduced && current.length > 1 && isCurrent}
                progress={progress}
                width={width}
                onError={fail}
              />
            );
          })}
          {subtitle ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.subtitles,
                { paddingHorizontal: sub.padX, paddingBottom: sub.padBottom },
                captionStyle,
              ]}>
              {subtitle}
            </Animated.View>
          ) : null}
        </>
      )}
    </View>
  );
}

/**
 * One scene's picture. While `current` it follows the player's `progress`; once the next scene
 * is up it keeps the last value it saw (`local` only ever moves forward), so it stays still
 * under the cross-fade instead of jumping back to its first frame.
 */
function PictureLayer({
  scene,
  current,
  fadeIn,
  progress,
  width,
  onError,
}: {
  scene: LessonScene;
  current: boolean;
  fadeIn: boolean;
  progress: SharedValue<number>;
  width: number;
  onError: (url: string) => void;
}) {
  const theme = useTheme();
  const motion = effectiveMotion(scene.motion, theme.reducedMotion);
  const frames = motionFrames(motion);

  const local = useSharedValue(0);
  useAnimatedReaction(
    () => progress.get(),
    (value) => {
      if (current && value >= local.get()) local.set(value);
    },
    [current],
  );

  // Decided on mount: a layer fades in once, when its scene starts.
  const [fades] = useState(fadeIn);
  const opacity = useSharedValue(fades ? 0 : 1);
  useEffect(() => {
    if (fades) opacity.set(withTiming(1, { duration: PICTURE_CROSSFADE_MS }));
  }, [fades, opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  const animated = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, local.get()));
    const scale = frames.from.scale + (frames.to.scale - frames.from.scale) * p;
    const x = (frames.from.x + (frames.to.x - frames.from.x) * p) * width;
    return { transform: [{ translateX: x }, { scale }] };
  });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, fadeStyle]}
      pointerEvents="none"
      testID={current ? 'scene-picture-current' : 'scene-picture-previous'}>
      <Animated.View style={[StyleSheet.absoluteFill, motion === 'still' ? null : animated]}>
        <Image
          source={{ uri: scene.image_url ?? undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={theme.reducedMotion ? 0 : 250}
          onError={() => {
            if (scene.image_url) onError(scene.image_url);
          }}
          accessible={current && !!scene.image_alt}
          accessibilityLabel={current ? (scene.image_alt ?? undefined) : undefined}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
    </Animated.View>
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
