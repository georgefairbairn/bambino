import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Fonts } from '@/constants/theme';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { StyledInput } from '@/components/ui/styled-input';

interface DeclineSheetProps {
  visible: boolean;
  nameName: string;
  onDecline: (message?: string) => void;
  onClose: () => void;
}

export function DeclineSheet({ visible, nameName, onDecline, onClose }: DeclineSheetProps) {
  const [message, setMessage] = useState('');
  const [isDeclining, setIsDeclining] = useState(false);

  const handleDecline = async () => {
    setIsDeclining(true);
    try {
      await onDecline(message.trim() || undefined);
      setMessage('');
    } finally {
      setIsDeclining(false);
    }
  };

  const handleClose = () => {
    if (isDeclining) return;
    setMessage('');
    onClose();
  };

  return (
    <AnimatedBottomSheet visible={visible} onClose={handleClose} maxHeight="45%">
      <View style={styles.content}>
        <Text style={styles.title}>Decline &ldquo;{nameName}&rdquo;?</Text>
        <Text style={styles.subtitle}>
          Your partner will be notified. You can both propose again anytime.
        </Text>

        <StyledInput
          value={message}
          onChangeText={(text) => setMessage(text.slice(0, 200))}
          placeholder="Add a note"
          multiline
          maxLength={200}
          containerStyle={styles.inputContainer}
        />
        <Text style={styles.charCount}>{message.length}/200</Text>

        <View style={styles.buttons}>
          <GradientButton
            title="Decline"
            variant="danger"
            onPress={handleDecline}
            loading={isDeclining}
          />
          <PlainButton title="Cancel" onPress={handleClose} disabled={isDeclining} />
        </View>
      </View>
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    paddingBottom: 36,
  },
  title: {
    fontSize: 18,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 24,
  },
  inputContainer: {
    width: '100%',
    paddingHorizontal: 24,
  },
  charCount: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
    alignSelf: 'flex-end',
    paddingRight: 28,
    marginTop: 4,
    marginBottom: 20,
  },
  buttons: {
    width: '100%',
    paddingHorizontal: 24,
    gap: 12,
  },
});
