# Board game layout (`@/challenges/board`)

Shared pieces that make board / brain games fit a small phone in portrait (iPhone 14: 390×763
usable, iPhone SE: 375×647) **without page scrolling**, cells never below the 36 pt tap floor, and
nothing cut (very large accessibility text still scrolls the page as a last resort).

## How the height gets to the game

`usePlayScreenFit` (play screen + `/dev/play`) measures the scroll viewport, the scroll content and
the challenge wrapper, and puts the height the challenge may use into `usePlayFit().available`
(`challengeBudget` = viewport − (content − challenge)). 0 = unknown (first frame, dev galleries):
size by width only, as before. Measured in the question phase only (frozen during feedback).

## API

```tsx
import {
  BoardGameLayout, BoardHeader, BoardViewport, CollapsiblePad, HowToPlay, PinnedActionBar,
  fitBoard, padHeight, foldedBarHeight, useBoardFrame, MIN_TAP_CELL,
} from '@/challenges/board';

const frame = useBoardFrame(); // { width, available, reserved, gap, compact }
const keyH = theme.touchTarget;
const fit = fitBoard({
  available: frame.available,
  width: frame.width,
  cols, rows,                       // cell units (fractions allowed)
  extraWidth: 4, extraHeight: 4,    // borders / gaps / clue bands that don't scale
  reserved: frame.reserved,         // measured: header + status + actions + all gaps
  pad: { full: padHeight(2, keyH, gap), compact: padHeight(1, keyH, gap) },
  minCell: MIN_TAP_CELL,            // 36
  maxCell: theme.touchTarget * 1.5,
});
// fit: { cell, padMode: 'full' | 'compact', boardWidth, boardHeight, viewportHeight,
//        scrollX, scrollY, fits }

return (
  <BoardGameLayout
    frame={frame}
    nativeID={CHALLENGE_ROOT_ID}
    header={<BoardHeader title=… caption=… right={<HowToPlay game="maze" steps={…} hidden={!!result} />} />}
    board={<BoardViewport fit={fit}>{grid sized with fit.cell}</BoardViewport>}
    input={
      <CollapsiblePad folded={fit.padMode === 'compact'} compactContent={oneRow} label={t(…)}>
        {fullPad}
      </CollapsiblePad>
    }
    status={<Text variant="caption">…</Text>}
    actions={<PinnedActionBar><Button … style={{ flex: 1 }} /></PinnedActionBar>}
  />
);
```

- **`fitBoard`** (pure, tested): preference order — full pad at the width-based cell (or at least
  `preferCell`) → compact pad with the largest cell ≥ `minCell` that fits → compact pad, `minCell`
  cells, board scrolls in a viewport of the remaining height (if that is at least
  `MIN_VIEWPORT_CELLS` cells; below that — very large text — the whole board shows and the page
  scrolls, never two nested scrolls). Boards too wide for `minCell` cells
  scroll sideways (`scrollX`).
- **`useBoardFrame` + `BoardGameLayout`**: column of header / board / input / status / actions.
  Register the game with `fills: true` in `src/challenges/registry.ts`: during the question the
  play screen's card then stretches to the screen height, the layout grows into it and the board
  area takes the slack (board centered), so the action bar sits at the bottom of the screen,
  right above the safe area. It measures
  itself: `reserved = layout − board area − input` (so all gaps are included). The pad height
  you pass to `fitBoard` is your own estimate (use `padHeight` / `foldedBarHeight`).
- **`BoardViewport`**: renders the board as is, or inside a vertical (and horizontal) ScrollView
  of `fit.viewportHeight` when `scrollY` / `scrollX`.
- **`CollapsiblePad`**: `folded` → `compactContent` if given (e.g. one row of digits), otherwise
  a slim bar (`foldedBarHeight` tall) the player can tap to open the full pad (their choice; the
  page may then scroll). Unfolds again when `folded` turns false.
- **`BoardHeader`** (`title`, `caption`, `captionTone`, `right`): title + caption on the left,
  a slot on the right for the `HowToPlay` chip.
- **`PinnedActionBar`**: one row of buttons (give them `style={{ flex: 1 }}`).
- **`HowToPlay`** (`game`, `steps`, `hidden`): a small chip (32 pt, 44 pt hit area) that opens
  the steps in a bottom sheet. First time on the device the sheet opens by itself; dismissing
  marks the game seen (same `brainyclan.seen-hints` store as before, so returning players keep
  their state). `@/challenges/HowToPlay` re-exports it. Put the chip in the header row (no
  more ~290 pt inline card).

Use `fit.compact` / `frame.compact` (usable height < 800 pt) for tighter headers: e.g. hide the
rules caption on compact screens when the How-to chip covers it, use `Button size="md"`.
