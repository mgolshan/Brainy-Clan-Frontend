/**
 * Pure sizing logic that keeps a question on one phone screen (no scrolling in normal cases):
 * compact detection for short windows, question / quote font sizes that shrink for long text
 * within bounds, and the two-column answer decision. The play screen adds a measured correction
 * on top (`fitLevel`: one more shrink step while the content still overflows), and the page
 * still scrolls as the last resort, so very large accessibility text is never clipped.
 *
 * Text widths are estimated (no text measurement API on every platform): `CHAR_WIDTH` × font
 * size per character, wrapped greedily at spaces. Deliberately a little pessimistic.
 */

/**
 * Usable window height (after safe-area insets) below which the play screen is "compact":
 * tighter chrome and spacing. Every phone except the largest ones (iPhone 14: 763 pt usable,
 * iPhone SE: 647 pt; a Pro Max: ~840 pt) is compact; tablets and desktop windows are not.
 */
export const COMPACT_MAX_HEIGHT = 800;

/** Extra shrink steps the play screen may apply after measuring an overflow. */
export const MAX_FIT_LEVEL = 3;

/** Average glyph width as a fraction of the font size (bold display fonts, pessimistic). */
export const CHAR_WIDTH = 0.56;

/** Smallest touch target any answer button may get (Apple HIG / WCAG 2.5.5: 44 pt). */
export const MIN_TOUCH = 44;

export function isCompactHeight(windowHeight: number, insetTop = 0, insetBottom = 0): boolean {
  return windowHeight - insetTop - insetBottom < COMPACT_MAX_HEIGHT;
}

/** Estimated number of lines `text` wraps to at `fontSize` in a box `width` wide. */
export function estimateLines(
  text: string,
  fontSize: number,
  width: number,
  charWidth = CHAR_WIDTH,
): number {
  const perLine = Math.max(1, Math.floor(width / (fontSize * charWidth)));
  let lines = 0;
  for (const paragraph of text.split('\n')) {
    let used = 0;
    lines += 1;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const len = word.length;
      if (used === 0) {
        // A word longer than a line wraps by itself (break-word).
        lines += Math.ceil(len / perLine) - 1;
        used = len % perLine || perLine;
      } else if (used + 1 + len <= perLine) {
        used += 1 + len;
      } else {
        lines += Math.ceil(len / perLine);
        used = len % perLine || perLine;
      }
    }
  }
  return lines;
}

export interface FitTextOptions {
  text: string;
  /** Width of the text box (pt). */
  width: number;
  /** The theme's size for this text (already includes the member text scale). */
  base: number;
  /** Smallest size allowed (readability floor, also includes the text scale). */
  min: number;
  /** Lines the text may take before it shrinks. */
  maxLines: number;
  /** Measured shrink steps (0 = none): each caps the size ~8% lower, never below `min`. */
  level?: number;
  /** OS font scale (`useWindowDimensions().fontScale`, capped like `Text`); widens glyphs. */
  fontScale?: number;
}

/**
 * Font size for a question or quote: the theme size, shrunk 1 pt at a time until the text fits
 * `maxLines` (estimated), each fit level capping it a step lower, never below `min` (nor above
 * `base`). Returns the size before the OS font scale (`Text` applies that itself).
 */
export function fitFontSize({
  text,
  width,
  base,
  min,
  maxLines,
  level = 0,
  fontScale = 1,
}: FitTextOptions): number {
  const floor = Math.min(min, base);
  const cap = Math.max(floor, Math.round(base * (1 - 0.08 * Math.max(0, level))));
  const os = Math.max(1, fontScale);
  for (let size = cap; size > floor; size -= 1) {
    if (estimateLines(text, size * os, width) <= maxLines) return size;
  }
  return floor;
}

/** Line height for a fitted size, keeping the theme's ratio. */
export function scaledLineHeight(size: number, base: { size: number; lineHeight: number }): number {
  return Math.round((size * base.lineHeight) / base.size);
}

export interface TwoColumnOptions {
  texts: readonly string[];
  /** Width of the whole answer list (pt). */
  width: number;
  /** Answer text size (pt, before the OS font scale). */
  fontSize: number;
  /** Width a button spends on things other than its text (padding, letter bubble, gaps). */
  chrome: number;
  /** Gap between the two columns. */
  gap: number;
  compact: boolean;
  level?: number;
  fontScale?: number;
}

/**
 * Two answer columns when every answer is short: an even number of answers (4 or 6, as 2 makes
 * no difference and odd counts leave a hole), only on compact screens, each answer fitting one
 * line in a column — or two lines once the play screen measured an overflow (level ≥ 2).
 */
export function twoColumnAnswers({
  texts,
  width,
  fontSize,
  chrome,
  gap,
  compact,
  level = 0,
  fontScale = 1,
}: TwoColumnOptions): boolean {
  if (!compact || texts.length < 4 || texts.length % 2 !== 0) return false;
  const column = (width - gap) / 2 - chrome;
  if (column <= 0) return false;
  const maxLines = level >= 2 ? 2 : 1;
  const size = fontSize * Math.max(1, fontScale);
  return texts.every((text) => estimateLines(text, size, column) <= maxLines);
}

/** Min height of an answer button: the theme's roomy size, or just the touch target when tight. */
export function answerMinHeight(touchTarget: number, compact: boolean): number {
  return compact ? Math.max(MIN_TOUCH, touchTarget) : touchTarget + 10;
}

/**
 * Measured correction: one more shrink step while the laid-out content is taller than the
 * scroll viewport (and steps remain). Never steps back, so it cannot oscillate; the caller
 * resets to 0 when the item, window size or text scale changes.
 */
export function nextFitLevel(level: number, contentHeight: number, viewportHeight: number): number {
  if (viewportHeight <= 0 || contentHeight <= viewportHeight + 1) return level;
  return Math.min(MAX_FIT_LEVEL, level + 1);
}

/** Spacing key for the question card's padding: roomy, tighter on small phones, tight at level 2+. */
export function cardPaddingFor(compact: boolean, level = 0): 'lg' | 'md' | 'sm' {
  if (!compact) return 'lg';
  return level >= 2 ? 'sm' : 'md';
}
