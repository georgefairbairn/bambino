import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { FieldError } from '@/components/ui/field-error';
import { GradientButton } from '@/components/ui/gradient-button';
import { secondsUntilResend } from '@/lib/resend-code';

interface ResendCodeButtonProps {
  /** When the last code went out (Date.now()). A new value restarts the wait. */
  sentAt: number;
  onPress: () => void;
  loading: boolean;
  disabled: boolean;
  error?: string | null;
}

/**
 * "Send a New Code", for the screens that wait for an email code (#917). It
 * counts down first, so nobody sends a second code while the first is on its way.
 */
export function ResendCodeButton({
  sentAt,
  onPress,
  loading,
  disabled,
  error,
}: ResendCodeButtonProps) {
  const [now, setNow] = useState(sentAt);
  // `now` can be from before the latest code; that reads as the full wait.
  const secondsLeft = secondsUntilResend(sentAt, now);
  const waiting = secondsLeft > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting, sentAt]);

  return (
    <View>
      <GradientButton
        title={waiting ? `Send a New Code in ${secondsLeft}s` : 'Send a New Code'}
        onPress={onPress}
        variant="secondary"
        loading={loading}
        disabled={disabled || waiting}
        testID="resend-code"
      />
      <FieldError message={error} />
      <Text className="mt-3.5 text-center text-sm" style={{ color: '#6B5B7B' }}>
        It can take a minute. Check your junk folder too.
      </Text>
    </View>
  );
}
