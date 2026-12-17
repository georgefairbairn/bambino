import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Fonts } from '@/constants/theme';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { StyledInput } from '@/components/ui/styled-input';
import { Doc } from '@/convex/_generated/dataModel';
import { nameLabel } from '@/convex/nameSpelling';

interface ProposeSheetProps {
  visible: boolean;
  name: Doc<'names'> | null;
  onPropose: (message?: string) => void;
  onClose: () => void;
}

export function ProposeSheet({ visible, name, onPropose, onClose }: ProposeSheetProps) {
  const [message, setMessage] = useState('');
  const [isProposing, setIsProposing] = useState(false);

  const handlePropose = async () => {
    setIsProposing(true);
    try {
      await onPropose(message.trim() || undefined);
      setMessage('');
    } finally {
      setIsProposing(false);
    }
  };

  const handleClose = () => {
    if (isProposing) return;
    setMessage('');
    onClose();
  };

  if (!name) return null;

  return (
    <AnimatedBottomSheet visible={visible} onClose={handleClose} maxHeight="50%">
      <View style={styles.content}>
        <Text style={styles.title}>Propose This Name?</Text>
        <Text style={styles.name}>{nameLabel(name)}</Text>
        <Text style={styles.subtitle}>Your partner will be asked to accept or decline.</Text>

        <StyledInput
          value={message}
          onChangeText={(text) => setMessage(text.slice(0, 200))}
          placeholder="Add a note for your partner"
          multiline
          maxLength={200}
          containerStyle={styles.inputContainer}
        />
        <Text style={styles.charCount}>{message.length}/200</Text>

        <View style={styles.buttons}>
          <GradientButton title="Propose" onPress={handlePropose} loading={isProposing} />
          <PlainButton title="Cancel" onPress={handleClose} disabled={isProposing} />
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
  name: {
    fontSize: 36,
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
