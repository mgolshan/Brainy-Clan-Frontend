import {
  MIN_TAP_CELL,
  MIN_VIEWPORT_CELLS,
  challengeBudget,
  fitBoard,
  padHeight,
  reservedHeight,
  settleBudget,
} from '@/challenges/board/layout';

describe('padHeight', () => {
  it('stacks rows with gaps', () => {
    expect(padHeight(0, 50, 6)).toBe(0);
    expect(padHeight(1, 50, 6)).toBe(50);
    expect(padHeight(2, 50, 6)).toBe(106);
  });
});

describe('fitBoard', () => {
  const base = {
    width: 340,
    cols: 9,
    rows: 9,
    extraWidth: 4,
    extraHeight: 4,
    reserved: 150,
    pad: { full: 106, compact: 44 },
    minCell: MIN_TAP_CELL,
    maxCell: 66,
  };

  it('sizes by width only while the height is unknown', () => {
    const fit = fitBoard({ ...base, available: 0 });
    expect(fit.cell).toBe(37); // floor(336 / 9)
    expect(fit.padMode).toBe('full');
    expect(fit.fits).toBe(false);
    expect(fit.scrollY).toBe(false);
  });

  it('keeps the full pad when the board keeps its width-based size', () => {
    const fit = fitBoard({ ...base, available: 700 });
    expect(fit).toMatchObject({ cell: 37, padMode: 'full', fits: true, scrollY: false });
    expect(fit.boardWidth).toBe(37 * 9 + 4);
  });

  it('folds the pad to compact before shrinking the board below the width size', () => {
    // full: (560 - 150 - 106 - 4) / 9 = 33 < 37; compact: (560 - 150 - 44 - 4) / 9 = 40 → 37.
    const fit = fitBoard({ ...base, available: 560 });
    expect(fit).toMatchObject({ cell: 37, padMode: 'compact', fits: true });
  });

  it('shrinks the cells down to the floor with the compact pad', () => {
    // compact: (530 - 150 - 44 - 4) / 9 = 36.8 → 36.
    const fit = fitBoard({ ...base, available: 530 });
    expect(fit).toMatchObject({ cell: 36, padMode: 'compact', fits: true });
  });

  it('scrolls the board inside the remaining height when even the floor does not fit', () => {
    const fit = fitBoard({ ...base, available: 450 });
    expect(fit.cell).toBe(MIN_TAP_CELL);
    expect(fit.padMode).toBe('compact');
    expect(fit.scrollY).toBe(true);
    expect(fit.viewportHeight).toBe(450 - 150 - 44 - 4);
    expect(fit.fits).toBe(false);
  });

  it('shows the whole board (page scrolls) instead of a slit of a viewport', () => {
    // Room (250 - 150 - 44 - 4 = 52) is below MIN_VIEWPORT_CELLS cells.
    expect(250 - 150 - 44 - 4).toBeLessThan(MIN_VIEWPORT_CELLS * MIN_TAP_CELL);
    const fit = fitBoard({ ...base, available: 250 });
    expect(fit).toMatchObject({ cell: MIN_TAP_CELL, scrollY: false, fits: false });
    expect(fit.viewportHeight).toBe(fit.boardHeight);
  });

  it('caps small boards at maxCell', () => {
    const fit = fitBoard({ ...base, cols: 4, rows: 4, available: 900 });
    expect(fit.cell).toBe(66);
  });

  it('keeps the full pad while the board still gets preferCell', () => {
    // full: (420 - 150 - 106 - 4) / 4 = 40 → 40 ≥ preferCell 40 (byWidth 66).
    const fit = fitBoard({ ...base, cols: 4, rows: 4, available: 420, preferCell: 40 });
    expect(fit).toMatchObject({ cell: 40, padMode: 'full' });
    const strict = fitBoard({ ...base, cols: 4, rows: 4, available: 420 });
    expect(strict.padMode).toBe('compact');
  });

  it('never goes below the floor for wide boards: they scroll sideways', () => {
    const fit = fitBoard({ ...base, cols: 15, rows: 15, available: 2000 });
    expect(fit.cell).toBe(MIN_TAP_CELL);
    expect(fit.scrollX).toBe(true);
    expect(fit.fits).toBe(false);
  });

  it('works without a pad', () => {
    const fit = fitBoard({ ...base, pad: undefined, available: 500 });
    // (500 - 150 - 4) / 9 = 38.4 → min(37, 38) = 37
    expect(fit).toMatchObject({ cell: 37, padMode: 'full', fits: true });
  });
});

describe('challengeBudget', () => {
  it('takes the overflow off the challenge height', () => {
    expect(challengeBudget(700, 900, 600)).toBe(400);
  });

  it('adds the free space below the content (spacer)', () => {
    // Content fits (the container stretches to the viewport): challenge 300 + free 150.
    expect(challengeBudget(700, 700, 300, 150)).toBe(450);
  });

  it('is the challenge height when its card stretches (no spacer, no overflow)', () => {
    expect(challengeBudget(700, 700, 520)).toBe(520);
  });

  it('is 0 until measured', () => {
    expect(challengeBudget(0, 900, 600)).toBe(0);
    expect(challengeBudget(700, 0, 600)).toBe(0);
    expect(challengeBudget(700, 900, 0)).toBe(0);
  });
});

describe('settleBudget', () => {
  it('ignores jitter and unknown values', () => {
    expect(settleBudget(500, 501)).toBe(500);
    expect(settleBudget(500, 0)).toBe(500);
    expect(settleBudget(500, 520)).toBe(520);
    expect(settleBudget(0, 480)).toBe(480);
  });
});

describe('reservedHeight', () => {
  it('is the layout minus the board area and the pad', () => {
    expect(reservedHeight(600, 380, 90)).toBe(130);
    expect(reservedHeight(0, 380, 90)).toBe(0);
    expect(reservedHeight(100, 380, 90)).toBe(0);
  });
});
