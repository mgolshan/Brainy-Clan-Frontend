import { MIN_PEG_TAP, historyMaxHeight, paletteLayout } from '@/challenges/codebreaker/fit';

describe('paletteLayout', () => {
  it('puts every friend on one row when they stay tappable', () => {
    expect(paletteLayout({ width: 343, count: 6, gap: 6, minSize: 40, maxSize: 56 })).toEqual({
      perRow: 6,
      size: 52,
    });
  });

  it('balances two rows when one row would be too small', () => {
    // 8 keys: (343 - 7 × 8) / 8 = 35 < 40 → 4 + 4.
    expect(paletteLayout({ width: 343, count: 8, gap: 8, minSize: 40, maxSize: 56 })).toEqual({
      perRow: 4,
      size: 56,
    });
  });

  it('never goes below the touch floor', () => {
    const { size } = paletteLayout({
      width: 300,
      count: 8,
      gap: 8,
      minSize: MIN_PEG_TAP,
      maxSize: 80,
    });
    expect(size).toBeGreaterThanOrEqual(MIN_PEG_TAP);
  });

  it('handles an unmeasured width', () => {
    expect(paletteLayout({ width: 0, count: 4, gap: 8, minSize: 40, maxSize: 56 }).size).toBe(0);
  });
});

describe('historyMaxHeight', () => {
  it('is uncapped while the space is unknown or there is no guess', () => {
    expect(historyMaxHeight({ available: 0, rowHeight: 40, rowGap: 4, guesses: 3 })).toBe(
      undefined,
    );
    expect(historyMaxHeight({ available: 300, rowHeight: 40, rowGap: 4, guesses: 0 })).toBe(
      undefined,
    );
  });

  it('takes only what the rows need when they fit', () => {
    expect(historyMaxHeight({ available: 300, rowHeight: 40, rowGap: 4, guesses: 3 })).toBe(128);
  });

  it('caps at the space left (the history then scrolls)', () => {
    expect(historyMaxHeight({ available: 150, rowHeight: 40, rowGap: 4, guesses: 8 })).toBe(150);
  });

  it('keeps at least two rows visible', () => {
    expect(historyMaxHeight({ available: 20, rowHeight: 40, rowGap: 4, guesses: 8 })).toBe(84);
    expect(historyMaxHeight({ available: 20, rowHeight: 40, rowGap: 4, guesses: 1 })).toBe(40);
  });
});
