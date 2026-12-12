import {
  CHAR_WIDTH,
  COMPACT_MAX_HEIGHT,
  MAX_FIT_LEVEL,
  MIN_TOUCH,
  answerMinHeight,
  cardPaddingFor,
  estimateLines,
  fitFontSize,
  isCompactHeight,
  nextFitLevel,
  scaledLineHeight,
  twoColumnAnswers,
} from '@/challenges/fit';

const LONG_FR =
  "Un courriel semble venir de ta banque ou de ton école. Pourquoi vérifier l'adresse complète de l'expéditeur ?";

describe('isCompactHeight', () => {
  it('is compact on an iPhone 14 and an iPhone SE (usable height after insets)', () => {
    expect(isCompactHeight(844, 47, 34)).toBe(true); // 763 pt
    expect(isCompactHeight(667, 20, 0)).toBe(true); // 647 pt
  });

  it('is not compact on a Pro Max, a tablet or a desktop window', () => {
    expect(isCompactHeight(932, 59, 34)).toBe(false); // 839 pt
    expect(isCompactHeight(1180, 24, 20)).toBe(false);
    expect(isCompactHeight(COMPACT_MAX_HEIGHT)).toBe(false);
  });

  it('counts the insets', () => {
    expect(isCompactHeight(820)).toBe(false);
    expect(isCompactHeight(820, 30, 0)).toBe(true);
  });
});

describe('estimateLines', () => {
  it('fits short text on one line', () => {
    expect(estimateLines('What is 7 × 8?', 20, 300)).toBe(1);
  });

  it('wraps at word boundaries', () => {
    // 10 characters per line: "aaaa bbbb" fits, "cccc" wraps.
    const width = 10 * 10 * CHAR_WIDTH;
    expect(estimateLines('aaaa bbbb cccc', 10, width)).toBe(2);
    expect(estimateLines('aaaa bbbbb', 10, width)).toBe(1);
    expect(estimateLines('aaaa bbbbbb', 10, width)).toBe(2);
  });

  it('breaks a word longer than a line', () => {
    const width = 10 * 10 * CHAR_WIDTH;
    expect(estimateLines('a'.repeat(25), 10, width)).toBe(3);
  });

  it('counts explicit line breaks', () => {
    expect(estimateLines('one\ntwo\nthree', 16, 400)).toBe(3);
  });

  it('needs more lines at a larger size', () => {
    expect(estimateLines(LONG_FR, 28, 307)).toBeGreaterThan(estimateLines(LONG_FR, 19, 307));
  });
});

describe('fitFontSize', () => {
  const base = { width: 307, base: 28, min: 19, maxLines: 4 };

  it('keeps the theme size for a short question', () => {
    expect(fitFontSize({ ...base, text: 'What is 7 × 8?' })).toBe(28);
  });

  it('shrinks a long question until it fits the line budget', () => {
    const size = fitFontSize({ ...base, text: LONG_FR });
    expect(size).toBeLessThan(28);
    expect(size).toBeGreaterThanOrEqual(19);
    expect(estimateLines(LONG_FR, size, 307)).toBeLessThanOrEqual(4);
    // The next size up would not fit.
    expect(estimateLines(LONG_FR, size + 1, 307)).toBeGreaterThan(4);
  });

  it('never goes below the readability floor', () => {
    expect(fitFontSize({ ...base, text: LONG_FR.repeat(4) })).toBe(19);
  });

  it('caps the size lower for each measured fit level, still not below the floor', () => {
    const text = 'Short one';
    expect(fitFontSize({ ...base, text, level: 1 })).toBe(Math.round(28 * 0.92));
    expect(fitFontSize({ ...base, text, level: 2 })).toBe(Math.round(28 * 0.84));
    expect(fitFontSize({ ...base, text, level: 9 })).toBe(19);
  });

  it('accounts for the OS font scale (wider glyphs → smaller base size)', () => {
    const plain = fitFontSize({ ...base, text: LONG_FR });
    const scaled = fitFontSize({ ...base, text: LONG_FR, fontScale: 1.3 });
    expect(scaled).toBeLessThanOrEqual(plain);
  });

  it('respects the member text scale: a big floor stays big (the page scrolls instead)', () => {
    // text_scale 1.6: floor = 19 × 1.6 ≈ 30, base = 28 × 1.6 ≈ 45.
    expect(fitFontSize({ ...base, base: 45, min: 30, text: LONG_FR })).toBe(30);
  });

  it('never returns more than the base when the floor is larger', () => {
    expect(fitFontSize({ ...base, base: 16, min: 19, text: LONG_FR })).toBe(16);
  });
});

describe('scaledLineHeight', () => {
  it('keeps the theme ratio', () => {
    expect(scaledLineHeight(21, { size: 28, lineHeight: 34 })).toBe(26);
    expect(scaledLineHeight(28, { size: 28, lineHeight: 34 })).toBe(34);
  });
});

describe('twoColumnAnswers', () => {
  const opts = { width: 307, fontSize: 17, chrome: 70, gap: 6, compact: true };

  it('uses two columns for four short answers on a small phone', () => {
    expect(twoColumnAnswers({ ...opts, texts: ['54', '56', '63', '48'] })).toBe(true);
    expect(twoColumnAnswers({ ...opts, texts: ['Paris', 'Rome', 'Lima', 'Oslo'] })).toBe(true);
  });

  it('keeps one column on roomy screens', () => {
    expect(twoColumnAnswers({ ...opts, compact: false, texts: ['54', '56', '63', '48'] })).toBe(
      false,
    );
  });

  it('keeps one column for 2, 3 or 5 answers', () => {
    expect(twoColumnAnswers({ ...opts, texts: ['Yes', 'No'] })).toBe(false);
    expect(twoColumnAnswers({ ...opts, texts: ['A', 'B', 'C'] })).toBe(false);
    expect(twoColumnAnswers({ ...opts, texts: ['A', 'B', 'C', 'D', 'E'] })).toBe(false);
  });

  it('keeps one column when one answer is long', () => {
    expect(
      twoColumnAnswers({
        ...opts,
        texts: ['54', '56', 'Scammers copy real names to trick you', '48'],
      }),
    ).toBe(false);
  });

  it('allows two-line answers in columns only from fit level 2', () => {
    const texts = ['The red planet', 'The blue one', 'A gas giant', 'A dwarf star'];
    expect(twoColumnAnswers({ ...opts, texts })).toBe(false);
    expect(twoColumnAnswers({ ...opts, texts, level: 2 })).toBe(true);
  });

  it('respects the OS font scale', () => {
    const texts = ['Paris', 'Rome', 'Lima', 'Oslo'];
    expect(twoColumnAnswers({ ...opts, texts, fontScale: 3 })).toBe(false);
  });

  it('gives up when there is no room for a column', () => {
    expect(twoColumnAnswers({ ...opts, width: 100, texts: ['1', '2', '3', '4'] })).toBe(false);
  });
});

describe('answerMinHeight', () => {
  it('drops the extra room on small phones but never below 44 pt', () => {
    expect(answerMinHeight(58, false)).toBe(68);
    expect(answerMinHeight(58, true)).toBe(58);
    expect(answerMinHeight(40, true)).toBe(MIN_TOUCH);
  });
});

describe('cardPaddingFor', () => {
  it('tightens with compact and the fit level', () => {
    expect(cardPaddingFor(false, 3)).toBe('lg');
    expect(cardPaddingFor(true)).toBe('md');
    expect(cardPaddingFor(true, 2)).toBe('sm');
  });
});

describe('nextFitLevel', () => {
  it('steps up while the content overflows', () => {
    expect(nextFitLevel(0, 900, 647)).toBe(1);
    expect(nextFitLevel(1, 700, 647)).toBe(2);
  });

  it('stays when the content fits (1 pt tolerance) or nothing was measured yet', () => {
    expect(nextFitLevel(1, 640, 647)).toBe(1);
    expect(nextFitLevel(0, 648, 647)).toBe(0);
    expect(nextFitLevel(0, 900, 0)).toBe(0);
  });

  it('stops at the last level (the page scrolls from there)', () => {
    expect(nextFitLevel(MAX_FIT_LEVEL, 2000, 647)).toBe(MAX_FIT_LEVEL);
  });
});
