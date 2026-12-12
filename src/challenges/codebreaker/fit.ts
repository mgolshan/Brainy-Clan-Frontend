/**
 * Pure sizing for Code Breaker on small phones: the friend palette in as few rows as possible
 * (never below the touch floor), and the height the guess history may take before it scrolls
 * inside its own area.
 */

/** Smallest palette key / guess spot on small phones (the 36 pt tap floor). */
export const MIN_PEG_TAP = 36;

/**
 * Keys per row and key size for `count` palette keys in `width`: the fewest rows whose keys are
 * at least `minSize`, rows balanced (8 → 4 + 4, not 6 + 2), keys capped at `maxSize`.
 */
export function paletteLayout({
  width,
  count,
  gap,
  minSize,
  maxSize,
}: {
  width: number;
  count: number;
  gap: number;
  minSize: number;
  maxSize: number;
}): { perRow: number; size: number } {
  if (width <= 0 || count <= 0) return { perRow: Math.max(1, count), size: 0 };
  for (let rows = 1; rows <= count; rows++) {
    const perRow = Math.ceil(count / rows);
    const size = Math.floor((width - gap * (perRow - 1)) / perRow);
    if (size >= minSize) return { perRow, size: Math.min(size, maxSize) };
  }
  return { perRow: 1, size: Math.min(maxSize, Math.floor(width)) };
}

/**
 * Height of the scrolling guess history: what is left of `available` after the pinned input,
 * at least `minRows` rows (so the latest guess and the one before it stay readable), never more
 * than the rows actually need. `available` ≤ 0 (unknown) = no cap.
 */
export function historyMaxHeight({
  available,
  rowHeight,
  rowGap,
  guesses,
  minRows = 2,
}: {
  available: number;
  rowHeight: number;
  rowGap: number;
  guesses: number;
  minRows?: number;
}): number | undefined {
  if (available <= 0 || guesses <= 0) return undefined;
  const need = guesses * rowHeight + (guesses - 1) * rowGap;
  const floor = Math.min(need, minRows * rowHeight + (minRows - 1) * rowGap);
  return Math.max(floor, Math.min(need, Math.floor(available)));
}
