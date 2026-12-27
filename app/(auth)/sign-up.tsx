import { useSignInWithApple, useSignUp, useSSO } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { BackButton } from '@/components/ui/back-button';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { FieldError } from '@/components/ui/field-error';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { ResendCodeButton } from '@/components/ui/resend-code-button';
import { StyledInput } from '@/components/ui/styled-input';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { trackEvent, Events } from '@/lib/analytics';
import { rememberAuthMethod, takeSignUpHandoff } from '@/lib/auth-handoff';
import {
  type AuthErrorSpot,
  type AuthFormError,
  getAuthFormError,
  getClerkErrorMessage,
  reportClerkError,
} from '@/lib/clerk-errors';
import { IS_E2E_BUILD } from '@/lib/e2e';
import { SSO_REDIRECT_URL } from '@/lib/sso';
import { PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { getPendingPartnerCode } from '@/lib/first-launch';
import { Ionicons } from '@expo/vector-icons';

WebBrowser.maybeCompleteAuthSession();

export default function SignUp() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const router = useRouter();

  const { colors } = useTheme();
  // Pre-filled when someone without an account came from sign-in's
  // "Create Account" card.
  const [handoff] = useState(takeSignUpHandoff);
  const [email, setEmail] = useState(handoff?.email ?? '');
  const [password, setPassword] = useState(handoff?.password ?? '');
  const [code, setCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState(false);
  // Where the last code went, to tell a second code for the same email (it
  // never arrived) from one sent after fixing a typo (#917).
  const codeSentTo = useRef<string | null>(null);
  const [codeSentAt, setCodeSentAt] = useState(0);
  const [codeResent, setCodeResent] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMethod, setLoadingMethod] = useState<'email' | 'google' | 'apple' | null>(null);
  const [error, setError] = useState<AuthFormError | null>(null);
  // Set when the user came through "My partner sent me a code" (#394).
  const [partnerCode, setPartnerCode] = useState<string | null>(null);
  useEffect(() => {
    getPendingPartnerCode().then(setPartnerCode);
  }, []);

  const errorAt = (spot: AuthErrorSpot) => (error?.spot === spot ? error.message : null);
  const clearErrorAt = (spot: AuthErrorSpot) =>
    setError((current) => (current?.spot === spot ? null : current));

  const handleSignUp = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setLoadingMethod('email');
    setError(null);

    try {
      await signUp.create({
        emailAddress: email,
        password,
      });

      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      const sentTo = email.trim().toLowerCase();
      trackEvent(Events.SIGN_UP_CODE_SENT, {
        reason:
          codeSentTo.current === null
            ? 'first'
            : codeSentTo.current === sentTo
              ? 'same_email_again'
              : 'changed_email',
      });
      codeSentTo.current = sentTo;
      setCodeSentAt(Date.now());
      setCodeResent(false);
      setPendingVerification(true);
    } catch (err: unknown) {
      const fallback = "Couldn't create your account. Check your details and try again.";
      const formError = getAuthFormError(err, fallback, 'password');
      setError(formError);
      if (formError.leakedPassword) {
        // They need a new one, and the keyboard would cover Google and Apple.
        setPassword('');
        Keyboard.dismiss();
      }
      // Analytics keeps Clerk's own wording, so the counts stay comparable.
      const message = getClerkErrorMessage(err, fallback);
      reportClerkError(err, { flow: 'sign_up', method: 'email' });
      trackEvent(Events.SIGN_UP_FAILED, { method: 'email', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [isLoaded, signUp, email, password]);

  const handleResendCode = useCallback(async () => {
    if (!isLoaded) return;

    setIsResending(true);
    setError(null);

    try {
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      trackEvent(Events.SIGN_UP_CODE_SENT, { reason: 'new_code_button' });
      setCode('');
      setCodeSentAt(Date.now());
      setCodeResent(true);
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't send a new code. Try again.");
      setError({ spot: 'resend', message });
      reportClerkError(err, { flow: 'sign_up_resend', method: 'email' });
      trackEvent(Events.SIGN_UP_FAILED, { method: 'email', reason: message });
    } finally {
      setIsResending(false);
    }
  }, [isLoaded, signUp]);

  const handleVerification = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setError(null);

    try {
      const result = await signUp.attemptEmailAddressVerification({ code });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        void rememberAuthMethod('email');
        router.replace('/');
      }
    } catch (err: unknown) {
      const fallback = "Couldn't verify that code. Check it and try again.";
      const message = getClerkErrorMessage(err, fallback);
      setError(getAuthFormError(err, fallback, 'code'));
      reportClerkError(err, { flow: 'sign_up_verify', method: 'email' });
      trackEvent(Events.SIGN_UP_FAILED, { method: 'email', reason: message });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signUp, code, setActive, router]);

  const handleGoogleSignUp = useCallback(async () => {
    setIsLoading(true);
    setLoadingMethod('google');
    setError(null);

    try {
      // redirectUrl must be in Clerk Dashboard → Native applications → Allowed
      // redirect URLs. A "redirect url mismatch" error means it's missing there
      // (see docs/clerk-setup.md).
      const { createdSessionId, setActive: ssoSetActive } = await startSSOFlow({
        strategy: 'oauth_google',
        redirectUrl: SSO_REDIRECT_URL,
      });

      if (createdSessionId && ssoSetActive) {
        await ssoSetActive({ session: createdSessionId });
        void rememberAuthMethod('google');
        router.replace('/');
      }
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't sign up with Google. Try again.");
      setError({ spot: 'google', message });
      reportClerkError(err, { flow: 'sign_up', method: 'google' });
      trackEvent(Events.SIGN_UP_FAILED, { method: 'google', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [startSSOFlow, router]);

  const handleAppleSignUp = useCallback(async () => {
    setIsLoading(true);
    setLoadingMethod('apple');
    setError(null);

    try {
      const { createdSessionId, setActive: appleSetActive } = await startAppleAuthenticationFlow();

      if (createdSessionId && appleSetActive) {
        await appleSetActive({ session: createdSessionId });
        void rememberAuthMethod('apple');
        router.replace('/');
      }
    } catch (err: unknown) {
      const appleError = err as { code?: string };
      if (appleError.code === 'ERR_REQUEST_CANCELED') return;
      // Apple's native error is vague ("unknown reason"); usually iCloud isn't
      // signed in, so say that and offer the other routes.
      const message =
        "Apple sign-in didn't work. Check you're signed in to iCloud in Settings, or use Google or email instead.";
      setError({ spot: 'apple', message });
      reportClerkError(err, { flow: 'sign_up', method: 'apple' });
      trackEvent(Events.SIGN_UP_FAILED, { method: 'apple', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [startAppleAuthenticationFlow, router]);

  if (pendingVerification) {
    return (
      <GradientBackground variant="auth">
        <Pressable
          className="flex-1 justify-center px-8"
          onPress={() => Keyboard.dismiss()}
          accessible={false}
        >
          <Animated.Text
            entering={FadeInDown.duration(500).springify()}
            className="mb-2 text-center text-4xl"
            style={{
              fontFamily: Fonts?.display || 'AlfaSlabOne_400Regular',
              color: colors.primary,
            }}
          >
            bambino
          </Animated.Text>
          <Animated.Text
            entering={FadeInDown.delay(100).duration(400)}
            className="mb-4 text-center text-base text-gray-500"
          >
            Verify your email
          </Animated.Text>
          <Animated.Text
            entering={FadeInDown.delay(100).duration(400)}
            className="mb-8 text-center text-gray-600"
            style={codeResent ? { fontWeight: '600', color: '#2D1B4E' } : undefined}
            accessibilityLiveRegion="polite"
          >
            {codeResent ? 'We sent a new code to' : 'We sent a verification code to'} {email}
          </Animated.Text>

          <Animated.View entering={FadeInUp.delay(200).duration(400).springify()} className="mb-6">
            <StyledInput
              error={error?.spot === 'code'}
              style={{ textAlign: 'center', fontSize: 24, letterSpacing: 8 }}
              placeholder="Verification code"
              value={code}
              onChangeText={(value) => {
                setCode(value);
                setError(null);
              }}
              keyboardType="number-pad"
              maxLength={6}
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
            />
            <FieldError message={errorAt('code')} />
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(300).duration(400).springify()}>
            <GradientButton
              title="Verify Email"
              onPress={handleVerification}
              variant="primary"
              loading={isLoading}
              disabled={isLoading || isResending}
            />
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(350).duration(400).springify()} className="mt-3">
            <ResendCodeButton
              sentAt={codeSentAt}
              onPress={handleResendCode}
              loading={isResending}
              disabled={isLoading || isResending}
              error={errorAt('resend')}
            />
          </Animated.View>

          <Animated.View
            entering={FadeInUp.delay(400).duration(400)}
            className="mt-6 flex-row justify-center"
          >
            <Pressable
              onPress={() => {
                setPendingVerification(false);
                setCode('');
                setError(null);
              }}
            >
              <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Back to Sign Up</Text>
            </Pressable>
          </Animated.View>
        </Pressable>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground variant="auth">
      <BackButton fallback="/(auth)/welcome" />
      <Pressable
        className="flex-1 justify-center px-8"
        onPress={() => Keyboard.dismiss()}
        accessible={false}
      >
        <Animated.Text
          entering={FadeInDown.duration(500).springify()}
          className="mb-2 text-center text-4xl"
          style={{ fontFamily: Fonts?.display || 'AlfaSlabOne_400Regular', color: colors.primary }}
        >
          bambino
        </Animated.Text>
        <Animated.Text
          entering={FadeInDown.delay(100).duration(400)}
          className={
            partnerCode
              ? 'mb-3 text-center text-base text-gray-500'
              : 'mb-8 text-center text-base text-gray-500'
          }
        >
          Create your account
        </Animated.Text>
        {partnerCode ? (
          <Animated.View
            entering={FadeInDown.delay(150).duration(400)}
            className="mb-8 items-center"
          >
            <View
              className="mb-2 flex-row items-center rounded-full px-3 py-1.5"
              style={{ backgroundColor: colors.primaryLight, gap: 6 }}
            >
              <Ionicons name="checkmark-circle" size={16} color={colors.tabActive} />
              <Text style={{ fontFamily: Fonts?.sans, fontWeight: '600', color: colors.tabActive }}>
                Partner code {partnerCode} saved
              </Text>
            </View>
            <Text className="text-center text-gray-500">
              We&apos;ll link you to your partner as soon as you&apos;re in.
            </Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInUp.delay(100).duration(400).springify()} className="mb-4">
          <StyledInput
            error={error?.spot === 'email'}
            placeholder="Email"
            testID="sign-up-email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              clearErrorAt('email');
            }}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            autoCorrect={false}
          />
          <FieldError message={errorAt('email')} />
        </Animated.View>

        <Animated.View
          entering={FadeInUp.delay(200).duration(400).springify()}
          className={error?.spot === 'password' ? 'mb-5' : 'mb-6'}
        >
          <StyledInput
            error={error?.spot === 'password'}
            placeholder="Password"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              clearErrorAt('password');
            }}
            secureTextEntry
            // iOS's "Use Strong Password?" sheet sits outside the app, where the
            // e2e tests can't reach it, so e2e builds opt this field out of it.
            textContentType={IS_E2E_BUILD ? 'oneTimeCode' : 'newPassword'}
            autoComplete={IS_E2E_BUILD ? 'off' : 'new-password'}
          />
          <FieldError message={errorAt('password')} testID="sign-up-password-error" />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(300).duration(400).springify()} className="mb-4">
          <GradientButton
            title="Sign Up"
            onPress={handleSignUp}
            variant="primary"
            loading={loadingMethod === 'email'}
            disabled={isLoading}
          />
        </Animated.View>

        <Animated.View
          entering={FadeInUp.delay(400).duration(400)}
          className="mb-6 flex-row items-center"
        >
          <View className="h-px flex-1 bg-gray-300" />
          <Text className="mx-4 text-gray-500">
            {error?.leakedPassword ? 'or skip the password' : 'or'}
          </Text>
          <View className="h-px flex-1 bg-gray-300" />
        </Animated.View>

        {/* Sign in with Apple is iOS-only, so on Android Google is the last button. */}
        <Animated.View
          entering={FadeInUp.delay(500).duration(400).springify()}
          className={Platform.OS === 'ios' ? 'mb-4' : 'mb-6'}
        >
          <GradientButton
            title="Continue with Google"
            onPress={handleGoogleSignUp}
            variant="secondary"
            icon="logo-google"
            loading={loadingMethod === 'google'}
            disabled={isLoading}
          />
          <FieldError message={errorAt('google')} />
        </Animated.View>

        {Platform.OS === 'ios' ? (
          <Animated.View entering={FadeInUp.delay(600).duration(400).springify()} className="mb-6">
            <GradientButton
              title="Continue with Apple"
              onPress={handleAppleSignUp}
              variant="secondary"
              icon="logo-apple"
              loading={loadingMethod === 'apple'}
              disabled={isLoading}
            />
            <FieldError message={errorAt('apple')} />
          </Animated.View>
        ) : null}

        <Animated.View
          entering={FadeInUp.delay(700).duration(400)}
          className="flex-row justify-center"
        >
          <Text className="text-gray-600">Already have an account? </Text>
          <Pressable onPress={() => router.replace('/(auth)/sign-in')}>
            <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Sign In</Text>
          </Pressable>
        </Animated.View>

        <Text className="mt-6 text-center text-xs text-gray-400">
          By signing up, you agree to our{' '}
          <Text
            className="underline"
            style={{ color: colors.primary }}
            onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)}
          >
            Terms of Service
          </Text>{' '}
          and{' '}
          <Text
            className="underline"
            style={{ color: colors.primary }}
            onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)}
          >
            Privacy Policy
          </Text>
        </Text>
      </Pressable>
    </GradientBackground>
  );
}
