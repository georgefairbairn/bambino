import { useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation } from 'convex/react';
import { Image } from 'expo-image';
import { api } from '@/convex/_generated/api';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import * as Sentry from '@sentry/react-native';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import { decodeConvexError, isPartnerCodeError } from '@/lib/convex-errors';
import { cleanPartnerCodeInput } from '@/lib/partner-code';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { NameConfirmationModal } from './name-confirmation-modal';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';

interface PartnerLinkModalProps {
  visible: boolean;
  onClose: () => void;
}

type PartnerPreview = {
  name: string;
  imageUrl?: string;
};

const CODE_LENGTH = 8;

export function PartnerLinkModal({ visible, onClose }: PartnerLinkModalProps) {
  const { colors } = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [preview, setPreview] = useState<PartnerPreview | null>(null);
  const [showNameConfirmation, setShowNameConfirmation] = useState(false);

  const convexUser = useQuery(api.users.getCurrentUser);
  const previewPartner = useMutation(api.partners.previewPartnerByCode);
  const linkPartner = useMutation(api.partners.linkPartner);

  const handleCodeChange = (text: string) => {
    setCode(cleanPartnerCodeInput(text));
    setError(null);
    setPreview(null);
  };

  const getErrorMessage = (errorCode: string) => {
    switch (errorCode) {
      case 'invalid_format':
        return "That code doesn't look right. Codes are 8 letters and numbers.";
      case 'not_found':
        return 'No one has that code. Check it and try again.';
      case 'own_code':
        return "That's your own code. Enter your partner's code instead.";
      case 'already_has_partner':
        return 'You already have a partner linked';
      case 'target_has_partner':
        return 'That person is already linked with someone else.';
      default:
        return 'Something went wrong. Try again.';
    }
  };

  const handlePreview = async () => {
    if (code.length !== CODE_LENGTH) {
      setError("That code doesn't look right. Codes are 8 letters and numbers.");
      return;
    }
    setIsLookingUp(true);
    setError(null);
    try {
      const result = await previewPartner({ code });
      if ('error' in result && result.error) {
        setError(getErrorMessage(result.error));
      } else if ('name' in result && result.name) {
        setPreview({ name: result.name, imageUrl: result.imageUrl });
      }
    } catch (err) {
      // Thrown failures here are rate-limit (RATE_LIMITED) or auth errors,
      // now ConvexError. Decode so the user sees "Try again in N minutes"
      // rather than the raw "[CONVEX M(...)] ..." framing.
      const { message, code: errorCode } = decodeConvexError(
        err,
        'Something went wrong. Try again.',
      );
      setError(message);
      if (!isPartnerCodeError(errorCode)) {
        Sentry.captureException(err, { tags: { flow: 'partner_preview' } });
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleLink = async () => {
    // Check name confirmation before linking
    if (convexUser?.nameConfirmed !== true) {
      setShowNameConfirmation(true);
      return;
    }

    executeLinkPartner();
  };

  const executeLinkPartner = async () => {
    setIsLinking(true);
    setError(null);

    try {
      const result = await linkPartner({ code });

      if (result && typeof result === 'object' && 'error' in result) {
        if (result.error === 'NAME_NOT_CONFIRMED') {
          setShowNameConfirmation(true);
        } else {
          setError("Couldn't link your accounts. Try again.");
        }
        setIsLinking(false);
        return;
      }

      trackEvent(Events.PARTNER_LINKED);
      // The partner-linked screen (#674) takes over from here.
      handleClose();
    } catch (err) {
      // linkPartner throws specific ConvexErrors (CANNOT_LINK_SELF,
      // TARGET_ALREADY_HAS_PARTNER, RATE_LIMITED, …) — decode to show the
      // actionable message instead of a generic "Failed to link partner".
      const { message, code: errorCode } = decodeConvexError(
        err,
        "Couldn't link your accounts. Try again.",
      );
      setError(message);
      if (!isPartnerCodeError(errorCode)) {
        Sentry.captureException(err, { tags: { flow: 'partner_link' } });
      }
      setIsLinking(false);
    }
  };

  const handleClose = () => {
    setCode('');
    setError(null);
    setPreview(null);
    setIsLookingUp(false);
    setIsLinking(false);
    setShowNameConfirmation(false);
    onClose();
  };

  const handleBack = () => {
    setPreview(null);
    setError(null);
  };

  return (
    <AnimatedBottomSheet
      visible={visible}
      onClose={handleClose}
      style={{ paddingHorizontal: 24, paddingBottom: 40 }}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          {preview && (
            <Pressable onPress={handleBack} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#6B5B7B" />
            </Pressable>
          )}
          <Text style={styles.title}>{preview ? 'Link Partner' : 'Enter Code'}</Text>
          <Pressable onPress={handleClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#6B5B7B" />
          </Pressable>
        </View>

        {!preview ? (
          <View style={styles.content}>
            <Text style={styles.description}>
              Enter your partner&apos;s share code to link your accounts
            </Text>

            <TextInput
              style={styles.codeInput}
              value={code}
              onChangeText={handleCodeChange}
              placeholder="ABCD2345"
              placeholderTextColor="#A89BB5"
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
            />

            {error && <Text style={styles.errorText}>{error}</Text>}

            <Pressable
              style={[
                styles.primaryButton,
                { backgroundColor: colors.primary },
                (isLookingUp || code.length !== CODE_LENGTH) && styles.buttonDisabled,
              ]}
              onPress={handlePreview}
              disabled={isLookingUp || code.length !== CODE_LENGTH}
            >
              {isLookingUp ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.primaryButtonText}>Find Partner</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={styles.content}>
            <View
              style={[
                styles.previewCard,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
            >
              <View style={styles.previewRow}>
                {preview.imageUrl ? (
                  <Image source={{ uri: preview.imageUrl }} style={styles.previewAvatar} />
                ) : (
                  <View
                    style={[styles.previewAvatarPlaceholder, { backgroundColor: colors.border }]}
                  >
                    <Text style={styles.previewAvatarInitial}>
                      {preview.name[0]?.toUpperCase()}
                    </Text>
                  </View>
                )}
                <View>
                  <Text style={styles.previewName}>{preview.name}</Text>
                </View>
              </View>
            </View>

            {error && <Text style={styles.errorText}>{error}</Text>}

            <View style={styles.previewActions}>
              <GradientButton title="Link Partner" onPress={handleLink} loading={isLinking} />
              <PlainButton title="Cancel" onPress={handleBack} disabled={isLinking} />
            </View>
          </View>
        )}
      </KeyboardAvoidingView>

      <NameConfirmationModal
        visible={showNameConfirmation}
        onClose={() => setShowNameConfirmation(false)}
        onConfirmed={() => {
          setShowNameConfirmation(false);
          executeLinkPartner();
        }}
      />
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    flex: 1,
    textAlign: 'center',
  },
  backButton: {
    padding: 4,
    width: 32,
  },
  closeButton: {
    padding: 4,
    width: 32,
    alignItems: 'flex-end',
  },
  content: {
    gap: 16,
  },
  description: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  codeInput: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 28,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center' as const,
    letterSpacing: 8,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  errorText: {
    fontSize: 13,
    color: '#FF6B6B',
    fontFamily: Fonts?.sans,
    textAlign: 'center',
  },
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    ...BUTTON_TEXT.cta,
    color: '#ffffff',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  previewCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  previewAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewAvatarInitial: {
    fontSize: 18,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#6B5B7B',
  },
  previewName: {
    fontSize: 18,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
  previewActions: {
    gap: 12,
    marginTop: 8,
  },
});
