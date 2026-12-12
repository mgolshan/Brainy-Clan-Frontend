/**
 * Pure sizing helpers for the maze board on small phones. The cell size and pad mode come from
 * the shared `fitBoard` (`@/challenges/board`) with `MAZE_MIN_CELL` as the floor: maze cells are
 * swiped or drawn across rather than tapped one by one (the arrow pad is the tap way to play),
 * so they may go below the 36 pt tap floor. When even that floor does not fit, the board pans
 * inside its viewport and follows the walker (`panOffset`) instead of scrolling by hand, which
 * would fight the swipe gestures.
 */

/** Smallest cell the board is drawn at (still visible and swipeable); below that it pans. */
export const MAZE_MIN_CELL = 18;

/**
 * Pan offset of a board along one axis: the walker's centre in the middle of the viewport,
 * clamped so the board never leaves a gap at its edges (0 when it fits).
 */
export function panOffset(viewport: number, board: number, center: number): number {
  if (board <= viewport) return 0;
  return Math.round(Math.min(board - viewport, Math.max(0, center - viewport / 2)));
}

/** Size of the compact arrow row: four keys in one row, each at least `minKey` (pt). */
export function arrowRowKey(width: number, touchTarget: number, gap: number, minKey = 40): number {
  const byWidth = Math.floor((width - gap * 3) / 4);
  return Math.max(minKey, Math.min(touchTarget, byWidth));
}
