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
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { NameConfirmationModal } from '@/components/partner/name-confirmation-modal';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { Events, trackEvent } from '@/lib/analytics';
import { decodeConvexError } from '@/lib/convex-errors';
import { clearPendingPartnerCode, normalizePartnerCode } from '@/lib/first-launch';
import { cleanPartnerCodeInput } from '@/lib/partner-code';

type Stage = 'linking' | 'linked' | 'entry';

function Initial({ name, color }: { name?: string | null; color: string }) {
  const initial = (name ?? '').trim().charAt(0).toUpperCase();
  return (
    <View style={[styles.avatar, { backgroundColor: color }]}>
      {initial ? (
        <Text style={styles.avatarText}>{initial}</Text>
      ) : (
        <Ionicons name="person" size={30} color="#fff" />
      )}
    </View>
  );
}

/**
 * The invited partner's link step, right after sign-up (#394). They already
 * chose "My partner sent me a code", so we link straight away with the saved
 * code instead of asking them to confirm, and show who they're linked with.
 * With no saved code (they tapped "I Have a Code" in onboarding), it opens on
 * code entry instead.
 */
export function JoinLink({
  code: savedCode,
  onDone,
  onSkip,
}: {
  code: string;
  onDone: () => void;
  /** Where "Skip for Now" goes; defaults to onDone. */
  onSkip?: () => void;
}) {
  const { colors, gradients } = useTheme();
  const convexUser = useQuery(api.users.getCurrentUser);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const { isPartnerPremium } = useEffectivePremium();
  const linkPartner = useMutation(api.partners.linkPartner);
  const unlinkPartner = useMutation(api.partners.unlinkPartner);

  const [stage, setStage] = useState<Stage>(savedCode ? 'linking' : 'entry');
  const [code, setCode] = useState(savedCode);
  const [error, setError] = useState<string | null>(null);
  const [bonus, setBonus] = useState(0);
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
        setBonus(result?.bonusSwipes ?? 0);
        trackEvent(Events.PARTNER_LINKED, { source: 'onboarding' });
        trackEvent(Events.AUTO_LINK_RESULT, { result: 'linked' });
        setStage('linked');
      } catch (err) {
        const { message, code: errorCode } = decodeConvexError(
          err,
          "Couldn't link with that code. Try again.",
        );
        trackEvent(Events.AUTO_LINK_RESULT, { result: 'error', code: errorCode ?? 'unknown' });
        if (errorCode === 'PARTNER_ALREADY_LINKED') {
          await clearPendingPartnerCode();
          setStage('linked');
          return;
        }
        Sentry.captureException(err, { tags: { flow: 'onboarding_auto_link' } });
        setError(message);
        setStage('entry');
      }
    },
    [linkPartner],
  );

  useEffect(() => {
    if (!savedCode || started.current || convexUser === undefined || convexUser === null) return;
    started.current = true;
    if (convexUser.nameConfirmed !== true) {
      setAskName(true);
    } else {
      attempt(savedCode);
    }
  }, [convexUser, savedCode, attempt]);

  const handleWrongPerson = async () => {
    try {
      await unlinkPartner();
    } catch (err) {
      Sentry.captureException(err, { tags: { flow: 'onboarding_unlink' } });
    }
    setCode('');
    setError(null);
    setStage('entry');
  };

  const handleSkip = async () => {
    await clearPendingPartnerCode();
    trackEvent(Events.AUTO_LINK_RESULT, { result: 'skipped' });
    (onSkip ?? onDone)();
  };

  const partnerName = partnerInfo?.partner?.name ?? 'your partner';

  return (
    <GradientBackground>
      {/* Tapping outside the code box puts the keyboard away. */}
      <Pressable style={styles.container} onPress={Keyboard.dismiss} accessible={false}>
        {stage === 'linking' && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.subtitle}>Linking you with your partner…</Text>
          </View>
        )}

        {stage === 'linked' && (
          <>
            <View style={styles.pair}>
              <Initial name={convexUser?.name} color={gradients.buttonPrimary[1]} />
              <View style={styles.overlap}>
                <Initial name={partnerInfo?.partner?.name} color={colors.secondary} />
              </View>
            </View>
            <Text style={styles.title}>You&apos;re linked with {partnerName}</Text>
            <Text style={styles.subtitle}>Start swiping to find the names you both like.</Text>
            {bonus > 0 && (
              <View style={[styles.card, { borderColor: colors.primaryLight }]}>
                <View style={[styles.cardIcon, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="gift" size={22} color={colors.tabActive} />
                </View>
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{bonus} extra swipes each</Text>
                  <Text style={styles.cardDetail}>Added for you and {partnerName}</Text>
                </View>
              </View>
            )}
            {isPartnerPremium && (
              <Text style={styles.note}>{partnerName} has Premium, so you have it too.</Text>
            )}
            <View style={styles.actions}>
              <GradientButton title="Start Swiping" onPress={onDone} />
              <GradientButton
                title="Wrong Person? Use a Different Code"
                variant="secondary"
                onPress={handleWrongPerson}
              />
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
              <GradientButton
                title="Link"
                onPress={() => {
                  Keyboard.dismiss();
                  attempt(code);
                }}
              />
              <PlainButton title="Skip for Now" onPress={handleSkip} />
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: -130,
  },
  pair: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  overlap: {
    marginLeft: -18,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 32,
    color: '#fff',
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
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    backgroundColor: '#fff',
    marginTop: 24,
  },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: Fonts?.sans,
    fontSize: 16,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  cardDetail: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    color: '#6B5B7B',
  },
  note: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    color: '#6B5B7B',
    marginTop: 14,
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
