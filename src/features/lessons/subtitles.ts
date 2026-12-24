/**
 * Size of the lesson player's subtitles (pure, so it is tested without rendering).
 *
 * Subtitles are drawn over the bottom of the picture like video subtitles: at most
 * `SUBTITLE_MAX_LINES` lines and a bit under half the picture's height. A long caption first
 * steps the font down; at the smallest size it simply wraps onto more lines — it is never cut.
 */

import { SUBTITLE_OUTLINE_PALETTE } from '@/ui/subtitleColors';

export const SUBTITLE_MAX_LINES = 3;
/** Share of the picture's height the subtitles may cover before the font steps down. */
export const SUBTITLE_MAX_HEIGHT_SHARE = 0.42;
/** Average advance of an Andika Bold character, in ems (a slightly generous estimate). */
const CHAR_EM = 0.55;
const LINE_HEIGHT = 1.25;
const STEP = 0.9;

export interface SubtitleLayout {
  fontSize: number;
  lineHeight: number;
  /** Width of the dark outline around the letters. */
  outline: number;
  /** Side and bottom padding inside the picture. */
  padX: number;
  padBottom: number;
  /** Estimated line count at this size (≤ SUBTITLE_MAX_LINES unless the text is very long). */
  lines: number;
}

/** Greedy word wrap with an average character width: how many lines `text` needs. */
export function estimateLines(text: string, charsPerLine: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const max = Math.max(1, Math.floor(charsPerLine));
  let lines = 1;
  let used = 0;
  for (const word of words) {
    const len = word.length;
    if (used === 0) {
      lines += Math.ceil(len / max) - 1;
      used = len % max || max;
    } else if (used + 1 + len <= max) {
      used += 1 + len;
    } else {
      lines += Math.ceil(len / max);
      used = len % max || max;
    }
  }
  return lines;
}

/**
 * Font size, outline and padding for `text` on a picture `width` × `height` (dp). `textScale` is
 * the member's text scale times the OS font scale; it is kept within reason (0.9–1.35) so the
 * subtitles stay inside the picture.
 */
export function subtitleLayout(
  width: number,
  height: number,
  text: string,
  textScale = 1,
): SubtitleLayout {
  const w = Math.max(200, width);
  const h = Math.max(110, height);
  const padX = Math.round(Math.max(10, w * 0.04));
  const padBottom = Math.round(Math.max(8, h * 0.05));
  const scale = Math.min(1.35, Math.max(0.9, textScale));
  const base = Math.min(30, Math.max(16, w / 21)) * scale;
  const min = Math.max(12, base * 0.6);
  const room = w - padX * 2;
  const maxHeight = h * SUBTITLE_MAX_HEIGHT_SHARE;

  let size = base;
  let lines = estimateLines(text, room / (size * CHAR_EM));
  while (size > min && (lines > SUBTITLE_MAX_LINES || lines * size * LINE_HEIGHT > maxHeight)) {
    size = Math.max(min, size * STEP);
    lines = estimateLines(text, room / (size * CHAR_EM));
  }
  const fontSize = Math.round(size);
  return {
    fontSize,
    lineHeight: Math.round(fontSize * LINE_HEIGHT),
    outline: Math.min(4, Math.max(2, Math.round(fontSize * 0.12))),
    padX,
    padBottom,
    lines,
  };
}

/**
 * The subtitle outline colour of a lesson: picked from `SUBTITLE_OUTLINE_PALETTE` by the lesson
 * id, so it looks random from lesson to lesson but never changes within one (no flicker between
 * scenes). Stepping by 3 (coprime with the palette size) shuffles the order and still gives
 * neighbouring ids different colours.
 */
export function subtitleOutlineFor(lessonId: number): string {
  const n = SUBTITLE_OUTLINE_PALETTE.length;
  const id = Number.isFinite(lessonId) ? Math.abs(Math.trunc(lessonId)) : 0;
  return SUBTITLE_OUTLINE_PALETTE[(id * 3) % n];
}
