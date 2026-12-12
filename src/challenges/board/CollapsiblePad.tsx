import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text, useTheme, withAlpha } from '@/ui';

/** Height of the folded slim bar (pt), for `fitBoard`'s `pad.compact` estimate. */
export function foldedBarHeight(touchTarget: number): number {
  return Math.max(40, Math.round(touchTarget * 0.8));
}

export interface CollapsiblePadProps {
  /** Auto decision (usually `fit.padMode === 'compact'`): show the compact form. */
  folded: boolean;
  /** The full pad. */
  children: ReactNode;
  /**
   * The compact form shown while folded (e.g. a single row of digits). Without it the pad folds
   * to a slim bar labelled `label` that the player can tap to open the full pad again.
   */
  compactContent?: ReactNode;
  /** Slim-bar label ("Number tiles"); also the accessibility label of the toggle. */
  label?: string;
  /** Short summary shown on the slim bar's right (e.g. the selected tile). */
  summary?: ReactNode;
}

/**
 * Input pad that folds when space is short: either to a caller-provided compact form (one row)
 * or to a slim bar the player can tap open (the page may then scroll — their choice). Unfolds by
 * itself again when the auto decision says there is room.
 */
export function CollapsiblePad({
  folded,
  children,
  compactContent,
  label,
  summary,
}: CollapsiblePadProps) {
  const theme = useTheme();
  const c = theme.colors;
  // The player's own choice, reset whenever the auto decision changes.
  const [manual, setManual] = useState<{ folded: boolean; open: boolean } | null>(null);
  const open = manual && manual.folded === folded ? manual.open : !folded;

  if (!folded) return <>{children}</>;
  if (compactContent) return <>{compactContent}</>;

  const toggle = () => setManual({ folded, open: !open });
  const height = foldedBarHeight(theme.touchTarget);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <PressableScale
        onPress={toggle}
        haptic
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        style={[
          styles.bar,
          {
            minHeight: height,
            gap: theme.spacing.xs,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.key === 'classic' ? theme.radius.sm : theme.radius.md,
            backgroundColor: withAlpha(c.primary, theme.scheme === 'dark' ? 0.16 : 0.08),
            borderColor: withAlpha(c.primary, 0.35),
          },
        ]}>
        <Icon name={open ? 'chevron-down' : 'chevron-up'} size={18} color={c.primary} />
        <Text variant="label" weight="bold" color={c.primary} style={styles.flex} numberOfLines={1}>
          {label}
        </Text>
        {summary}
      </PressableScale>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  flex: { flex: 1 },
});
