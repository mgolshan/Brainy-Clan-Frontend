import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fitFontSize, isCompactHeight, scaledLineHeight } from '@/challenges/fit';
import { useTheme, type TypeVariant } from '@/ui';

/** Same cap as `Text`'s `maxFontSizeMultiplier` for the OS font scale. */
const MAX_OS_SCALE = 1.4;

/**
 * How tightly the play screen asks challenges to lay out, so a question fits one screen:
 * `compact` on short windows (small phones), `level` = extra shrink steps the play screen added
 * after measuring that the content still overflowed (0–`MAX_FIT_LEVEL`). Outside the play screen
 * (dev previews) everything renders at its roomy default.
 */
export interface PlayFit {
  compact: boolean;
  level: number;
  /**
   * Height (pt) the challenge may take without the play screen scrolling (measured; board games
   * fit their board, pad and pinned Check button into it, see `src/challenges/board`). 0 =
   * unknown (first frame, dev galleries): size by width only.
   */
  available: number;
}

const PlayFitContext = createContext<PlayFit>({ compact: false, level: 0, available: 0 });

export const PlayFitProvider = PlayFitContext.Provider;

export function usePlayFit(): PlayFit {
  return useContext(PlayFitContext);
}

/** True on short windows: the usable height (after safe-area insets) is below ~800 pt. */
export function useCompactScreen(): boolean {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return isCompactHeight(height, insets.top, insets.bottom);
}

/** OS font scale as `Text` applies it (never below 1 here, capped at 1.4). */
export function useOsFontScale(): number {
  const { fontScale } = useWindowDimensions();
  return Math.min(MAX_OS_SCALE, Math.max(1, fontScale || 1));
}

/**
 * Font size + line height for a long text (question, quote) on the play screen: the theme's
 * `variant` size (member text scale included), shrunk for long text on compact screens down to
 * the `min` variant's size. Roomy screens keep the theme size unless the text is very long.
 * `width` is the measured text box width (0 = not laid out yet: no shrinking).
 */
export function useFittedText(
  text: string,
  width: number,
  variant: TypeVariant,
  min: TypeVariant,
  maxLines: { compact: number; regular: number },
): { fontSize: number; lineHeight: number } {
  const theme = useTheme();
  const fit = usePlayFit();
  const fontScale = useOsFontScale();
  const base = theme.type[variant];
  if (width <= 0) return { fontSize: base.size, lineHeight: base.lineHeight };
  const fontSize = fitFontSize({
    text,
    width,
    base: base.size,
    min: theme.type[min].size,
    maxLines: fit.compact ? maxLines.compact : maxLines.regular,
    level: fit.level,
    fontScale,
  });
  return { fontSize, lineHeight: scaledLineHeight(fontSize, base) };
}
