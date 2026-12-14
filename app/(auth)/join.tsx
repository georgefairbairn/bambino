import { useState } from 'react';
import { useRouter } from 'expo-router';
import { BackButton } from '@/components/ui/back-button';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { trackEvent, Events } from '@/lib/analytics';
import { normalizePartnerCode, setPendingPartnerCode } from '@/lib/first-launch';

/**
 * The invited partner types or pastes the code before signing up (#394). The
 * code is only format-checked here and saved on the device; the server looks
 * it up after sign-up, so nobody can probe codes for names without an account.
 */
export default function Join() {
  const router = useRouter();
  const { colors } = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleChange = (text: string) => {
    setCode(
      text
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8),
    );
    setError(null);
  };

  const handlePaste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      // Invite messages hold more than the code; pick out the 8-character code.
      const match = text.toUpperCase().match(/\b[A-Z0-9]{8}\b/g);
      const found = match?.map(normalizePartnerCode).find(Boolean);
      if (found) {
        setCode(found);
        setError(null);
      } else {
        setError("Couldn't find a code in what you copied.");
      }
    } catch {
      setError("Couldn't paste. Try typing the code.");
    }
  };

  const handleContinue = async () => {
    const normalized = normalizePartnerCode(code);
    if (!normalized) {
      setError('Codes are 8 letters and numbers.');
      return;
    }
    Keyboard.dismiss();
    await setPendingPartnerCode(normalized);
    trackEvent(Events.PARTNER_CODE_SAVED);
    router.push('/(auth)/sign-up');
  };

  return (
    <GradientBackground variant="auth">
      <BackButton fallback="/(auth)/welcome" />
      <Pressable style={styles.container} onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.iconCircle}>
          <Ionicons name="people" size={34} color="#7C3AED" />
        </View>
        <Text style={styles.title}>Enter your partner&apos;s code</Text>
        <Text style={styles.subtitle}>It&apos;s the 8 letters in the message they sent you.</Text>

        <TextInput
          value={code}
          onChangeText={handleChange}
          placeholder="ABCD2345"
          placeholderTextColor="#C9BFD6"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          style={[styles.input, { borderColor: colors.primary }]}
          accessibilityLabel="Partner code"
          testID="join-code-input"
          returnKeyType="done"
          onSubmitEditing={handleContinue}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          onPress={handlePaste}
          accessibilityRole="button"
          accessibilityLabel="Paste Code"
          style={styles.pasteWrap}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.paste,
                { backgroundColor: colors.primaryLight },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="clipboard" size={18} color={colors.tabActive} />
              <Text style={[styles.pasteText, { color: colors.tabActive }]}>Paste Code</Text>
            </View>
          )}
        </Pressable>

        <View style={styles.actions}>
          <GradientButton title="Continue" onPress={handleContinue} />
          <PlainButton
            title="I Don't Have a Code"
            onPress={() => router.replace('/(auth)/sign-up')}
          />
        </View>
      </Pressable>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 110,
    paddingBottom: 48,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F5F3FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#6B5B7B',
    textAlign: 'center',
    marginBottom: 24,
  },
  input: {
    width: '100%',
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: '#fff',
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 24,
    letterSpacing: 4,
    textAlign: 'center',
    color: '#2D1B4E',
  },
  error: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    color: '#DC2626',
    marginTop: 8,
  },
  pasteWrap: {
    alignSelf: 'center',
  },
  paste: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 14,
    marginTop: 14,
  },
  pasteText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  actions: {
    marginTop: 'auto',
    width: '100%',
    gap: 10,
  },
});
