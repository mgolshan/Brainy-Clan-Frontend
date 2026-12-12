import type { SpotDifferencePayload } from '@/api/types';
import { changeCircle } from '@/challenges/spot/logic';

/**
 * Pure layout for spot the difference: both pictures side by side or stacked when they fit the
 * space at a size where every difference is still a comfortable tap target, otherwise one
 * picture at a time (as big as the space allows) with a control to flip between them. Taps are
 * mapped back to the tapped picture's own coordinates in every mode.
 */

/** Smallest diameter (pt) a difference's hit circle may have on screen. */
export const MIN_SPOT_TAP = 36;

export type SpotMode = 'row' | 'column' | 'single';

export interface SpotLayout {
  mode: SpotMode;
  /** One picture's size (pt). */
  width: number;
  height: number;
}

/**
 * Narrowest picture (pt) at which the smallest difference's hit circle is `minTap` across.
 * Hit circles are in picture-width units, so this is `minTap / (2 × smallest radius)`.
 */
export function minPictureWidth(payload: SpotDifferencePayload, minTap = MIN_SPOT_TAP): number {
  let r = Infinity;
  for (const change of payload.changes) {
    const circle = changeCircle(change, payload.objects);
    if (circle && circle.r < r) r = circle.r;
  }
  return Number.isFinite(r) && r > 0 ? Math.ceil(minTap / (2 * r)) : 0;
}

/**
 * Picks the arrangement giving the biggest pictures in `width` × `height` (row or column); when
 * even the best one is narrower than `minWidth`, a single picture at a time. `height` ≤ 0 means
 * unknown: the width decides alone (row when two pictures of `minWidth` fit, else column).
 * `singleChrome` is the height the flip control takes in single mode.
 */
export function spotLayout({
  width,
  height,
  aspect,
  gap,
  minWidth,
  singleChrome = 0,
}: {
  width: number;
  height: number;
  aspect: number;
  gap: number;
  minWidth: number;
  singleChrome?: number;
}): SpotLayout {
  if (width <= 0 || aspect <= 0) return { mode: 'column', width: 0, height: 0 };
  const size = (w: number, mode: SpotMode): SpotLayout => {
    const pw = Math.max(0, Math.floor(w));
    return { mode, width: pw, height: Math.round(pw / aspect) };
  };
  const rowW = Math.floor((width - gap) / 2);
  if (height <= 0) {
    return rowW >= Math.max(minWidth, 240) ? size(rowW, 'row') : size(width, 'column');
  }
  const row = Math.min(rowW, height * aspect);
  const column = Math.min(width, ((height - gap) / 2) * aspect);
  const best = row >= column ? size(row, 'row') : size(column, 'column');
  if (best.width >= minWidth) return best;
  return size(Math.min(width, Math.max(0, height - singleChrome) * aspect), 'single');
}

/**
 * Which picture a point on the pictures area falls in, and the point inside that picture:
 * side by side, stacked, or (single mode) the picture currently `shown`. Null for the gap or
 * outside the pictures.
 */
export function locateTap(
  px: number,
  py: number,
  layout: SpotLayout,
  gap: number,
  shown: 0 | 1 = 0,
): { side: 0 | 1; x: number; y: number } | null {
  const { width, height, mode } = layout;
  if (px < 0 || py < 0) return null;
  if (mode === 'single') {
    return px <= width && py <= height ? { side: shown, x: px, y: py } : null;
  }
  const stacked = mode === 'column';
  const along = stacked ? py : px;
  const across = stacked ? px : py;
  const extent = stacked ? height : width;
  if (across > (stacked ? width : height)) return null;
  if (along <= extent) return { side: 0, x: px, y: py };
  const offset = extent + gap;
  if (along >= offset && along <= offset + extent) {
    return stacked ? { side: 1, x: px, y: py - offset } : { side: 1, x: px - offset, y: py };
  }
  return null;
}
