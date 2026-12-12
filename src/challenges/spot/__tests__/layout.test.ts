import type { SpotDifferencePayload } from '@/api/types';
import { hitTest, normalizeTap } from '@/challenges/spot/logic';
import { MIN_SPOT_TAP, locateTap, minPictureWidth, spotLayout } from '@/challenges/spot/layout';

const PAYLOAD: SpotDifferencePayload = {
  aspect: 1.25,
  objects: [
    { id: 'o1', kind: 'tree', x: 0.2, y: 0.4, size: 0.2, color: 'green', flip: false },
    { id: 'o2', kind: 'ball', x: 0.8, y: 0.6, size: 0.06, color: 'red', flip: false },
  ],
  changes: [
    { id: 'd1', object_id: 'o1', change: 'color', value: 'blue' },
    { id: 'd2', object_id: 'o2', change: 'missing', value: null },
  ],
  max_misses: 5,
};

describe('minPictureWidth', () => {
  it('makes the smallest hit circle a comfortable tap', () => {
    // Ball: radius max(0.06 × 0.75, 0.06) = 0.06 → 36 / 0.12 = 300.
    expect(minPictureWidth(PAYLOAD)).toBe(300);
    expect(minPictureWidth(PAYLOAD, 24)).toBe(200);
    expect(MIN_SPOT_TAP).toBe(36);
  });
});

describe('spotLayout', () => {
  const base = { aspect: 1.25, gap: 8, minWidth: 300 };

  it('stacks full-width pictures on a phone when the height allows', () => {
    const l = spotLayout({ ...base, width: 343, height: 560 });
    expect(l.mode).toBe('column');
    expect(l.width).toBe(343);
    expect(l.height).toBe(274);
  });

  it('shrinks stacked pictures to the height while they stay big enough', () => {
    const l = spotLayout({ ...base, width: 343, height: 500 });
    expect(l.mode).toBe('column');
    expect(l.width).toBe(307);
    expect(l.height * 2 + 8).toBeLessThanOrEqual(500);
  });

  it('shows one picture at a time when both would be too small', () => {
    const l = spotLayout({ ...base, width: 343, height: 400, singleChrome: 48 });
    expect(l.mode).toBe('single');
    expect(l.width).toBe(343);
    expect(l.height).toBeLessThanOrEqual(400 - 48);
  });

  it('fits a single picture to the height on very short screens', () => {
    const l = spotLayout({ ...base, width: 343, height: 248, singleChrome: 48 });
    expect(l).toEqual({ mode: 'single', width: 250, height: 200 });
  });

  it('puts the pictures side by side when wide (iPad, desktop, landscape)', () => {
    const l = spotLayout({ ...base, width: 900, height: 600 });
    expect(l.mode).toBe('row');
    expect(l.width).toBe(446);
  });

  it('decides by the width alone when the height is unknown', () => {
    expect(spotLayout({ ...base, width: 343, height: 0 }).mode).toBe('column');
    expect(spotLayout({ ...base, width: 700, height: 0 }).mode).toBe('row');
  });
});

describe('locateTap', () => {
  const column = { mode: 'column' as const, width: 300, height: 240 };
  const row = { mode: 'row' as const, width: 200, height: 160 };
  const single = { mode: 'single' as const, width: 340, height: 272 };

  it('maps stacked pictures', () => {
    expect(locateTap(10, 20, column, 8)).toEqual({ side: 0, x: 10, y: 20 });
    expect(locateTap(10, 250, column, 8)).toEqual({ side: 1, x: 10, y: 2 });
    expect(locateTap(10, 244, column, 8)).toBeNull(); // the gap
    expect(locateTap(310, 20, column, 8)).toBeNull();
  });

  it('maps side-by-side pictures', () => {
    expect(locateTap(50, 30, row, 10)).toEqual({ side: 0, x: 50, y: 30 });
    expect(locateTap(260, 30, row, 10)).toEqual({ side: 1, x: 50, y: 30 });
    expect(locateTap(205, 30, row, 10)).toBeNull();
    expect(locateTap(50, 170, row, 10)).toBeNull();
  });

  it('maps the shown picture in single mode', () => {
    expect(locateTap(100, 50, single, 8, 1)).toEqual({ side: 1, x: 100, y: 50 });
    expect(locateTap(100, 50, single, 8, 0)).toEqual({ side: 0, x: 100, y: 50 });
    expect(locateTap(100, 300, single, 8, 1)).toBeNull();
  });

  it('finds the same difference in every mode', () => {
    // The ball at (0.8, 0.6 width units) → y = 0.6 × 1.25 = 0.75 of the height.
    const points: [typeof column | typeof row | typeof single, number, number][] = [
      [column, 0.8 * 300, 240 + 8 + 0.75 * 240],
      [row, 200 + 8 + 0.8 * 200, 0.75 * 160],
      [single, 0.8 * 340, 0.75 * 272],
    ];
    for (const [layout, px, py] of points) {
      const at = locateTap(px, py, layout, 8, 1);
      expect(at?.side).toBe(1);
      const tap = normalizeTap(at!.x, at!.y, layout.width, layout.height);
      expect(hitTest(tap, PAYLOAD)).toBe('d2');
    }
  });
});
