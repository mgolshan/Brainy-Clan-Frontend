/**
 * Pure sizing logic for board / brain games on small phones (portrait): how big a board cell may
 * be so the whole game (header, board, input pad, pinned Check button) fits the height the play
 * screen gives the challenge, whether the input pad must fold to its compact form, and when the
 * board has to scroll inside its own viewport instead (cells never go below the tap-target floor).
 *
 * The play screen measures that height (`available`, see `challengeBudget`) and passes it down
 * through `PlayFitProvider`; 0 means "unknown" (dev galleries, first frame): then the board is
 * sized by the width only, like before.
 */

/** Smallest board cell that is still tapped (pt): below this the board scrolls instead. */
export const MIN_TAP_CELL = 36;

/** A board viewport shorter than this many minimum cells is not used: the page scrolls instead. */
export const MIN_VIEWPORT_CELLS = 3;

export type PadMode = 'full' | 'compact';

export interface BoardFitOptions {
  /** Height the whole challenge may use (pt); 0 = unknown (size by width only). */
  available: number;
  /** Width of the challenge (pt). */
  width: number;
  /** Board size in cell units (may be fractional, e.g. Cross Math's thin operator tracks). */
  cols: number;
  rows: number;
  /** Board pixels that do not scale with the cell (borders, gaps, clue bands), per axis. */
  extraWidth?: number;
  extraHeight?: number;
  /**
   * Height of everything except the board and the input pad: header, status line, action bar
   * and the gaps between the parts (measured by `BoardGameLayout`).
   */
  reserved: number;
  /** Input pad height in each mode (0 / omitted = no pad). `compact` defaults to `full`. */
  pad?: { full: number; compact?: number };
  /** Smallest cell (tap-target floor, `MIN_TAP_CELL` for tapped cells). */
  minCell: number;
  /** Largest cell (so a 4×4 doesn't get huge). */
  maxCell: number;
  /**
   * Keep the full pad only while the board still gets at least this cell size (default: the
   * width-based size, i.e. the full pad never shrinks the board).
   */
  preferCell?: number;
}

export interface BoardFit {
  /** Cell size (pt, integer). */
  cell: number;
  padMode: PadMode;
  /** Natural board size at `cell`. */
  boardWidth: number;
  boardHeight: number;
  /** Height of the board viewport: `boardHeight`, or less when the board scrolls inside it. */
  viewportHeight: number;
  /** The board is taller than its viewport (it scrolls vertically inside it). */
  scrollY: boolean;
  /** The board is wider than the challenge (it scrolls horizontally inside its viewport). */
  scrollX: boolean;
  /** Everything fits `available` (false when unknown or when the board scrolls). */
  fits: boolean;
}

/** A board shown as is (height unknown): no inner scrolling. */
export const NO_SCROLL: BoardFit = {
  cell: 0,
  padMode: 'full',
  boardWidth: 0,
  boardHeight: 0,
  viewportHeight: 0,
  scrollX: false,
  scrollY: false,
  fits: false,
};

/** Height a pad of `rows` key rows takes (keys `keyHeight` tall, `gap` between rows). */
export function padHeight(rows: number, keyHeight: number, gap: number): number {
  if (rows <= 0) return 0;
  return rows * keyHeight + (rows - 1) * gap;
}

/**
 * Cell size + pad mode for a grid board. Order of preference:
 * 1. the full pad and the width-based cell (or at least `preferCell`);
 * 2. the compact pad and the largest cell that fits the height (≥ `minCell`);
 * 3. the compact pad, `minCell` cells and a board that scrolls inside a viewport that takes the
 *    remaining height — if that is at least `MIN_VIEWPORT_CELLS` cells tall; below that (very
 *    large text) the whole board shows and the page scrolls.
 */
export function fitBoard({
  available,
  width,
  cols,
  rows,
  extraWidth = 0,
  extraHeight = 0,
  reserved,
  pad,
  minCell,
  maxCell,
  preferCell,
}: BoardFitOptions): BoardFit {
  // Width-based cell, never below the floor (a board too wide for that scrolls sideways).
  const byWidth = Math.max(
    minCell,
    Math.floor(Math.min(maxCell, (width - extraWidth) / Math.max(1, cols))),
  );
  const make = (cell: number, padMode: PadMode, viewport?: number): BoardFit => {
    const boardWidth = Math.round(cell * cols + extraWidth);
    const boardHeight = Math.round(cell * rows + extraHeight);
    const viewportHeight = Math.min(boardHeight, viewport ?? boardHeight);
    return {
      cell,
      padMode,
      boardWidth,
      boardHeight,
      viewportHeight,
      scrollY: viewportHeight < boardHeight,
      scrollX: boardWidth > width + 0.5,
      fits: available > 0 && viewportHeight >= boardHeight && boardWidth <= width + 0.5,
    };
  };

  // Unknown height: width only (never below the floor: wide boards then scroll sideways).
  if (available <= 0) return { ...make(byWidth, 'full'), fits: false };

  const full = pad?.full ?? 0;
  const compact = pad?.compact ?? full;
  const roomFor = (padH: number) => available - reserved - padH - extraHeight;
  const cellFor = (padH: number) =>
    Math.min(byWidth, Math.floor(roomFor(padH) / Math.max(1, rows)));

  const want = Math.min(byWidth, Math.max(minCell, preferCell ?? byWidth));
  const withFull = cellFor(full);
  if (withFull >= want) return make(withFull, 'full');

  const withCompact = cellFor(compact);
  if (withCompact >= minCell) return make(withCompact, 'compact');

  // Too tall even at the floor: the board scrolls inside the remaining height — unless that
  // would leave only a slit (very large text): then the whole board shows and the page scrolls
  // (one scroll, not two nested ones).
  const room = Math.floor(roomFor(compact));
  if (room < MIN_VIEWPORT_CELLS * minCell) return { ...make(minCell, 'compact'), fits: false };
  return { ...make(minCell, 'compact', room), fits: false };
}

/**
 * Height the challenge may use so the play screen does not scroll, from one layout pass: the
 * challenge's own height, plus the free space below the content (`slack`, a growing spacer at
 * the end of the page; 0 when the challenge's card stretches itself), minus how much the scroll
 * content overflows the viewport. Independent of the board's current size, so shrinking the
 * board never shrinks the budget. Returns 0 when not measured yet.
 */
export function challengeBudget(
  viewport: number,
  content: number,
  challenge: number,
  slack = 0,
): number {
  if (viewport <= 0 || content <= 0 || challenge <= 0) return 0;
  return Math.max(0, Math.floor(challenge + Math.max(0, slack) - Math.max(0, content - viewport)));
}

/** Only accept a new budget when it moved by more than `tolerance` pt (no 1-pt jitter loops). */
export function settleBudget(previous: number, next: number, tolerance = 2): number {
  if (next <= 0) return previous;
  return Math.abs(next - previous) > tolerance ? next : previous;
}

/**
 * Height of a board game's fixed parts (header, status, actions and all gaps): the measured
 * layout height minus the board area and the input pad. 0 when not measured yet.
 */
export function reservedHeight(root: number, board: number, input: number): number {
  if (root <= 0) return 0;
  return Math.max(0, root - board - input);
}
