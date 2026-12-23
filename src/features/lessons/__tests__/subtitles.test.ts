import { estimateLines, SUBTITLE_MAX_LINES, subtitleLayout } from '@/features/lessons/subtitles';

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
