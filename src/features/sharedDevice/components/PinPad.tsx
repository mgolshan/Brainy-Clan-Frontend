import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { PadKey } from '@/challenges/PadKey';
import { useMeasuredWidth } from '@/challenges/useMeasuredWidth';
import { CHALLENGE_ROOT_ID, useWebKeys } from '@/challenges/useWebKeys';
import {
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
  appendDigit,
  canSubmitPin,
} from '@/features/sharedDevice/pin';
import { Text, useTheme, withAlpha } from '@/ui';

/** Below this window height (dp) the pad and the PIN screens use their compact layout. */
export const SHORT_WINDOW = 720;

/**
 * True on short windows (small phones). On web the statically rendered first frame can keep the
 * server's window size until a resize, so the browser's own height is read as well.
 */
export function useShortWindow(): boolean {
  const { height } = useWindowDimensions();
  const webHeight =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.innerHeight : height;
  return Math.min(height || webHeight, webHeight) < SHORT_WINDOW;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with a PIN of 4–8 digits. */
  onSubmit: (value: string) => void;
  /** Keys and submit off (locked, or a request is running). */
  disabled?: boolean;
  /** Message under the dots (wrong PIN, rule, countdown). */
  message?: string | null;
  messageTone?: 'danger' | 'muted' | 'warning';
  /** Change it to shake the dots (wrong PIN). */
  shakeKey?: number;
  /** Screen-reader name of the field, e.g. "PIN for Sam". */
  label: string;
  testID?: string;
}

/**
 * Number pad for profile PINs: digits 0–9, delete and submit (enabled at 4 digits, max 8). Dots
 * show how many digits were typed; the digits themselves are never shown or read out. A wrong
 * PIN shakes the dots (still with reduced motion: then only the message and a haptic). Physical
 * keyboards work on web (digits, Backspace, Enter).
 */
export function PinPad({
  value,
  onChange,
  onSubmit,
  disabled,
  message,
  messageTone = 'danger',
  shakeKey = 0,
  label,
  testID,
}: PinPadProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const [width, onLayout] = useMeasuredWidth();
  // Short windows (small phones): flatter keys, so the pad fits without scrolling.
  const short = useShortWindow();
  const shake = useSharedValue(0);
  const firstShake = useRef(shakeKey);

  useEffect(() => {
    if (shakeKey === firstShake.current) return;
    firstShake.current = shakeKey;
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    }
    if (theme.reducedMotion) return;
    shake.set(
      withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 60 }),
        withTiming(-7, { duration: 60 }),
        withTiming(7, { duration: 60 }),
        withTiming(0, { duration: 50 }),
      ),
    );
  }, [shakeKey, shake, theme.reducedMotion]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  const ready = canSubmitPin(value) && !disabled;
  const press = (digit: string) => {
    if (!disabled) onChange(appendDigit(value, digit));
  };
  const remove = () => {
    if (!disabled && value) onChange(value.slice(0, -1));
  };
  const submit = () => {
    if (ready) onSubmit(value);
  };

  useWebKeys((key) => {
    if (/^[0-9]$/.test(key)) {
      press(key);
      return true;
    }
    if (key === 'Backspace') {
      remove();
      return true;
    }
    if (key === 'Enter') {
      submit();
      return true;
    }
    return false;
  }, !disabled);

  const gap = short ? theme.spacing.xs : theme.spacing.sm;
  const keyWidth = width > 0 ? Math.min(96, Math.floor((width - gap * 2) / 3)) : 0;
  const keyHeight = Math.max(
    theme.touchTarget,
    Math.min(short ? 46 : 60, Math.round(keyWidth * 0.62)),
  );
  const slots = Math.max(PIN_MIN_LENGTH, value.length);
  const dot = 16;

  return (
    <View nativeID={CHALLENGE_ROOT_ID} style={[styles.root, { gap: theme.spacing.md }]}>
      <Animated.View
        style={[styles.dots, shakeStyle]}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${label}. ${t('pin.pad.digitsEntered', { count: value.length })}`}
        testID={testID ? `${testID}-dots` : undefined}>
        {Array.from({ length: slots }, (_, i) => (
          <View
            key={i}
            style={{
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              borderWidth: 2,
              borderColor: i < value.length ? c.primary : c.borderStrong,
              backgroundColor: i < value.length ? c.primary : withAlpha(c.surface, 0.6),
            }}
          />
        ))}
      </Animated.View>
      <View style={styles.message}>
        {message ? (
          <Text
            variant="caption"
            weight="bold"
            tone={messageTone}
            align="center"
            accessibilityLiveRegion="polite"
            testID={testID ? `${testID}-message` : undefined}>
            {message}
          </Text>
        ) : null}
      </View>
      <View onLayout={onLayout} style={[styles.pad, { gap }]}>
        {keyWidth > 0 ? (
          <>
            {ROWS.map((row) => (
              <View key={row[0]} style={[styles.row, { gap }]}>
                {row.map((digit) => (
                  <PadKey
                    key={digit}
                    label={digit}
                    width={keyWidth}
                    height={keyHeight}
                    disabled={disabled || value.length >= PIN_MAX_LENGTH}
                    onPress={() => press(digit)}
                  />
                ))}
              </View>
            ))}
            <View style={[styles.row, { gap }]}>
              <PadKey
                icon="backspace-outline"
                width={keyWidth}
                height={keyHeight}
                tone="faded"
                disabled={disabled || !value}
                accessibilityLabel={t('pin.pad.delete')}
                onPress={remove}
              />
              <PadKey
                label="0"
                width={keyWidth}
                height={keyHeight}
                disabled={disabled || value.length >= PIN_MAX_LENGTH}
                onPress={() => press('0')}
              />
              <PadKey
                icon="checkmark"
                width={keyWidth}
                height={keyHeight}
                tone="primary"
                disabled={!ready}
                accessibilityLabel={t('pin.pad.submit')}
                onPress={submit}
              />
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', width: '100%' },
  dots: { flexDirection: 'row', gap: 12, minHeight: 20, alignItems: 'center' },
  message: { minHeight: 20, alignSelf: 'stretch', justifyContent: 'center' },
  pad: { width: '100%', maxWidth: 320, alignItems: 'center' },
  row: { flexDirection: 'row' },
});
