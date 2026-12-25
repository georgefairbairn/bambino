import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { NameConfirmationModal } from '@/components/partner/name-confirmation-modal';
import { StepDots } from '@/components/ui/step-dots';
import { LinkedRow } from './linked-row';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import { decodeConvexError, isPartnerCodeError } from '@/lib/convex-errors';
import { clearPendingPartnerCode, normalizePartnerCode } from '@/lib/first-launch';
import { cleanPartnerCodeInput } from '@/lib/partner-code';

type Stage = 'linking' | 'entry' | 'linked';

/**
 * The invited partner's link step, right after sign-up (#394). They already
 * chose "My partner sent me a code", so we link straight away with the saved
 * code instead of asking them to confirm. Once linked, the partner-linked
 * screen (#674) shows who they're linked with, after onboarding.
 * With no saved code (they tapped "I Have a Code" in onboarding), it opens on
 * code entry instead, in a sheet over the onboarding step (variant 'sheet'):
 * linking closes the sheet and the step shows who they're linked with.
 * As a full step (variant 'screen') it shows that itself, with Next.
 */

const INVALID_CODE_MESSAGE = 'Codes are 8 letters and numbers.';
export function JoinLink({
  code: savedCode,
  onDone,
  onSkip,
  variant = 'screen',
  progress,
}: {
  code: string;
  onDone: () => void;
  /** Where "Skip for Now" (or "Cancel" in the sheet) goes; defaults to onDone. */
  onSkip?: () => void;
  variant?: 'screen' | 'sheet';
  progress?: { count: number; index: number };
}) {
  const inSheet = variant === 'sheet';
  const { colors } = useTheme();
  const convexUser = useQuery(api.users.getCurrentUser);
  const linkPartner = useMutation(api.partners.linkPartner);

  // A saved code that isn't a valid code goes straight to entry with the error.
  const savedCodeInvalid = !!savedCode && !normalizePartnerCode(savedCode);
  const [stage, setStage] = useState<Stage>(savedCode && !savedCodeInvalid ? 'linking' : 'entry');
  const [code, setCode] = useState(savedCode);
  const [error, setError] = useState<string | null>(savedCodeInvalid ? INVALID_CODE_MESSAGE : null);
  const [askName, setAskName] = useState(false);
  const started = useRef(false);

  // The async half of linking: every state update here comes after an await.
  const link = useCallback(
    async (normalized: string) => {
      try {
        const result = await linkPartner({ code: normalized });
        if (result && 'error' in result) {
          setAskName(true);
          return;
        }
        await clearPendingPartnerCode();
        trackEvent(Events.PARTNER_LINKED, { source: 'onboarding' });
        trackEvent(Events.AUTO_LINK_RESULT, { result: 'linked' });
        if (inSheet) onDone();
        else setStage('linked');
      } catch (err) {
        const { message, code: errorCode } = decodeConvexError(
          err,
          "Couldn't link with that code. Try again.",
        );
        trackEvent(Events.AUTO_LINK_RESULT, { result: 'error', code: errorCode ?? 'unknown' });
        if (errorCode === 'PARTNER_ALREADY_LINKED') {
          await clearPendingPartnerCode();
          onDone();
          return;
        }
        if (!isPartnerCodeError(errorCode)) {
          Sentry.captureException(err, { tags: { flow: 'onboarding_auto_link' } });
        }
        setError(message);
        setStage('entry');
      }
    },
    [linkPartner, onDone, inSheet],
  );

  const attempt = (rawCode: string) => {
    const normalized = normalizePartnerCode(rawCode);
    if (!normalized) {
      setError(INVALID_CODE_MESSAGE);
      setStage('entry');
      return;
    }
    setStage('linking');
    setError(null);
    void link(normalized);
  };

  // A saved code starts linking by itself, once. Without a confirmed name we
  // ask for it first; that decision is made during render so the sheet opens
  // on the same frame (#508), and the effect below never auto-links after it.
  const [askedNameFirst, setAskedNameFirst] = useState(false);
  if (!askedNameFirst && savedCode && convexUser && convexUser.nameConfirmed !== true) {
    setAskedNameFirst(true);
    setAskName(true);
  }

  useEffect(() => {
    if (!savedCode || askedNameFirst || started.current || !convexUser) return;
    if (convexUser.nameConfirmed !== true) return;
    const normalized = normalizePartnerCode(savedCode);
    if (!normalized) return;
    started.current = true;
    // False positive: link() only sets state after its first await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void link(normalized);
  }, [convexUser, savedCode, askedNameFirst, link]);

  const handleSkip = async () => {
    if (!inSheet) await clearPendingPartnerCode();
    trackEvent(Events.AUTO_LINK_RESULT, { result: 'skipped' });
    (onSkip ?? onDone)();
  };

  return (
    <GradientBackground>
      {/* Tapping outside the code box puts the keyboard away. */}
      <Pressable
        style={[styles.container, inSheet && styles.sheetContainer]}
        onPress={Keyboard.dismiss}
        accessible={false}
      >
        {stage === 'linking' && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.subtitle}>Linking you with your partner…</Text>
          </View>
        )}

        {stage === 'linked' && (
          <>
            <View style={styles.center}>
              <Text style={styles.title}>You&apos;re linked</Text>
              <LinkedRow />
            </View>
            <View style={styles.actions}>
              {progress && <StepDots {...progress} />}
              <View style={styles.compact}>
                <GradientButton testID="join-linked-next" title="Next" onPress={onDone} />
              </View>
            </View>
          </>
        )}

        {stage === 'entry' && (
          <>
            <Text style={[styles.title, styles.entryTitle]}>Enter your partner&apos;s code</Text>
            <Text style={styles.subtitle}>
              It&apos;s the 8 letters in the message they sent you.
            </Text>
            <TextInput
              value={code}
              onChangeText={(t) => {
                setCode(cleanPartnerCodeInput(t));
                setError(null);
              }}
              placeholder="ABCD2345"
              placeholderTextColor="#C9BFD6"
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, { borderColor: colors.primary }]}
              accessibilityLabel="Partner code"
              testID="onboarding-code-input"
              returnKeyType="done"
              onSubmitEditing={() => {
                Keyboard.dismiss();
                attempt(code);
              }}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              {progress && !inSheet && <StepDots {...progress} />}
              <GradientButton
                title="Link"
                onPress={() => {
                  Keyboard.dismiss();
                  attempt(code);
                }}
              />
              <PlainButton title={inSheet ? 'Cancel' : 'Skip for Now'} onPress={handleSkip} />
            </View>
          </>
        )}
      </Pressable>

      <NameConfirmationModal
        visible={askName}
        onClose={() => {
          setAskName(false);
          setStage('entry');
        }}
        onConfirmed={() => {
          setAskName(false);
          attempt(code);
        }}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 130,
    paddingBottom: 48,
  },
  sheetContainer: {
    paddingTop: 24,
    paddingBottom: 32,
  },
  center: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: -130,
  },
  compact: {
    alignSelf: 'center',
    minWidth: 220,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
  },
  entryTitle: {
    marginTop: 20,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  input: {
    alignSelf: 'stretch',
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: '#fff',
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 24,
    letterSpacing: 4,
    textAlign: 'center',
    color: '#2D1B4E',
    marginTop: 24,
  },
  error: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    color: '#DC2626',
    marginTop: 8,
  },
  actions: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    alignItems: 'stretch',
    gap: 10,
  },
});
