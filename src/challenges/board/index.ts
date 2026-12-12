export {
  BoardGameLayout,
  BoardHeader,
  BoardViewport,
  PinnedActionBar,
  useBoardFrame,
  type BoardFrame,
  type BoardGameLayoutProps,
} from '@/challenges/board/BoardGameLayout';
export {
  CollapsiblePad,
  foldedBarHeight,
  type CollapsiblePadProps,
} from '@/challenges/board/CollapsiblePad';
export { HowToPlay, useSeenHints, type HowToStep } from '@/challenges/board/HowToPlaySheet';
export {
  MIN_TAP_CELL,
  MIN_VIEWPORT_CELLS,
  NO_SCROLL,
  challengeBudget,
  fitBoard,
  padHeight,
  reservedHeight,
  settleBudget,
  type BoardFit,
  type BoardFitOptions,
  type PadMode,
} from '@/challenges/board/layout';
