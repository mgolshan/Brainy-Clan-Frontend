import { memo, type ComponentType } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import {
  CodeBreakerScene,
  CrossMathScene,
  MathSprintScene,
  MemoryMatchScene,
  NonogramScene,
  PatternScene,
  SpotDifferenceScene,
  WisdomScene,
  WordSearchScene,
} from '@/features/app/welcomeCard/WelcomeGameScenes';
import type { WelcomeScene } from '@/features/app/welcomeCard/welcomeContent';
import { fontFor, useTheme, withAlpha, type Theme } from '@/ui';

/**
 * The welcome card's little game pictures (one per kind of game; nine more in
 * `WelcomeGameScenes.tsx`): plain Views and Text with fixed sample data (no image
 * files, no SVG, no network), coloured by the active world. Decorative inside a fixed
 * `SCENE_WIDTH` × `SCENE_HEIGHT` box; the caller gives the box its short accessibility label.
 */
export const SCENE_WIDTH = 184;
export const SCENE_HEIGHT = 124;

/** Glyphs inside the fixed picture never scale with the text size (they would clip). */
const FIXED = { allowFontScaling: false } as const;

// ── Sudoku: a 4×4 grid, two boxes per side; one cell was just filled in by the player. ──

const SUDOKU: readonly (readonly (number | null)[])[] = [
  [1, 2, null, 4],
  [null, 4, 1, null],
  [null, 1, 4, null],
  [4, null, null, 1],
];
const SUDOKU_FILLED = { row: 0, col: 1 };
const CELL = 26;

function Sudoku({ theme }: { theme: Theme }) {
  const c = theme.colors;
  const thick = 2;
  return (
    <View style={[styles.sudoku, { borderColor: c.borderStrong, borderWidth: thick }]}>
      {SUDOKU.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((value, col) => {
            const filled = r === SUDOKU_FILLED.row && col === SUDOKU_FILLED.col;
            return (
              <View
                key={col}
                style={[
                  styles.cell,
                  {
                    width: CELL,
                    height: CELL,
                    borderColor: col === 1 || r === 1 ? c.borderStrong : c.border,
                    borderRightWidth: col === 3 ? 0 : col === 1 ? thick : 1,
                    borderBottomWidth: r === 3 ? 0 : r === 1 ? thick : 1,
                    backgroundColor: filled ? c.primarySoft : c.surface,
                  },
                ]}>
                {value !== null ? (
                  <RNText
                    {...FIXED}
                    style={[
                      styles.digit,
                      {
                        fontFamily: fontFor(theme, 'label', filled ? 'bold' : 'medium'),
                        color: filled ? c.primary : c.text,
                      },
                    ]}>
                    {value}
                  </RNText>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ── Maze: walls (#), the walker (W), the star (*) and the dotted way there (o). ──

const MAZE = [
  '#########',
  '#Woooo..#',
  '#####o#.#',
  '#...#o#.#',
  '#.#.#ooo#',
  '#.#...#*#',
  '#########',
] as const;
const TILE = 16;

/** Each row as runs of equal plain tiles (walls, floor) and single marked tiles: few Views. */
const MAZE_RUNS = MAZE.map((line) => {
  const runs: { tile: string; length: number }[] = [];
  for (const tile of line) {
    const prev = runs[runs.length - 1];
    if (prev && prev.tile === tile && (tile === '#' || tile === '.')) prev.length += 1;
    else runs.push({ tile, length: 1 });
  }
  return runs;
});

function Maze({ theme }: { theme: Theme }) {
  const c = theme.colors;
  const trail = withAlpha(c.primary, 0.45);
  return (
    <View style={[styles.maze, { backgroundColor: c.surface, borderRadius: theme.radius.sm }]}>
      {MAZE_RUNS.map((runs, r) => (
        <View key={r} style={styles.row}>
          {runs.map(({ tile, length }, i) => (
            <View
              key={i}
              style={[
                styles.tile,
                { width: TILE * length },
                tile === '#' && { backgroundColor: c.borderStrong, borderRadius: 3 },
              ]}>
              {tile === 'o' ? (
                <View style={[styles.trail, { backgroundColor: trail }]} />
              ) : tile === 'W' ? (
                <View
                  style={[styles.walker, { backgroundColor: c.primary, borderColor: c.surface }]}
                />
              ) : tile === '*' ? (
                <RNText {...FIXED} style={[styles.star, { color: c.accent }]}>
                  ★
                </RNText>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// ── Quiz: a question card and three answer pills, the right one lit up. ──

const QUIZ_ANSWERS = ['4', '5', '6'] as const;
const QUIZ_RIGHT = 1;

function Quiz({ theme }: { theme: Theme }) {
  const c = theme.colors;
  return (
    <View style={styles.quiz}>
      <View
        style={[
          styles.question,
          { backgroundColor: c.surface, borderColor: c.border, borderRadius: theme.radius.md },
        ]}>
        <RNText
          {...FIXED}
          style={[styles.questionText, { color: c.text, fontFamily: theme.fonts.heading }]}>
          2 + 3 = ?
        </RNText>
      </View>
      <View style={styles.pills}>
        {QUIZ_ANSWERS.map((answer, i) => {
          const right = i === QUIZ_RIGHT;
          return (
            <View
              key={answer}
              style={[
                styles.pill,
                {
                  borderRadius: theme.radius.pill,
                  backgroundColor: right ? c.success : c.surface,
                  borderColor: right ? c.success : c.borderStrong,
                },
              ]}>
              <RNText
                {...FIXED}
                style={[
                  styles.pillText,
                  {
                    color: right ? c.onSuccess : c.text,
                    fontFamily: fontFor(theme, 'label', 'bold'),
                  },
                ]}>
                {answer}
              </RNText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ── Podium: a family scoreboard. Round faces, not the Clan SVG avatars: parsing three avatar
// SVGs cost ~40 ms in the render test, the faces cost almost nothing. ──

const PODIUM = [
  { rank: 2, height: 34, face: 34 },
  { rank: 1, height: 50, face: 40 },
  { rank: 3, height: 24, face: 30 },
] as const;

function Face({ size, tint, theme }: { size: number; tint: string; theme: Theme }) {
  const c = theme.colors;
  const eye = Math.round(size / 9);
  return (
    <View
      style={[
        styles.face,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: tint,
          borderColor: c.surface,
        },
      ]}>
      <View style={[styles.eyes, { gap: size / 5, marginTop: size / 3.2 }]}>
        <View style={{ width: eye, height: eye, borderRadius: eye, backgroundColor: c.text }} />
        <View style={{ width: eye, height: eye, borderRadius: eye, backgroundColor: c.text }} />
      </View>
      <View
        style={[
          styles.smile,
          {
            width: size / 3,
            height: size / 6,
            borderBottomLeftRadius: size / 6,
            borderBottomRightRadius: size / 6,
            borderColor: c.text,
          },
        ]}
      />
    </View>
  );
}

function Podium({ theme }: { theme: Theme }) {
  const c = theme.colors;
  return (
    <View style={styles.podium}>
      {PODIUM.map((step, i) => {
        const tint = c.categories[i % c.categories.length];
        return (
          <View key={step.rank} style={styles.step}>
            {step.rank === 1 ? (
              <RNText {...FIXED} style={[styles.crown, { color: c.accent }]}>
                ★
              </RNText>
            ) : null}
            <Face size={step.face} tint={withAlpha(tint, 0.85)} theme={theme} />
            <View
              style={[
                styles.block,
                {
                  height: step.height,
                  backgroundColor: withAlpha(tint, theme.scheme === 'dark' ? 0.45 : 0.3),
                  borderColor: withAlpha(tint, 0.8),
                  borderTopLeftRadius: theme.radius.sm,
                  borderTopRightRadius: theme.radius.sm,
                },
              ]}>
              <RNText
                {...FIXED}
                style={[
                  styles.rank,
                  { color: c.text, fontFamily: fontFor(theme, 'label', 'bold') },
                ]}>
                {step.rank}
              </RNText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const SCENES: Record<WelcomeScene, ComponentType<{ theme: Theme }>> = {
  sudoku: Sudoku,
  maze: Maze,
  quiz: Quiz,
  podium: Podium,
  codeBreaker: CodeBreakerScene,
  memoryMatch: MemoryMatchScene,
  pattern: PatternScene,
  nonogram: NonogramScene,
  spotDifference: SpotDifferenceScene,
  crossMath: CrossMathScene,
  wordSearch: WordSearchScene,
  mathSprint: MathSprintScene,
  wisdom: WisdomScene,
};

/** One game picture in its fixed box (hidden from screen readers; the box carries the label). */
export const WelcomeScenePicture = memo(function WelcomeScenePicture({
  scene,
}: {
  scene: WelcomeScene;
}) {
  const theme = useTheme();
  const Scene = SCENES[scene];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: SCENE_WIDTH, height: SCENE_HEIGHT }]}>
      <Scene theme={theme} />
    </View>
  );
});

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
  sudoku: { overflow: 'hidden', borderRadius: 4 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 15, lineHeight: 18 },
  maze: { padding: 2, overflow: 'hidden' },
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center' },
  trail: { width: 4, height: 4, borderRadius: 2 },
  walker: { width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
  star: { fontSize: 14, lineHeight: 16 },
  quiz: { alignItems: 'center', gap: 10 },
  question: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 1,
    minWidth: 150,
    alignItems: 'center',
  },
  questionText: { fontSize: 20, lineHeight: 26 },
  pills: { flexDirection: 'row', gap: 8 },
  pill: {
    width: 44,
    height: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { fontSize: 16, lineHeight: 20 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  step: { alignItems: 'center', gap: 4, width: 52 },
  block: { alignSelf: 'stretch', borderWidth: 1.5, borderBottomWidth: 0, alignItems: 'center' },
  rank: { fontSize: 14, lineHeight: 20 },
  face: { alignItems: 'center', borderWidth: 2 },
  eyes: { flexDirection: 'row' },
  smile: { marginTop: 2, borderWidth: 1.5, borderTopWidth: 0 },
  crown: { fontSize: 14, lineHeight: 16, marginBottom: -2 },
});
