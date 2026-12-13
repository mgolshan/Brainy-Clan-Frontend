import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PinPad } from '@/features/sharedDevice/components/PinPad';
import { newPinProblemMessage, pinErrorMessage } from '@/features/sharedDevice/pinLock';
import { Text, useTheme } from '@/ui';

export interface NewPinFlowProps {
  /** Called with the new PIN once it was typed twice the same and passes the rule. */
  onComplete: (pin: string) => void;
  /** A request is running. */
  busy?: boolean;
  /**
   * The last error of the caller's request. A new one starts over at the first step and shows the
   * server's message (its 422 `pin` message for a weak PIN wins over the client's).
   */
  error?: unknown;
  /** Prompt over the first pad (default "Type a new PIN"). */
  enterPrompt?: string;
  testID?: string;
}

/**
 * Create or change a PIN: type it, then type it again. The rule (4–8 digits, not all the same,
 * not a straight run) is checked right away for instant feedback; the server checks it as well.
 */
export function NewPinFlow({ onComplete, busy, error, enterPrompt, testID }: NewPinFlowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [seenError, setSeenError] = useState<unknown>(error);

  // A new server error: back to the first step with its message (derived during render).
  if (error !== seenError) {
    setSeenError(error);
    if (error) {
      setStep('enter');
      setFirst('');
      setValue('');
      setMessage(pinErrorMessage(t, error, ['pin', 'pin_confirmation']));
      setShake((n) => n + 1);
    }
  }

  const submit = (pin: string) => {
    if (step === 'enter') {
      const problem = newPinProblemMessage(t, pin);
      if (problem) {
        setMessage(problem);
        setValue('');
        setShake((n) => n + 1);
        return;
      }
      setFirst(pin);
      setValue('');
      setMessage(null);
      setStep('confirm');
      return;
    }
    if (pin !== first) {
      setMessage(t('pin.mismatch'));
      setFirst('');
      setValue('');
      setStep('enter');
      setShake((n) => n + 1);
      return;
    }
    setMessage(null);
    onComplete(pin);
  };

  const prompt = step === 'enter' ? (enterPrompt ?? t('pin.enterNew')) : t('pin.confirmNew');

  return (
    <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
      <Text
        variant="heading"
        align="center"
        accessibilityRole="header"
        testID={testID && `${testID}-prompt`}>
        {prompt}
      </Text>
      {step === 'enter' && !message ? (
        <Text variant="caption" tone="muted" align="center">
          {t('pin.rules')}
        </Text>
      ) : null}
      <PinPad
        value={value}
        onChange={(next) => {
          setValue(next);
          if (message && step === 'enter' && next.length === 1) setMessage(null);
        }}
        onSubmit={submit}
        disabled={busy}
        message={message}
        shakeKey={shake}
        label={prompt}
        testID={testID}
      />
    </View>
  );
}
