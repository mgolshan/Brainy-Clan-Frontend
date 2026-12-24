import {
  estimateLines,
  SUBTITLE_MAX_LINES,
  subtitleLayout,
  subtitleOutlineFor,
} from '@/features/lessons/subtitles';
import { SUBTITLE_FILL, SUBTITLE_OUTLINE_PALETTE } from '@/ui/subtitleColors';
import { contrastRatio } from '@/ui/themes/contrast';

describe('estimateLines', () => {
  it('wraps words greedily and splits words longer than a line', () => {
    expect(estimateLines('', 10)).toBe(0);
    expect(estimateLines('one two', 10)).toBe(1);
    expect(estimateLines('one two three', 10)).toBe(2);
    expect(estimateLines('abcdefghijklmnopqrstuvwxy', 10)).toBe(3);
  });
});

describe('subtitleLayout', () => {
  const short = 'Tiny germs love sugar.';
  const long =
    'Every night before bed, Sam brushes all of his teeth for two whole minutes. ' +
    'Then he rinses his mouth with water and smiles at the mirror.';

  it('a short caption on a phone picture: one big line', () => {
    const l = subtitleLayout(360, 202, short);
    expect(l.lines).toBe(1);
    expect(l.fontSize).toBeGreaterThanOrEqual(15);
    expect(l.outline).toBeGreaterThanOrEqual(2);
  });

  it('a long caption steps the font down to fit in at most 3 lines', () => {
    const base = subtitleLayout(360, 202, short);
    const l = subtitleLayout(360, 202, long);
    expect(l.fontSize).toBeLessThan(base.fontSize);
    expect(l.lines).toBeLessThanOrEqual(SUBTITLE_MAX_LINES);
    expect(l.lines * l.lineHeight).toBeLessThanOrEqual(202 * 0.42 + l.lineHeight);
  });

  it('a very long caption wraps at the smallest size instead of being cut', () => {
    const l = subtitleLayout(240, 135, `${long} ${long} ${long}`);
    expect(l.fontSize).toBeGreaterThanOrEqual(12);
    expect(l.lines).toBeGreaterThan(SUBTITLE_MAX_LINES);
  });

  it('bigger pictures get bigger subtitles, capped', () => {
    expect(subtitleLayout(900, 506, short).fontSize).toBeGreaterThan(
      subtitleLayout(360, 202, short).fontSize,
    );
    expect(subtitleLayout(2000, 1125, short).fontSize).toBeLessThanOrEqual(30);
  });

  it('follows the text scale within reason', () => {
    const normal = subtitleLayout(360, 202, short, 1).fontSize;
    expect(subtitleLayout(360, 202, short, 1.3).fontSize).toBeGreaterThan(normal);
    expect(subtitleLayout(360, 202, short, 3).fontSize).toBe(
      subtitleLayout(360, 202, short, 1.35).fontSize,
    );
  });
});

describe('subtitle outline colour', () => {
  it('every palette colour keeps white letters readable (≥ 7:1, WCAG AAA)', () => {
    for (const colour of SUBTITLE_OUTLINE_PALETTE) {
      expect(contrastRatio(SUBTITLE_FILL, colour)).toBeGreaterThanOrEqual(7);
    }
  });

  it('is stable per lesson, from the palette, and differs between neighbouring lessons', () => {
    for (let id = -3; id < 200; id++) {
      const colour = subtitleOutlineFor(id);
      expect(SUBTITLE_OUTLINE_PALETTE).toContain(colour);
      expect(subtitleOutlineFor(id)).toBe(colour);
    }
    // Neighbouring ids never share a colour; across many lessons every colour is used.
    for (let id = 0; id < 100; id++) {
      expect(subtitleOutlineFor(id + 1)).not.toBe(subtitleOutlineFor(id));
    }
    const used = new Set(Array.from({ length: 64 }, (_, id) => subtitleOutlineFor(id)));
    expect(used.size).toBe(SUBTITLE_OUTLINE_PALETTE.length);
    expect(subtitleOutlineFor(Number.NaN)).toBe(SUBTITLE_OUTLINE_PALETTE[0]);
  });
});
