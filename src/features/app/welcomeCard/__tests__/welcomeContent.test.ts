import {
  isWelcomeScene,
  pickIndexAvoiding,
  pickLineIndex,
  pickScene,
  WELCOME_LINE_KEYS,
  WELCOME_SCENES,
} from '@/features/app/welcomeCard/welcomeContent';
import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';

/** A seeded random (mulberry32), so the long runs are repeatable. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('pickLineIndex', () => {
  it('never shows the same line twice in a row', () => {
    const random = seeded(42);
    let last: number | null = null;
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const next = pickLineIndex(last, random);
      expect(next).not.toBe(last);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(WELCOME_LINE_KEYS.length);
      seen.add(next);
      last = next;
    }
    // Every line comes up.
    expect(seen.size).toBe(WELCOME_LINE_KEYS.length);
  });

  it('skips over the last index, including at both ends of the random range', () => {
    expect(pickIndexAvoiding(12, 0, () => 0)).toBe(1);
    expect(pickIndexAvoiding(12, 11, () => 0.99999)).toBe(10);
    expect(pickIndexAvoiding(12, 5, () => 5 / 11)).toBe(6);
    expect(pickIndexAvoiding(12, 5, () => 4 / 11)).toBe(4);
    // A random() of exactly 1 (broken source) still stays in range.
    expect(pickIndexAvoiding(12, null, () => 1)).toBe(11);
  });

  it('treats an unknown or broken stored index as "no last line"', () => {
    for (const last of [null, undefined, -1, 12, 99, 2.5, Number.NaN]) {
      expect(pickLineIndex(last, () => 0)).toBe(0);
    }
  });

  it('handles lists of one or none', () => {
    expect(pickIndexAvoiding(1, 0)).toBe(0);
    expect(pickIndexAvoiding(0, null)).toBe(0);
  });
});

describe('pickScene', () => {
  it('has one picture per kind of game, all different', () => {
    expect(WELCOME_SCENES).toHaveLength(13);
    expect(new Set(WELCOME_SCENES).size).toBe(WELCOME_SCENES.length);
  });

  it('picks every scene and never the same one twice in a row', () => {
    const random = seeded(7);
    let last: string | null = null;
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const next = pickScene(last, random);
      expect(next).not.toBe(last);
      expect(isWelcomeScene(next)).toBe(true);
      seen.add(next);
      last = next;
    }
    expect([...seen].sort()).toEqual([...WELCOME_SCENES].sort());
  });

  it('skips over the last scene at both ends of the random range', () => {
    expect(pickScene('sudoku', () => 0)).toBe('maze');
    expect(pickScene('wisdom', () => 0.99999)).toBe('mathSprint');
    expect(pickScene(null, () => 0.99999)).toBe('wisdom');
  });

  it('treats an unknown or broken stored scene as "no last scene"', () => {
    for (const last of [null, undefined, '', 'chess', 3, {}, 'constructor', 'toString']) {
      expect(pickScene(last, () => 0)).toBe('sudoku');
    }
  });
});

describe('welcome lines', () => {
  const lookup = (tree: unknown, key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], tree);

  it.each([
    ['en', en],
    ['fr', fr],
  ])('exist in %s, short enough for the card', (_lang, tree) => {
    expect(WELCOME_LINE_KEYS).toHaveLength(12);
    for (const key of WELCOME_LINE_KEYS) {
      const text = lookup(tree, key);
      expect(typeof text).toBe('string');
      expect((text as string).length).toBeLessThanOrEqual(60);
    }
    for (const scene of WELCOME_SCENES) {
      const label = lookup(tree, `welcomeCard.scenes.${scene}`);
      expect(typeof label).toBe('string');
      expect((label as string).length).toBeGreaterThan(3);
      expect((label as string).length).toBeLessThanOrEqual(40);
    }
  });

  it.each([
    ['en', en],
    ['fr', fr],
  ])('have a different picture label for every scene in %s', (_lang, tree) => {
    const labels = WELCOME_SCENES.map((s) => lookup(tree, `welcomeCard.scenes.${s}`));
    expect(new Set(labels).size).toBe(WELCOME_SCENES.length);
    // No leftover labels for scenes that no longer exist.
    expect(Object.keys((tree as typeof en).welcomeCard.scenes).sort()).toEqual(
      [...WELCOME_SCENES].sort(),
    );
  });

  it('are all different', () => {
    const texts = WELCOME_LINE_KEYS.map((k) => lookup(en, k));
    expect(new Set(texts).size).toBe(texts.length);
  });
});
