import { useCallback, useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { reservedHeight, type BoardFit } from '@/challenges/board/layout';
import { usePlayFit } from '@/challenges/playFit';
import { Text, useTheme } from '@/ui';

type Part = 'root' | 'board' | 'input';

/**
 * Measurements a board game needs before it sizes its board: its width, the height the play
 * screen gives it (`available`, 0 = unknown) and the height of its fixed parts (`reserved`:
 * header, status line, action bar and the gaps between all parts). Pass the frame to
 * `BoardGameLayout`, which reports the measurements back.
 */
export interface BoardFrame {
  width: number;
  available: number;
  /** Everything except the board and the input pad (pt), measured by `BoardGameLayout`. */
  reserved: number;
  /** Gap between the parts (tighter on small phones). */
  gap: number;
  compact: boolean;
  /** @internal used by `BoardGameLayout` */
  onLayout: (part: Part, event: LayoutChangeEvent) => void;
}

export function useBoardFrame(): BoardFrame {
  const theme = useTheme();
  const fit = usePlayFit();
  const [width, setWidth] = useState(0);
  const [sizes, setSizes] = useState<Record<Part, number>>({ root: 0, board: 0, input: 0 });
  const gap = fit.compact ? theme.spacing.xs : theme.spacing.md;

  const onLayout = useCallback((part: Part, event: LayoutChangeEvent) => {
    const { width: w, height } = event.nativeEvent.layout;
    if (part === 'root') {
      const rw = Math.round(w);
      setWidth((prev) => (prev === rw ? prev : rw));
    }
    const h = Math.round(height);
    setSizes((prev) => (prev[part] === h ? prev : { ...prev, [part]: h }));
  }, []);

  // The board area grows to fill the slack, so root − board − input is exactly the header,
  // status, actions and gaps, whatever the board size.
  const reserved = sizes.root > 0 ? reservedHeight(sizes.root, sizes.board, sizes.input) : 0;
  return { width, available: fit.available, reserved, gap, compact: fit.compact, onLayout };
}

export interface BoardGameLayoutProps {
  frame: BoardFrame;
  /** Title, rules line, How-to-play chip. */
  header?: ReactNode;
  /** The board (wrap it in `BoardViewport` when it may scroll). */
  board: ReactNode;
  /** Input pad (number pad, tiles, mode toggles) — usually a `CollapsiblePad`. */
  input?: ReactNode;
  /** One short status line (progress, "fill every square"). */
  status?: ReactNode;
  /** Check / Submit etc. — usually a `PinnedActionBar`. */
  actions?: ReactNode;
  /**
   * Grow into the height the play screen gives (its question card stretches for challenges
   * registered with `fills: true`), so the action bar sits at the bottom of the screen
   * (default). Pass false after scoring, when the feedback panel follows the game.
   */
  pinned?: boolean;
  /** Web keyboard root id etc. */
  nativeID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Small-phone layout of a board game: header, board (takes the remaining height, centered),
 * input pad, status line and the action bar pinned to the bottom of the play screen's viewport
 * (the layout grows into the stretched question card of a `fills` challenge, so Check sits
 * right above the safe area when the game fits). When it doesn't fit (very large accessibility text) it simply grows and the page
 * scrolls — nothing is cut.
 */
export function BoardGameLayout({
  frame,
  header,
  board,
  input,
  status,
  actions,
  pinned = true,
  nativeID,
  style,
}: BoardGameLayoutProps) {
  const { onLayout } = frame;
  return (
    <View
      nativeID={nativeID}
      onLayout={(e) => onLayout('root', e)}
      style={[styles.root, { gap: frame.gap, flexGrow: pinned ? 1 : 0 }, style]}>
      {header ? <View>{header}</View> : null}
      <View style={styles.boardArea} onLayout={(e) => onLayout('board', e)}>
        {board}
      </View>
      {input ? <View onLayout={(e) => onLayout('input', e)}>{input}</View> : null}
      {status ? <View>{status}</View> : null}
      {actions ? <View>{actions}</View> : null}
    </View>
  );
}

/**
 * The board's viewport: the board itself when it fits, otherwise a fixed-height box it scrolls
 * (and pans sideways) in, so the pad and Check stay on screen.
 */
export function BoardViewport({ fit, children }: { fit: BoardFit; children: ReactNode }) {
  if (!fit.scrollX && !fit.scrollY) return <View style={styles.center}>{children}</View>;
  const inner = fit.scrollX ? (
    <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
      {children}
    </ScrollView>
  ) : (
    children
  );
  return (
    <ScrollView
      style={{ maxHeight: fit.viewportHeight }}
      contentContainerStyle={styles.centerContent}
      nestedScrollEnabled
      showsVerticalScrollIndicator>
      {inner}
    </ScrollView>
  );
}

/**
 * Bottom action bar (Check, Submit, Clear…): one row, buttons share the width. Sits at the
 * bottom of `BoardGameLayout`, i.e. pinned right above the safe area when the game fits.
 */
export function PinnedActionBar({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.bar, { gap: theme.spacing.sm }]}>{children}</View>;
}

/**
 * Compact header row: title (+ optional caption under it) on the left, a small slot on the
 * right (usually the `HowToPlay` chip). The caption may be hidden on small phones by the caller.
 */
export function BoardHeader({
  title,
  caption,
  captionTone = 'muted',
  right,
}: {
  title: string;
  caption?: string | null;
  captionTone?: 'muted' | 'danger' | 'success';
  right?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.header, { gap: theme.spacing.sm }]}>
      <View style={[styles.flex, { gap: theme.spacing.xxs }]}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {caption ? (
          <Text variant="caption" tone={captionTone}>
            {caption}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {},
  boardArea: { flexGrow: 1, justifyContent: 'center' },
  center: { alignItems: 'center' },
  centerContent: { alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'stretch' },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
});
