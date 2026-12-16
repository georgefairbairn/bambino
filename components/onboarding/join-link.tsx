import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { NameConfirmationModal } from '@/components/partner/name-confirmation-modal';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import { decodeConvexError } from '@/lib/convex-errors';
import { clearPendingPartnerCode, normalizePartnerCode } from '@/lib/first-launch';

type Stage = 'linking' | 'entry';

/**
 * The invited partner's link step, right after sign-up (#394). They already
 * chose "My partner sent me a code", so we link straight away with the saved
 * code instead of asking them to confirm. Once linked, the partner-linked
 * screen (#674) shows who they're linked with, after onboarding.
 */
export function JoinLink({ code: savedCode, onDone }: { code: string; onDone: () => void }) {
  const { colors } = useTheme();
  const convexUser = useQuery(api.users.getCurrentUser);
  const linkPartner = useMutation(api.partners.linkPartner);

  const [stage, setStage] = useState<Stage>('linking');
  const [code, setCode] = useState(savedCode);
  const [error, setError] = useState<string | null>(null);
  const [askName, setAskName] = useState(false);
  const started = useRef(false);

  const attempt = useCallback(
    async (rawCode: string) => {
      const normalized = normalizePartnerCode(rawCode);
      if (!normalized) {
        setError('Codes are 8 letters and numbers.');
        setStage('entry');
        return;
      }
      setStage('linking');
      setError(null);
      try {
        const result = await linkPartner({ code: normalized });
        if (result && 'error' in result) {
          setAskName(true);
          return;
        }
        await clearPendingPartnerCode();
        trackEvent(Events.PARTNER_LINKED, { source: 'onboarding' });
        trackEvent(Events.AUTO_LINK_RESULT, { result: 'linked' });
        onDone();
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
        Sentry.captureException(err, { tags: { flow: 'onboarding_auto_link' } });
        setError(message);
        setStage('entry');
      }
    },
    [linkPartner, onDone],
  );

  useEffect(() => {
    if (started.current || convexUser === undefined || convexUser === null) return;
    started.current = true;
    if (convexUser.nameConfirmed !== true) {
      setAskName(true);
    } else {
      attempt(savedCode);
    }
  }, [convexUser, savedCode, attempt]);

  const handleSkip = async () => {
    await clearPendingPartnerCode();
    trackEvent(Events.AUTO_LINK_RESULT, { result: 'skipped' });
    onDone();
  };

  return (
    <GradientBackground>
      <View style={styles.container}>
        {stage === 'linking' && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.subtitle}>Linking you with your partner…</Text>
          </View>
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
                setCode(
                  t
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 8),
                );
                setError(null);
              }}
              placeholder="ABCD2345"
              placeholderTextColor="#C9BFD6"
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, { borderColor: colors.primary }]}
              accessibilityLabel="Partner code"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              <GradientButton title="Link" onPress={() => attempt(code)} />
              <PlainButton title="Skip for Now" onPress={handleSkip} />
            </View>
          </>
        )}
      </View>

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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: -130,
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
    gap: 10,
  },
});
