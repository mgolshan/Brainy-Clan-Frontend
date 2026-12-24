import {
  StyleSheet,
  Text as RNText,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { subtitleFont } from '@/ui/themes/fonts';
import { SUBTITLE_FILL, SUBTITLE_OUTLINE } from '@/ui/subtitleColors';

export { SUBTITLE_FILL, SUBTITLE_OUTLINE, SUBTITLE_OUTLINE_PALETTE } from '@/ui/subtitleColors';

/** Directions of the outline copies (16 around a circle: no gaps on the diagonals). */
const DIRECTIONS = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return [Math.cos(a), Math.sin(a)] as const;
});

/**
 * Text with a real outline on iOS, Android and web: coloured (dark by default) copies of the text, shifted a few dp in
 * 16 directions, sit behind the white fill. Every copy has the same box as the fill, so lines
 * wrap identically. The copies are decorative and hidden from screen readers, so the text is
 * read once.
 */
export function OutlinedText({
  children,
  fontSize,
  lineHeight,
  outline,
  outlineColor = SUBTITLE_OUTLINE,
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
  /** Colour of the outline (and its soft shadow); dark by default. */
  outlineColor?: string;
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
                color: outlineColor,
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
            textShadowColor: outlineColor,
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
