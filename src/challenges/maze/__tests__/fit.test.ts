import { fitBoard } from '@/challenges/board';
import { MAZE_MIN_CELL, arrowRowKey, panOffset } from '@/challenges/maze/fit';

describe('panOffset', () => {
  it('is 0 when the board fits', () => {
    expect(panOffset(300, 280, 200)).toBe(0);
  });

  it('centres the walker and clamps at both edges', () => {
    expect(panOffset(200, 600, 50)).toBe(0);
    expect(panOffset(200, 600, 300)).toBe(200);
    expect(panOffset(200, 600, 590)).toBe(400);
  });
});

describe('arrowRowKey', () => {
  it('uses the touch target when there is room', () => {
    expect(arrowRowKey(343, 48, 8)).toBe(48);
  });

  it('never goes below the floor', () => {
    expect(arrowRowKey(120, 48, 8)).toBe(40);
  });
});

describe('maze sizing with fitBoard and the maze floor', () => {
  const maze = (available: number, rows: number) =>
    fitBoard({
      available,
      width: 343,
      cols: rows,
      rows,
      extraWidth: 8,
      extraHeight: 8,
      reserved: 120,
      pad: { full: 150, compact: 48 },
      minCell: MAZE_MIN_CELL,
      maxCell: 62,
    });

  it('folds the arrow pad so a 16×16 maze fits an iPhone SE', () => {
    const fit = maze(540, 16);
    expect(fit.padMode).toBe('compact');
    expect(fit.cell).toBeGreaterThanOrEqual(MAZE_MIN_CELL);
    expect(fit.fits).toBe(true);
  });

  it('pans at the floor when the height is tiny (very large text)', () => {
    const fit = maze(330, 16);
    expect(fit.cell).toBe(MAZE_MIN_CELL);
    expect(fit.scrollY).toBe(true);
  });
});
