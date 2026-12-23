import {
  StyleSheet,
  Text as RNText,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { subtitleFont } from '@/ui/themes/fonts';

/**
 * Like video subtitles, the same in every theme and scheme: near-white letters with a dark
 * outline, so they read on light and dark parts of any picture.
 */
export const SUBTITLE_FILL = '#FFFFFF';
export const SUBTITLE_OUTLINE = '#0E0E16';

/** Directions of the outline copies (16 around a circle: no gaps on the diagonals). */
const DIRECTIONS = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return [Math.cos(a), Math.sin(a)] as const;
});

/**
 * Text with a real outline on iOS, Android and web: dark copies of the text, shifted a few dp in
 * 16 directions, sit behind the white fill. Every copy has the same box as the fill, so lines
 * wrap identically. The copies are decorative and hidden from screen readers, so the text is
 * read once.
 */
export function OutlinedText({
  children,
  fontSize,
  lineHeight,
  outline,
  align = 'center',
  style,
  testID,
  live,
}: {
  children: string;
  fontSize: number;
  lineHeight: number;
  /** Outline width (dp). */
  outline: number;
  align?: TextStyle['textAlign'];
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Announce changes (screen readers), like a live caption. */
  live?: boolean;
}) {
  const text: TextStyle = {
    fontFamily: subtitleFont,
    fontSize,
    lineHeight,
    textAlign: align,
    // A little air between letters so the outlines of neighbours don't run together.
    letterSpacing: Math.round(outline * 0.35 * 10) / 10,
  };
  return (
    <View style={[styles.box, style]} testID={testID}>
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="outlined-text-outline">
        {DIRECTIONS.map(([x, y], i) => (
          <RNText
            key={i}
            allowFontScaling={false}
            accessible={false}
            style={[
              text,
              styles.copy,
              {
                color: SUBTITLE_OUTLINE,
                transform: [{ translateX: x * outline }, { translateY: y * outline }],
              },
            ]}>
            {children}
          </RNText>
        ))}
      </View>
      <RNText
        allowFontScaling={false}
        accessibilityLiveRegion={live ? 'polite' : undefined}
        aria-live={live ? 'polite' : undefined}
        style={[
          text,
          {
            color: SUBTITLE_FILL,
            textShadowColor: SUBTITLE_OUTLINE,
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: outline,
          },
        ]}>
        {children}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'relative' },
  copy: { ...StyleSheet.absoluteFill },
});
