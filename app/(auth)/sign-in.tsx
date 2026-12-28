import { useClerk, useSignIn, useSignInWithApple, useSSO } from '@clerk/clerk-expo';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BackButton } from '@/components/ui/back-button';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { FieldError } from '@/components/ui/field-error';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { ResendCodeButton } from '@/components/ui/resend-code-button';
import { StyledInput } from '@/components/ui/styled-input';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import {
  type AuthMethod,
  getReturningMethod,
  getSignInEmail,
  rememberAuthMethod,
  setSignUpHandoff,
} from '@/lib/auth-handoff';
import {
  type AuthErrorSpot,
  type AuthFormError,
  getAuthFormError,
  getClerkErrorCode,
  getClerkErrorMessage,
  getMistypedEmailMessage,
  reportClerkError,
} from '@/lib/clerk-errors';
import { IS_E2E_BUILD } from '@/lib/e2e';
import { SSO_REDIRECT_URL } from '@/lib/sso';

WebBrowser.maybeCompleteAuthSession();

// Sign in with Apple is iOS-only.
const HAS_APPLE_BUTTON = Platform.OS === 'ios';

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
  const [error, setError] = useState<AuthFormError | null>(null);
  // Set when Clerk has no account for the email: we offer to create one.
  const [notFoundEmail, setNotFoundEmail] = useState<string | null>(null);
  // How this phone signed in last time; undefined until it has been read.
  const [lastMethod, setLastMethod] = useState<AuthMethod | null | undefined>(undefined);
  const [showAllMethods, setShowAllMethods] = useState(false);
  // E2E can't sign in with Google or Apple, so screenshot flows open this screen
  // with ?last=google to see it as someone who did. Ignored in real builds.
  const { last } = useLocalSearchParams<{ last?: AuthMethod }>();
  const e2eLastMethod = IS_E2E_BUILD ? last : undefined;
  const [resetFlow, setResetFlow] = useState<'idle' | 'code' | 'new-password'>('idle');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [codeSentAt, setCodeSentAt] = useState(0);
  const [codeResent, setCodeResent] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // Prefer what this app saved at the last sign-in; fall back to Clerk's record
  // for people who last signed in before the app saved it (pre-1.4.0).
  const clerkLastStrategy = client?.lastAuthenticationStrategy;
  useEffect(() => {
    let cancelled = false;
    Promise.all([getReturningMethod(clerkLastStrategy), getSignInEmail()]).then(
      ([method, savedEmail]) => {
        if (cancelled) return;
        setLastMethod(e2eLastMethod ?? method);
        if (method === 'email' && savedEmail) setEmail((current) => current || savedEmail);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [clerkLastStrategy, e2eLastMethod]);

  // Someone coming back sees "Welcome back" and only the way they signed in
  // last time (#890). A phone that has never signed in sees every way in, and
  // so does anyone whose usual way just failed.
  const returningMethod = lastMethod === 'apple' && !HAS_APPLE_BUTTON ? null : lastMethod;
  const welcomeBack = !!returningMethod && !showAllMethods;
  const shows = (method: AuthMethod) => !welcomeBack || returningMethod === method;

  useEffect(() => {
    if (returningMethod === undefined) return;
    trackEvent(Events.SIGN_IN_SCREEN_SHOWN, {
      layout: returningMethod ? 'welcome_back' : 'all',
      last_method: returningMethod ?? 'none',
    });
  }, [returningMethod]);

  const errorAt = (spot: AuthErrorSpot) => (error?.spot === spot ? error.message : null);
  const clearErrorAt = (spot: AuthErrorSpot) =>
    setError((current) => (current?.spot === spot ? null : current));

  const handleEmailChange = useCallback((value: string) => {
    setEmail(value);
    setNotFoundEmail(null);
    setError((current) => (current?.spot === 'email' ? null : current));
  }, []);

  const handleCreateAccount = useCallback(() => {
    trackEvent(Events.SIGN_IN_CREATE_ACCOUNT_TAPPED);
    setSignUpHandoff(email, password);
    router.replace('/(auth)/sign-up');
  }, [email, password, router]);

  const handleSignIn = useCallback(async () => {
    if (!isLoaded) return;
    if (!email) {
      setError({ spot: 'email', message: 'Enter your email.' });
      return;
    }
    if (!password) {
      setError({ spot: 'password', message: 'Enter your password.' });
      return;
    }

    setIsLoading(true);
    setLoadingMethod('email');
    setError(null);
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
      const fallback = "Couldn't sign you in. Check your details and try again.";
      const message = getClerkErrorMessage(err, fallback);
      // A wrong password is worth another try; anything else may need another way in.
      if (getClerkErrorCode(err) !== 'form_password_incorrect') setShowAllMethods(true);
      if (getClerkErrorCode(err) === 'form_identifier_not_found') {
        setNotFoundEmail(email.trim());
      } else {
        setError(getAuthFormError(err, fallback, 'password', { hasAppleButton: HAS_APPLE_BUTTON }));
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
      setError({ spot: 'email', message: 'Enter your email first.' });
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email,
      });
      trackEvent(Events.PASSWORD_RESET_REQUESTED, { resend: false });
      setCodeSentAt(Date.now());
      setCodeResent(false);
      setResetFlow('code');
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't send the code. Try again.");
      setError({ spot: 'email', message: getMistypedEmailMessage(err) ?? message });
      reportClerkError(err, { flow: 'forgot_password' });
      trackEvent(Events.PASSWORD_RESET_FAILED, { step: 'request', reason: message });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, email]);

  const handleResendCode = useCallback(async () => {
    if (!isLoaded) return;

    setIsResending(true);
    setError(null);

    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email,
      });
      trackEvent(Events.PASSWORD_RESET_REQUESTED, { resend: true });
      setCode('');
      setCodeSentAt(Date.now());
      setCodeResent(true);
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't send a new code. Try again.");
      setError({ spot: 'resend', message });
      reportClerkError(err, { flow: 'reset_password_resend' });
      trackEvent(Events.PASSWORD_RESET_FAILED, { step: 'resend', reason: message });
    } finally {
      setIsResending(false);
    }
  }, [isLoaded, signIn, email]);

  const handleVerifyCode = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setError(null);

    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code,
      });

      if (result.status === 'needs_new_password') {
        setResetFlow('new-password');
      }
    } catch (err: unknown) {
      const fallback = "That code didn't work. Check it and try again.";
      setError(getAuthFormError(err, fallback, 'code'));
      reportClerkError(err, { flow: 'reset_password_verify' });
      trackEvent(Events.PASSWORD_RESET_FAILED, {
        step: 'code',
        reason: getClerkErrorMessage(err, fallback),
      });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, code]);

  const handleResetPassword = useCallback(async () => {
    if (!isLoaded) return;

    setIsLoading(true);
    setError(null);

    try {
      const result = await signIn.resetPassword({ password: newPassword });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        trackEvent(Events.SIGN_IN, { method: 'email', via: 'password_reset' });
        void rememberAuthMethod('email');
        router.replace('/');
      }
    } catch (err: unknown) {
      const fallback = "Couldn't reset your password. Try again.";
      const formError = getAuthFormError(err, fallback, 'password');
      setError(formError);
      if (formError.leakedPassword) setNewPassword('');
      reportClerkError(err, { flow: 'reset_password' });
      trackEvent(Events.PASSWORD_RESET_FAILED, {
        step: 'new_password',
        reason: getClerkErrorMessage(err, fallback),
      });
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, signIn, newPassword, setActive, router]);

  const handleGoogleSignIn = useCallback(async () => {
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
        trackEvent(Events.SIGN_IN, { method: 'google' });
        void rememberAuthMethod('google');
        router.replace('/');
      }
    } catch (err: unknown) {
      const message = getClerkErrorMessage(err, "Couldn't sign in with Google. Try again.");
      setError({ spot: 'google', message });
      setShowAllMethods(true);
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
    setError(null);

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
      setError({ spot: 'apple', message });
      setShowAllMethods(true);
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
        {resetFlow === 'idle' && welcomeBack ? (
          <Animated.View entering={FadeInDown.delay(100).duration(400)} className="mb-8 mt-3">
            <Text
              className="text-center"
              style={{ fontFamily: Fonts?.title, fontSize: 28, color: '#2D1B4E' }}
            >
              Welcome back
            </Text>
            <Text className="mt-2 text-center text-base" style={{ color: '#6B5B7B' }}>
              Your names are saved. Sign in to carry on.
            </Text>
          </Animated.View>
        ) : (
          <Animated.Text
            entering={FadeInDown.delay(100).duration(400)}
            className={`${resetFlow === 'code' ? 'mb-4' : 'mb-8'} text-center text-base text-gray-500`}
          >
            {resetFlow === 'idle' && lastMethod !== undefined && 'Sign in to your account'}
            {resetFlow === 'code' && 'Reset your password'}
            {resetFlow === 'new-password' && 'Choose a new password'}
          </Animated.Text>
        )}
        {resetFlow === 'code' ? (
          <Animated.Text
            entering={FadeInDown.duration(400)}
            className="mb-8 text-center text-gray-600"
            style={codeResent ? { fontWeight: '600', color: '#2D1B4E' } : undefined}
            accessibilityLiveRegion="polite"
          >
            {codeResent ? 'We sent a new code to' : 'We sent a code to'} {email}
          </Animated.Text>
        ) : null}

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

        {resetFlow === 'idle' && lastMethod !== undefined && (
          <>
            {shows('email') ? (
              <>
                <Animated.View
                  entering={FadeInUp.delay(100).duration(400).springify()}
                  className="mb-4"
                >
                  <StyledInput
                    error={error?.spot === 'email'}
                    placeholder="Email"
                    value={email}
                    onChangeText={handleEmailChange}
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
                  className="mb-2"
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
                    textContentType="password"
                    autoComplete="password"
                  />
                  <FieldError message={errorAt('password')} />
                </Animated.View>

                <Animated.View
                  entering={FadeInUp.delay(250).duration(400)}
                  className="mb-6 flex-row justify-end"
                >
                  <Pressable onPress={handleForgotPassword}>
                    <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>
                      Forgot password?
                    </Text>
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
                  {!welcomeBack && lastMethod === 'email' ? (
                    <LastUsedBadge color={colors.primary} />
                  ) : null}
                </Animated.View>
              </>
            ) : null}

            {!welcomeBack ? (
              <Animated.View
                entering={FadeInUp.delay(400).duration(400)}
                className="mb-6 flex-row items-center"
              >
                <View className="h-px flex-1 bg-gray-300" />
                <Text className="mx-4 text-gray-500">or</Text>
                <View className="h-px flex-1 bg-gray-300" />
              </Animated.View>
            ) : null}

            {shows('google') ? (
              <Animated.View
                entering={FadeInUp.delay(welcomeBack ? 200 : 500)
                  .duration(400)
                  .springify()}
                // Without the Apple button, Google is the last one.
                className={HAS_APPLE_BUTTON && !welcomeBack ? 'mb-4' : 'mb-6'}
              >
                <GradientButton
                  title="Continue with Google"
                  onPress={handleGoogleSignIn}
                  variant={welcomeBack ? 'primary' : 'secondary'}
                  icon="logo-google"
                  loading={loadingMethod === 'google'}
                  disabled={isLoading}
                />
                <FieldError message={errorAt('google')} />
                {!welcomeBack && lastMethod === 'google' ? (
                  <LastUsedBadge color={colors.primary} filled />
                ) : null}
              </Animated.View>
            ) : null}

            {HAS_APPLE_BUTTON && shows('apple') ? (
              <Animated.View
                entering={FadeInUp.delay(welcomeBack ? 200 : 600)
                  .duration(400)
                  .springify()}
                className="mb-6"
              >
                <GradientButton
                  title="Continue with Apple"
                  onPress={handleAppleSignIn}
                  variant={welcomeBack ? 'primary' : 'secondary'}
                  icon="logo-apple"
                  loading={loadingMethod === 'apple'}
                  disabled={isLoading}
                />
                <FieldError message={errorAt('apple')} />
                {!welcomeBack && lastMethod === 'apple' ? (
                  <LastUsedBadge color={colors.primary} filled />
                ) : null}
              </Animated.View>
            ) : null}

            {welcomeBack ? (
              <Animated.View entering={FadeInUp.delay(400).duration(400)} className="items-center">
                <Pressable
                  onPress={() => {
                    trackEvent(Events.SIGN_IN_OTHER_WAYS_TAPPED);
                    setShowAllMethods(true);
                  }}
                  hitSlop={12}
                  accessibilityRole="button"
                >
                  <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>
                    Other ways to sign in
                  </Text>
                </Pressable>
              </Animated.View>
            ) : (
              <Animated.View
                entering={FadeInUp.delay(700).duration(400)}
                className="flex-row justify-center"
              >
                <Text className="text-gray-600">Don&apos;t have an account? </Text>
                <Pressable onPress={() => router.replace('/(auth)/sign-up')}>
                  <Text style={[BUTTON_TEXT.link, { color: colors.primary }]}>Sign Up</Text>
                </Pressable>
              </Animated.View>
            )}
          </>
        )}

        {resetFlow === 'code' && (
          <>
            <Animated.View entering={FadeInUp.duration(400).springify()} className="mb-6">
              <StyledInput
                error={error?.spot === 'code'}
                placeholder="Verification code"
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setError(null);
                }}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
              />
              <FieldError message={errorAt('code')} />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(100).duration(400).springify()}
              className="mb-3"
            >
              <GradientButton
                title="Verify Code"
                onPress={handleVerifyCode}
                variant="primary"
                loading={isLoading}
                disabled={isLoading || isResending}
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(150).duration(400).springify()}
              className="mb-6"
            >
              <ResendCodeButton
                sentAt={codeSentAt}
                onPress={handleResendCode}
                loading={isResending}
                disabled={isLoading || isResending}
                error={errorAt('resend')}
              />
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(200).duration(400)}
              className="flex-row justify-center"
            >
              <Pressable
                onPress={() => {
                  setResetFlow('idle');
                  setError(null);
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
            <Animated.View entering={FadeInUp.duration(400).springify()} className="mb-6">
              <StyledInput
                error={error?.spot === 'password'}
                placeholder="New password"
                value={newPassword}
                onChangeText={(value) => {
                  setNewPassword(value);
                  setError(null);
                }}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
              />
              <FieldError message={errorAt('password')} />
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
