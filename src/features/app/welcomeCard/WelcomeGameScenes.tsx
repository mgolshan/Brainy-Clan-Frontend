import { StyleSheet, Text as RNText, View } from 'react-native';

import { fontFor, withAlpha, type Theme } from '@/ui';

/**
 * More welcome card pictures, one per remaining game type (Code Breaker, Memory Match, Pattern &
 * Sequence, Nonogram, Spot the Difference, Cross Math, word search, Math Sprint, Wisdom card).
 * Same rules as `WelcomeScenes.tsx`: plain Views and Text, fixed data, colours only from the
 * theme, each fits the fixed 184 × 124 box and costs a few milliseconds to render.
 */

/** Glyphs inside the fixed picture never scale with the text size (they would clip). */
const FIXED = { allowFontScaling: false } as const;

type SceneProps = { theme: Theme };

const tint = (theme: Theme, i: number) =>
  theme.colors.categories[i % theme.colors.categories.length];

// ── Code Breaker: the locked secret line, two guesses with their ✓ / ↔ markers. ──

/** Colour index per peg; markers as ✓ (right spot), ↔ (wrong spot) and · (not in the line). */
const CODE_GUESSES = [
  { pegs: [0, 1, 2, 3], marks: ['check', 'swap', 'none', 'none'] },
  { pegs: [0, 2, 1, 4], marks: ['check', 'check', 'swap', 'none'] },
] as const;
const PEG = 22;
const MARK = 13;

function Marker({ kind, theme }: { kind: 'check' | 'swap' | 'none'; theme: Theme }) {
  const c = theme.colors;
  if (kind === 'none') {
    return (
      <View style={styles.markCell}>
        <View style={[styles.markDot, { backgroundColor: c.border }]} />
      </View>
    );
  }
  const check = kind === 'check';
  return (
    <View
      style={[
        styles.mark,
        check
          ? { backgroundColor: c.success, borderColor: c.success }
          : { backgroundColor: c.surface, borderColor: c.text },
      ]}>
      <RNText
        {...FIXED}
        style={[
          styles.markGlyph,
          { color: check ? c.onSuccess : c.text, fontFamily: fontFor(theme, 'label', 'bold') },
        ]}>
        {check ? '✓' : '↔'}
      </RNText>
    </View>
  );
}

export function CodeBreakerScene({ theme }: SceneProps) {
  const c = theme.colors;
  return (
    <View style={styles.codeBreaker}>
      <View style={styles.codeRow}>
        <View
          style={[
            styles.secret,
            { backgroundColor: c.surfaceAlt, borderColor: c.borderStrong, borderRadius: PEG / 2 },
          ]}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.lock, { backgroundColor: c.textMuted }]}>
              <RNText {...FIXED} style={[styles.lockGlyph, { color: c.surface }]}>
                ?
              </RNText>
            </View>
          ))}
        </View>
        <View style={styles.marks} />
      </View>
      {CODE_GUESSES.map((guess, r) => (
        <View key={r} style={styles.codeRow}>
          <View style={styles.pegs}>
            {guess.pegs.map((p, i) => (
              <View
                key={i}
                style={[styles.peg, { backgroundColor: tint(theme, p), borderColor: c.surface }]}
              />
            ))}
          </View>
          <View style={styles.marks}>
            {guess.marks.map((m, i) => (
              <Marker key={i} kind={m} theme={theme} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Memory Match: face-down cards, one matched pair face up (a simple shape, not an avatar). ──

const MEMORY_COLS = 4;
const MEMORY_CARDS = 12;
const MEMORY_PAIR = [1, 6] as const;
const MEMORY_CARD = 32;

export function MemoryMatchScene({ theme }: SceneProps) {
  const c = theme.colors;
  const shape = tint(theme, 2);
  return (
    <View style={[styles.memory, { width: MEMORY_COLS * (MEMORY_CARD + 6) - 6 }]}>
      {Array.from({ length: MEMORY_CARDS }, (_, i) => {
        const up = (MEMORY_PAIR as readonly number[]).includes(i);
        return (
          <View
            key={i}
            style={[
              styles.memoryCard,
              { borderRadius: theme.radius.sm },
              up
                ? { backgroundColor: c.surface, borderColor: c.success, borderWidth: 2 }
                : { backgroundColor: c.primary, borderColor: c.primaryPressed, borderWidth: 1 },
            ]}>
            {up ? (
              <View style={[styles.memoryShape, { backgroundColor: shape }]}>
                <View style={[styles.memoryShapeCore, { backgroundColor: c.surface }]} />
              </View>
            ) : (
              <View style={[styles.memoryBack, { borderColor: withAlpha(c.onPrimary, 0.6) }]} />
            )}
          </View>
        );
      })}
    </View>
  );
}

// ── Pattern & Sequence: four pads, three already lit in order (1, 2, 3), the third glowing. ──

const PADS = [
  { order: 1, tint: 0 },
  { order: 3, tint: 1 },
  { order: null, tint: 2 },
  { order: 2, tint: 3 },
] as const;
const PAD = 46;
const PAD_NOW = 3;

export function PatternScene({ theme }: SceneProps) {
  const c = theme.colors;
  return (
    <View style={styles.patternWrap}>
      <View style={styles.pads}>
        {PADS.map((pad, i) => {
          const color = tint(theme, pad.tint);
          const now = pad.order === PAD_NOW;
          const lit = pad.order !== null;
          return (
            <View
              key={i}
              style={[
                styles.pad,
                {
                  borderRadius: theme.radius.md,
                  backgroundColor: withAlpha(color, lit ? (now ? 1 : 0.75) : 0.22),
                  borderColor: now ? c.text : withAlpha(color, 0.9),
                  borderWidth: now ? 3 : 1.5,
                },
              ]}>
              {lit ? (
                <View style={[styles.padBadge, { backgroundColor: c.surface }]}>
                  <RNText
                    {...FIXED}
                    style={[
                      styles.padNumber,
                      { color: c.text, fontFamily: fontFor(theme, 'label', 'bold') },
                    ]}>
                    {pad.order}
                  </RNText>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={styles.sequence}>
        {PADS.filter((p) => p.order !== null)
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          .map((p) => (
            <View
              key={p.order}
              style={[styles.sequenceDot, { backgroundColor: tint(theme, p.tint) }]}
            />
          ))}
        <View style={[styles.sequenceDot, styles.sequenceNext, { borderColor: c.borderStrong }]} />
      </View>
    </View>
  );
}

// ── Nonogram: a 5×5 heart with its clues, all but the last row solved (✕ = left empty). ──

const NONO = ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'] as const;
const NONO_FILLED_ROWS = 4;
/** Two clues in a row are split by an en space so "1 1" never reads as 11. */
const NONO_ROW_CLUES = ['1 1', '5', '5', '3', '1'] as const;
const NONO_COL_CLUES = ['2', '4', '4', '4', '2'] as const;
const NONO_CELL = 17;
const NONO_CLUE_W = 28;

export function NonogramScene({ theme }: SceneProps) {
  const c = theme.colors;
  const clue = [styles.clue, { color: c.textMuted, fontFamily: fontFor(theme, 'label', 'bold') }];
  return (
    <View>
      <View style={[styles.row, { marginLeft: NONO_CLUE_W }]}>
        {NONO_COL_CLUES.map((n, i) => (
          <RNText key={i} {...FIXED} style={[clue, { width: NONO_CELL, textAlign: 'center' }]}>
            {n}
          </RNText>
        ))}
      </View>
      <View style={styles.row}>
        <View>
          {NONO_ROW_CLUES.map((n, i) => (
            <RNText
              key={i}
              {...FIXED}
              style={[
                clue,
                {
                  width: NONO_CLUE_W - 4,
                  height: NONO_CELL,
                  lineHeight: NONO_CELL,
                  textAlign: 'right',
                },
              ]}>
              {n}
            </RNText>
          ))}
        </View>
        <View
          style={[
            styles.nonoGrid,
            { marginLeft: 4, borderColor: c.borderStrong, backgroundColor: c.surface },
          ]}>
          {NONO.map((line, r) => (
            <View key={r} style={styles.row}>
              {[...line].map((cell, col) => {
                const filled = cell === 'X' && r < NONO_FILLED_ROWS;
                return (
                  <View
                    key={col}
                    style={[
                      styles.nonoCell,
                      {
                        borderColor: c.border,
                        borderRightWidth: col === 4 ? 0 : 1,
                        borderBottomWidth: r === 4 ? 0 : 1,
                        backgroundColor: filled ? c.heart : c.surface,
                      },
                    ]}>
                    {cell === '.' && r < NONO_FILLED_ROWS ? (
                      <>
                        <View style={[styles.nonoCross, { backgroundColor: c.textSubtle }]} />
                        <View
                          style={[
                            styles.nonoCross,
                            styles.nonoCrossBack,
                            { backgroundColor: c.textSubtle },
                          ]}
                        />
                      </>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Spot the Difference: the same little picture twice; the right one has an extra balloon,
// circled. ──

function SpotPicture({ theme, changed }: { theme: Theme; changed: boolean }) {
  const c = theme.colors;
  const sky = withAlpha(c.secondary, theme.scheme === 'dark' ? 0.25 : 0.15);
  return (
    <View
      style={[
        styles.spotFrame,
        { borderColor: c.borderStrong, borderRadius: theme.radius.sm, backgroundColor: c.surface },
      ]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: sky }]} />
      <View style={[styles.spotSun, { backgroundColor: c.accent }]} />
      <View style={[styles.spotGround, { backgroundColor: withAlpha(c.success, 0.55) }]} />
      <View style={[styles.spotTrunk, { backgroundColor: c.textMuted }]} />
      <View style={[styles.spotTree, { backgroundColor: c.success }]} />
      <View style={[styles.spotHouse, { backgroundColor: tint(theme, 0) }]}>
        <View style={[styles.spotWindow, { backgroundColor: c.surface }]} />
      </View>
      {changed ? (
        <>
          <View style={[styles.spotString, { backgroundColor: c.textMuted }]} />
          <View style={[styles.spotBalloon, { backgroundColor: c.danger }]} />
          <View style={[styles.spotRing, { borderColor: c.danger }]} />
        </>
      ) : null}
    </View>
  );
}

export function SpotDifferenceScene({ theme }: SceneProps) {
  return (
    <View style={styles.spot}>
      <SpotPicture theme={theme} changed={false} />
      <SpotPicture theme={theme} changed />
    </View>
  );
}

// ── Cross Math: 3 + 4 = 7 across, 3 + 2 = 5 and 7 × 1 = 7 down; the 4 was just placed, the 1 is
// still on the tray. Cells: digits, operators, `_` an open square, `*` the placed tile, `.` none. ──

const CROSS = [
  ['3', '+', '*4', '=', '7'],
  ['+', '.', '.', '.', '×'],
  ['2', '.', '.', '.', '_'],
  ['=', '.', '.', '.', '='],
  ['5', '.', '.', '.', '7'],
] as const;
const CROSS_TRAY = ['1', '6'] as const;
const CROSS_CELL = 20;

export function CrossMathScene({ theme }: SceneProps) {
  const c = theme.colors;
  const digitFont = fontFor(theme, 'label', 'bold');
  return (
    <View style={styles.cross}>
      <View style={styles.crossGrid}>
        {CROSS.map((line, r) => (
          <View key={r} style={styles.crossRow}>
            {line.map((cell, col) => {
              if (cell === '.') return <View key={col} style={styles.crossCell} />;
              const op = cell === '+' || cell === '×' || cell === '=';
              const placed = cell.startsWith('*');
              const open = cell === '_';
              return (
                <View
                  key={col}
                  style={[
                    styles.crossCell,
                    !op && {
                      borderRadius: 4,
                      borderWidth: placed || open ? 2 : 1,
                      borderColor: placed ? c.primary : open ? c.borderStrong : c.border,
                      borderStyle: open ? 'dashed' : 'solid',
                      backgroundColor: placed ? c.primarySoft : open ? c.surfaceAlt : c.surface,
                    },
                  ]}>
                  {open ? null : (
                    <RNText
                      {...FIXED}
                      style={[
                        styles.crossDigit,
                        {
                          color: op ? c.textMuted : placed ? c.primary : c.text,
                          fontFamily: digitFont,
                        },
                      ]}>
                      {placed ? cell.slice(1) : cell}
                    </RNText>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={[styles.tray, { backgroundColor: c.surfaceAlt, borderRadius: theme.radius.sm }]}>
        {CROSS_TRAY.map((n) => (
          <View
            key={n}
            style={[
              styles.trayTile,
              { backgroundColor: c.surface, borderColor: c.borderStrong, shadowColor: c.shadow },
            ]}>
            <RNText
              {...FIXED}
              style={[styles.crossDigit, { color: c.text, fontFamily: digitFont }]}>
              {n}
            </RNText>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Word search: a letter grid with one found word (BRAIN) marked. ──

const WORDS = ['CATSOL', 'BRAINE', 'QUIZMP', 'STARWO', 'FUNDAY'] as const;
const WORD_ROW = 1;
const WORD_LEN = 5;
const LETTER_W = 23;
const LETTER_H = 21;

export function WordSearchScene({ theme }: SceneProps) {
  const c = theme.colors;
  const font = fontFor(theme, 'label', 'bold');
  return (
    <View
      style={[
        styles.words,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: theme.radius.sm },
      ]}>
      <View
        style={[
          styles.wordMark,
          {
            top: 4 + WORD_ROW * LETTER_H,
            width: WORD_LEN * LETTER_W,
            backgroundColor: withAlpha(c.primary, theme.scheme === 'dark' ? 0.4 : 0.22),
            borderColor: c.primary,
          },
        ]}
      />
      {WORDS.map((line, r) => (
        <View key={r} style={styles.row}>
          {[...line].map((ch, i) => {
            const found = r === WORD_ROW && i < WORD_LEN;
            return (
              <RNText
                key={i}
                {...FIXED}
                style={[
                  styles.letter,
                  { color: found ? c.primary : c.textMuted, fontFamily: font },
                ]}>
                {ch}
              </RNText>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ── Math Sprint: a timer chip, the sum with the typed answer, and a small keypad. ──

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '✓'] as const;
const KEY_PRESSED = '2';

export function MathSprintScene({ theme }: SceneProps) {
  const c = theme.colors;
  const bold = fontFor(theme, 'label', 'bold');
  return (
    <View style={styles.sprint}>
      <View style={styles.sprintLeft}>
        <View style={[styles.timer, { backgroundColor: c.warningSoft, borderColor: c.warning }]}>
          <View style={[styles.timerDot, { borderColor: c.text }]}>
            <View style={[styles.timerHand, { backgroundColor: c.text }]} />
          </View>
          <RNText {...FIXED} style={[styles.timerText, { color: c.text, fontFamily: bold }]}>
            0:12
          </RNText>
        </View>
        <RNText
          {...FIXED}
          style={[styles.sprintSum, { color: c.text, fontFamily: theme.fonts.heading }]}>
          6 × 7
        </RNText>
        <View
          style={[
            styles.sprintAnswer,
            { borderColor: c.primary, backgroundColor: c.surface, borderRadius: theme.radius.sm },
          ]}>
          <RNText {...FIXED} style={[styles.sprintTyped, { color: c.primary, fontFamily: bold }]}>
            42
          </RNText>
        </View>
      </View>
      <View style={styles.keypad}>
        {KEYS.map((k) => {
          const pressed = k === KEY_PRESSED;
          const ok = k === '✓';
          return (
            <View
              key={k}
              style={[
                styles.key,
                {
                  borderRadius: 5,
                  backgroundColor: pressed ? c.primary : ok ? c.success : c.surface,
                  borderColor: pressed ? c.primary : ok ? c.success : c.border,
                },
              ]}>
              <RNText
                {...FIXED}
                style={[
                  styles.keyText,
                  {
                    color: pressed ? c.onPrimary : ok ? c.onSuccess : c.text,
                    fontFamily: bold,
                  },
                ]}>
                {k}
              </RNText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ── Wisdom card: a quote card; the quote and author are grey bars (no real words). ──

const QUOTE_BARS = [128, 112, 74] as const;

export function WisdomScene({ theme }: SceneProps) {
  const c = theme.colors;
  return (
    <View
      style={[
        styles.wisdom,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: theme.radius.md },
      ]}>
      <View style={[styles.wisdomStripe, { backgroundColor: c.accent }]} />
      <RNText
        {...FIXED}
        style={[styles.quoteMark, { color: c.accent, fontFamily: theme.fonts.heading }]}>
        “
      </RNText>
      <View style={styles.quoteBars}>
        {QUOTE_BARS.map((w, i) => (
          <View key={i} style={[styles.bar, { width: w, backgroundColor: c.border }]} />
        ))}
      </View>
      <View style={styles.author}>
        <View style={[styles.authorDash, { backgroundColor: c.textSubtle }]} />
        <View style={[styles.authorBar, { backgroundColor: c.textSubtle }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  // Code Breaker
  codeBreaker: { gap: 8 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  secret: { flexDirection: 'row', gap: 6, padding: 3, borderWidth: 1.5 },
  lock: {
    width: PEG - 4,
    height: PEG - 4,
    borderRadius: 5,
    margin: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockGlyph: { fontSize: 12, lineHeight: 14, fontWeight: '700' },
  pegs: { flexDirection: 'row', gap: 6, paddingHorizontal: 5 },
  peg: { width: PEG, height: PEG, borderRadius: PEG / 2, borderWidth: 2 },
  marks: { width: 2 * MARK + 3, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markGlyph: { fontSize: 8, lineHeight: 10 },
  markCell: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  markDot: { width: 5, height: 5, borderRadius: 3 },
  // Memory Match
  memory: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  memoryCard: {
    width: MEMORY_CARD,
    height: MEMORY_CARD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryShape: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryShapeCore: { width: 6, height: 6, borderRadius: 3 },
  memoryBack: {
    width: 12,
    height: 12,
    borderWidth: 1.5,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  // Pattern & Sequence
  patternWrap: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pads: { width: 2 * PAD + 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pad: { width: PAD, height: PAD, alignItems: 'center', justifyContent: 'center' },
  padBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padNumber: { fontSize: 12, lineHeight: 14 },
  sequence: { gap: 6, alignItems: 'center' },
  sequenceDot: { width: 12, height: 12, borderRadius: 6 },
  sequenceNext: { borderWidth: 1.5, borderStyle: 'dashed' },
  // Nonogram
  clue: { fontSize: 10, lineHeight: 14 },
  nonoGrid: { borderWidth: 1.5, borderRadius: 3, overflow: 'hidden' },
  nonoCell: { width: NONO_CELL, height: NONO_CELL, alignItems: 'center', justifyContent: 'center' },
  nonoCross: {
    position: 'absolute',
    width: 8,
    height: 1.5,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  nonoCrossBack: { transform: [{ rotate: '-45deg' }] },
  // Spot the Difference
  spot: { flexDirection: 'row', gap: 10 },
  spotFrame: { width: 82, height: 76, borderWidth: 2, overflow: 'hidden' },
  spotSun: { position: 'absolute', top: 7, left: 8, width: 14, height: 14, borderRadius: 7 },
  spotGround: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 18 },
  spotTrunk: { position: 'absolute', left: 17, bottom: 14, width: 4, height: 16 },
  spotTree: { position: 'absolute', left: 9, bottom: 26, width: 20, height: 20, borderRadius: 10 },
  spotHouse: {
    position: 'absolute',
    left: 40,
    bottom: 12,
    width: 24,
    height: 22,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    alignItems: 'center',
    paddingTop: 5,
  },
  spotWindow: { width: 8, height: 8, borderRadius: 1 },
  spotString: { position: 'absolute', left: 60, top: 23, width: 1, height: 17 },
  spotBalloon: { position: 'absolute', left: 54, top: 9, width: 13, height: 15, borderRadius: 7 },
  spotRing: {
    position: 'absolute',
    left: 46,
    top: 3,
    width: 29,
    height: 29,
    borderRadius: 15,
    borderWidth: 2.5,
  },
  // Cross Math
  cross: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  crossGrid: { gap: 2 },
  crossRow: { flexDirection: 'row', gap: 2 },
  crossCell: {
    width: CROSS_CELL,
    height: CROSS_CELL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crossDigit: { fontSize: 13, lineHeight: 16 },
  tray: { padding: 5, gap: 6 },
  trayTile: {
    width: 24,
    height: 24,
    borderRadius: 5,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Word search
  words: { paddingHorizontal: 6, paddingVertical: 4, borderWidth: 1 },
  wordMark: {
    position: 'absolute',
    left: 6,
    height: LETTER_H,
    borderRadius: LETTER_H / 2,
    borderWidth: 1.5,
  },
  letter: {
    width: LETTER_W,
    height: LETTER_H,
    fontSize: 14,
    lineHeight: LETTER_H,
    textAlign: 'center',
  },
  // Math Sprint
  sprint: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sprintLeft: { alignItems: 'center', gap: 6 },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  timerHand: { width: 1.5, height: 4, marginTop: 1 },
  timerText: { fontSize: 11, lineHeight: 14 },
  sprintSum: { fontSize: 20, lineHeight: 24 },
  sprintAnswer: {
    width: 58,
    height: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sprintTyped: { fontSize: 16, lineHeight: 20 },
  keypad: { width: 3 * 26 + 2 * 3, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  key: {
    width: 26,
    height: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 12, lineHeight: 15 },
  // Wisdom card
  wisdom: {
    width: 170,
    height: 108,
    borderWidth: 1,
    paddingLeft: 18,
    paddingRight: 12,
    paddingTop: 4,
    overflow: 'hidden',
  },
  wisdomStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  quoteMark: { fontSize: 46, lineHeight: 50, height: 32, marginTop: -2 },
  quoteBars: { gap: 7 },
  bar: { height: 7, borderRadius: 4 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  authorDash: { width: 10, height: 2, borderRadius: 1 },
  authorBar: { width: 54, height: 6, borderRadius: 3 },
});
