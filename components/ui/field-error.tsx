import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ERROR_TEXT_COLOR } from '@/constants/theme';

interface FieldErrorProps {
  /** Nothing renders when this is empty. */
  message?: string | null;
  className?: string;
  testID?: string;
}

/** An error message shown directly under the field or button it's about (#843). */
export function FieldError({ message, className = 'mt-2', testID }: FieldErrorProps) {
  if (!message) return null;
  return (
    <View
      className={`flex-row ${className}`}
      style={{ gap: 7 }}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Ionicons
        name="alert-circle"
        size={18}
        color={ERROR_TEXT_COLOR}
        style={{ marginTop: 1 }}
        accessible={false}
      />
      <Text className="flex-1 text-sm leading-5" style={{ color: ERROR_TEXT_COLOR }}>
        {message}
      </Text>
    </View>
  );
}
