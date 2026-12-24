/**
 * Like video subtitles, the same in every theme and scheme: near-white letters with a dark
 * outline, so they read on light and dark parts of any picture.
 */
export const SUBTITLE_FILL = '#FFFFFF';
export const SUBTITLE_OUTLINE = '#0E0E16';

/**
 * Coloured outlines for lesson subtitles (one per lesson, `subtitleOutlineFor`): deep, saturated
 * colours that keep white letters readable — each at least 7:1 against white (WCAG AAA; checked
 * by the subtitles test).
 */
export const SUBTITLE_OUTLINE_PALETTE = [
  '#1B2A6B', // deep navy        13.2:1
  '#4B1D8F', // royal purple     11.2:1
  '#0B5560', // dark teal         8.5:1
  '#1E5631', // forest green      8.6:1
  '#7A1631', // deep maroon      10.6:1
  '#5C1F57', // dark plum        11.7:1
  '#2E2A8A', // indigo           11.6:1
  '#8A2D0B', // deep rust         8.5:1
] as const;
