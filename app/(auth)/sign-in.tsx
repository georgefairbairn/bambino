import { useClerk, useSignIn, useSignInWithApple, useSSO } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { BackButton } from '@/components/ui/back-button';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { StyledInput } from '@/components/ui/styled-input';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import {
  type AuthMethod,
  authMethodFromClerkStrategy,
  getLastAuthMethod,
  rememberAuthMethod,
  setSignUpHandoff,
} from '@/lib/auth-handoff';
import { getClerkErrorCode, getClerkErrorMessage, reportClerkError } from '@/lib/clerk-errors';
import { SSO_REDIRECT_URL } from '@/lib/sso';

WebBrowser.maybeCompleteAuthSession();

export default function SignIn() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const { client } = useClerk();
  const router = useRouter();

  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMethod, setLoadingMethod] = useState<'email' | 'google' | 'apple' | null>(null);
  const [error, setError] = useState('');
  // Set when Clerk has no account for the email: we offer to create one.
  const [notFoundEmail, setNotFoundEmail] = useState<string | null>(null);
  const [lastMethod, setLastMethod] = useState<AuthMethod | null>(null);
  const [resetFlow, setResetFlow] = useState<'idle' | 'code' | 'new-password'>('idle');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Prefer what this app saved at the last sign-in; fall back to Clerk's record
  // for people who last signed in before the app saved it (pre-1.4.0).
  const clerkLastStrategy = client?.lastAuthenticationStrategy;
  useEffect(() => {
    getLastAuthMethod().then((saved) =>
      setLastMethod(saved ?? authMethodFromClerkStrategy(clerkLastStrategy)),
    );
  }, [clerkLastStrategy]);

  const handleEmailChange = useCallback((value: string) => {
    setEmail(value);
    setNotFoundEmail(null);
  }, []);

  const handleCreateAccount = useCallback(() => {
    trackEvent(Events.SIGN_IN_CREATE_ACCOUNT_TAPPED);
    setSignUpHandoff(email, password);
    router.replace('/(auth)/sign-up');
  }, [email, password, router]);

  const handleSignIn = useCallback(async () => {
    if (!isLoaded) return;
    if (!email || !password) {
      setError('Enter your email and password');
      return;
    }

    setIsLoading(true);
    setLoadingMethod('email');
    setError('');
    setNotFoundEmail(null);

    try {
      const result = await signIn.create({
        identifier: email,
        password,
      });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        trackEvent(Events.SIGN_IN, { method: 'email' });
        void rememberAuthMethod('email');
        router.replace('/');
      }
    } catch (err: unknown) {
      const message = getClerkErrorMessage(
        err,
        "Couldn't sign you in. Check your details and try again.",
      );
      if (getClerkErrorCode(err) === 'form_identifier_not_found') {
        setNotFoundEmail(email.trim());
      } else {
        setError(message);
      }
      reportClerkError(err, { flow: 'sign_in', method: 'email' });
      trackEvent(Events.SIGN_IN_FAILED, { method: 'email', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [isLoaded, signIn, email, password, setActive, router]);

  const handleForgotPassword = useCallback(async () => {
    if (!isLoaded) return;
    if (!email) {
      setError('Enter your email first.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email,
      });
      setResetFlow('code');
    } catch (err: unknown) {
      setError(getClerkErrorMessage(err, "Couldn't send the code. Try again."));
      reportClerkError(err, { flow: 'forgot_password' });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, email]);

  const handleVerifyCode = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setError('');

    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code,
      });

      if (result.status === 'needs_new_password') {
        setResetFlow('new-password');
      }
    } catch (err: unknown) {
      setError(getClerkErrorMessage(err, "That code didn't work. Check it and try again."));
      reportClerkError(err, { flow: 'reset_password_verify' });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, code]);

  const handleResetPassword = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setError('');

    try {
      const result = await signIn.resetPassword({ password: newPassword });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        router.replace('/');
      }
    } catch (err: unknown) {
      setError(getClerkErrorMessage(err, "Couldn't reset your password. Try again."));
      reportClerkError(err, { flow: 'reset_password' });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, newPassword, setActive, router]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsLoading(true);
    setLoadingMethod('google');
    setError('');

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
        trackEvent(Events.SIGN_IN, { method: 'google' });
        void rememberAuthMethod('google');
        router.replace('/');
      }
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't sign in with Google. Try again.");
      setError(message);
      reportClerkError(err, { flow: 'sign_in', method: 'google' });
      trackEvent(Events.SIGN_IN_FAILED, { method: 'google', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [startSSOFlow, router]);

  const handleAppleSignIn = useCallback(async () => {
    setIsLoading(true);
    setLoadingMethod('apple');
    setError('');

    try {
      const { createdSessionId, setActive: appleSetActive } = await startAppleAuthenticationFlow();

      if (createdSessionId && appleSetActive) {
        await appleSetActive({ session: createdSessionId });
        trackEvent(Events.SIGN_IN, { method: 'apple' });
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
      setError(message);
      reportClerkError(err, { flow: 'sign_in', method: 'apple' });
      trackEvent(Events.SIGN_IN_FAILED, { method: 'apple', reason: message });
    } finally {
      setIsLoading(false);
      setLoadingMethod(null);
    }
  }, [startAppleAuthenticationFlow, router]);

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
          className="mb-8 text-center text-base text-gray-500"
        >
          {resetFlow === 'idle' && 'Sign in to your account'}
          {resetFlow === 'code' && 'Enter the code sent to your email'}
          {resetFlow === 'new-password' && 'Choose a new password'}
        </Animated.Text>

        {error ? <Text className="mb-4 text-center text-red-600">{error}</Text> : null}

        {resetFlow === 'idle' && notFoundEmail ? (
          <Animated.View
            entering={FadeInUp.duration(300)}
            className="mb-5 rounded-2xl border bg-white p-4"
            style={{ borderColor: colors.primaryLight }}
          >
            <Text style={{ fontFamily: Fonts?.title, fontSize: 17, color: '#2D1B4E' }}>
              No account for {notFoundEmail} yet
            </Text>
            <Text className="mb-3 mt-1 text-sm leading-5" style={{ color: '#6B5B7B' }}>
              Are you new to Bambino? Create an account with this email, or check it for typos.
            </Text>
            <GradientButton
              title="Create Account"
              onPress={handleCreateAccount}
              variant="primary"
            />
          </Animated.View>
        ) : null}

        {resetFlow === 'idle' && (
          <>
            <Animated.View entering={FadeInUp.delay(100).duration(400).springify()}>
              <StyledInput
                className="mb-4"
                placeholder="Email"
                value={email}
                onChangeText={handleEmailChange}
                autoCapitalize="none"
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
                autoCorrect={false}
              />
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(200).duration(400).springify()}>
              <StyledInput
                className="mb-2"
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                textContentType="password"
                autoComplete="password"
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(250).duration(400)}
              className="mb-6 flex-row justify-end"
            >
              <Pressable onPress={handleForgotPassword}>
                <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Forgot password?</Text>
              </Pressable>
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(300).duration(400).springify()}
              className="mb-4"
            >
              <GradientButton
                title="Sign In"
                onPress={handleSignIn}
                variant={notFoundEmail ? 'secondary' : 'primary'}
                loading={loadingMethod === 'email'}
                disabled={isLoading}
              />
              {lastMethod === 'email' ? <LastUsedBadge color={colors.primary} /> : null}
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(400).duration(400)}
              className="mb-6 flex-row items-center"
            >
              <View className="h-px flex-1 bg-gray-300" />
              <Text className="mx-4 text-gray-500">or</Text>
              <View className="h-px flex-1 bg-gray-300" />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(500).duration(400).springify()}
              // Sign in with Apple is iOS-only, so on Android Google is the last button.
              className={Platform.OS === 'ios' ? 'mb-4' : 'mb-6'}
            >
              <GradientButton
                title="Continue with Google"
                onPress={handleGoogleSignIn}
                variant="secondary"
                icon="logo-google"
                loading={loadingMethod === 'google'}
                disabled={isLoading}
              />
              {lastMethod === 'google' ? <LastUsedBadge color={colors.primary} filled /> : null}
            </Animated.View>

            {Platform.OS === 'ios' ? (
              <Animated.View
                entering={FadeInUp.delay(600).duration(400).springify()}
                className="mb-6"
              >
                <GradientButton
                  title="Continue with Apple"
                  onPress={handleAppleSignIn}
                  variant="secondary"
                  icon="logo-apple"
                  loading={loadingMethod === 'apple'}
                  disabled={isLoading}
                />
                {lastMethod === 'apple' ? <LastUsedBadge color={colors.primary} filled /> : null}
              </Animated.View>
            ) : null}

            <Animated.View
              entering={FadeInUp.delay(700).duration(400)}
              className="flex-row justify-center"
            >
              <Text className="text-gray-600">Don&apos;t have an account? </Text>
              <Pressable onPress={() => router.replace('/(auth)/sign-up')}>
                <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Sign Up</Text>
              </Pressable>
            </Animated.View>
          </>
        )}

        {resetFlow === 'code' && (
          <>
            <Animated.View entering={FadeInUp.duration(400).springify()}>
              <StyledInput
                className="mb-6"
                placeholder="Verification code"
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(100).duration(400).springify()}
              className="mb-4"
            >
              <GradientButton
                title="Verify Code"
                onPress={handleVerifyCode}
                variant="primary"
                loading={isLoading}
                disabled={isLoading}
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(200).duration(400)}
              className="flex-row justify-center"
            >
              <Pressable
                onPress={() => {
                  setResetFlow('idle');
                  setError('');
                  setCode('');
                  setNewPassword('');
                }}
              >
                <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Back to Sign In</Text>
              </Pressable>
            </Animated.View>
          </>
        )}

        {resetFlow === 'new-password' && (
          <>
            <Animated.View entering={FadeInUp.duration(400).springify()}>
              <StyledInput
                className="mb-6"
                placeholder="New password"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(100).duration(400).springify()}
              className="mb-4"
            >
              <GradientButton
                title="Reset Password"
                onPress={handleResetPassword}
                variant="primary"
                loading={isLoading}
                disabled={isLoading}
              />
            </Animated.View>
          </>
        )}
      </Pressable>
    </GradientBackground>
  );
}

/**
 * Small "Last used" pill on the sign-in method this device used last time.
 * `filled` (green, white text) is for the white outlined Google and Apple
 * buttons, where a white pill with a green border blends into the button's
 * own border. The gradient Sign In button keeps the white pill.
 */
function LastUsedBadge({ color, filled = false }: { color: string; filled?: boolean }) {
  return (
    <View
      pointerEvents="none"
      className="absolute -top-2 right-3 rounded-full px-2 py-0.5"
      style={{
        borderWidth: 1,
        borderColor: filled ? '#fff' : color,
        backgroundColor: filled ? color : '#fff',
      }}
    >
      <Text style={{ color: filled ? '#fff' : color, fontSize: 11, fontWeight: '700' }}>
        Last used
      </Text>
    </View>
  );
}
