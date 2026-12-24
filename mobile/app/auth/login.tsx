import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { apiRequest } from '../../src/api/client';
import { GwangLabLogo } from '../../src/components/homepage/GwangLabLogo';
import {
  RoseCheckbox,
  SlidingModeToggle,
  SpringPressable,
  SvgIcon,
} from '../../src/components/SvgIcons';
import { SkinProfileInfo, useAuth, UserInfo } from '../../src/context/AuthContext';
import { COLORS, crossShadow, FONTS, RADII, SPACING, USE_NATIVE_DRIVER } from '../../src/theme/tokens';
import { signInWithGoogleOAuth } from '../../src/utils/googleAuth';

const REMEMBER_EMAIL_KEY = 'gwanglab_remember_email';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken, googleEnabled, googleClientId } = useAuth();

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  const newPasswordRef = useRef<TextInput>(null);
  const errorShake = useRef(new Animated.Value(0)).current;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | 'code' | 'newPass' | null>(
    null
  );
  const [scrolled, setScrolled] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Password reset state
  const [resetMode, setResetMode] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) setEmail(saved);
    }
  }, []);

  function triggerShake() {
    errorShake.setValue(0);
    Animated.sequence([
      Animated.timing(errorShake, { toValue: 8, duration: 55, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(errorShake, { toValue: -8, duration: 55, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(errorShake, { toValue: 5, duration: 50, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(errorShake, { toValue: -5, duration: 50, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(errorShake, { toValue: 0, duration: 45, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  }

  function showError(msg: string) {
    setError(msg);
    triggerShake();
  }

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    if (y > 6 && !scrolled) setScrolled(true);
    else if (y <= 6 && scrolled) setScrolled(false);
  }

  const emailInvalid = emailTouched && email.trim().length > 0 && !EMAIL_RE.test(email.trim());
  const isLoginReady = EMAIL_RE.test(email.trim()) && password.length > 0;

  function navigateAfterAuth(profile: SkinProfileInfo | null) {
    if (redirect && redirect.startsWith('/')) {
      router.replace(redirect as '/(tabs)/scan');
    } else if (!profile || !profile.onboardingCompleted) {
      router.replace('/onboarding');
    } else {
      router.replace('/(tabs)/home');
    }
  }

  async function handleLogin() {
    setError('');
    setInfoMsg('');
    setEmailTouched(true);
    if (!EMAIL_RE.test(email.trim())) {
      showError('Please enter a valid email address.');
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      showError('Please enter your password.');
      passwordRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserInfo;
        skinProfile: SkinProfileInfo | null;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      }

      await signInWithToken(res.token, res.user, res.skinProfile);
      navigateAfterAuth(res.skinProfile);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Login failed. Please check your credentials.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    setInfoMsg('');

    const clientId = googleClientId || process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || null;
    if (!googleEnabled && !clientId) {
      setInfoMsg(
        'Google Sign-In is not configured. Add GOOGLE_CLIENT_ID in backend/.env to enable live Google OAuth.'
      );
      return;
    }
    if (!clientId) {
      showError('Google Client ID is missing. Check GOOGLE_CLIENT_ID in backend/.env.');
      return;
    }

    setGoogleLoading(true);
    try {
      const res = await signInWithGoogleOAuth(clientId);
      await signInWithToken(res.token, res.user, res.skinProfile);
      navigateAfterAuth(res.skinProfile);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSendReset() {
    setError('');
    setInfoMsg('');
    setEmailTouched(true);
    if (!EMAIL_RE.test(email.trim())) {
      showError('Enter your valid account email first.');
      emailRef.current?.focus();
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devResetCode?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        }
      );
      setResetSent(true);
      setInfoMsg(
        res.devResetCode ? `${res.message} (Dev code: ${res.devResetCode})` : res.message
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not send reset code');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset() {
    setError('');
    if (!resetToken.trim() || newPassword.length < 8) {
      showError('Enter the reset code and a new password (8+ characters).');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          token: resetToken.trim(),
          newPassword,
        }),
      });
      setInfoMsg(res.message);
      setResetMode(false);
      setResetSent(false);
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      {/* Non-interactive decorative background blobs */}
      <View style={[styles.bgLayer, { pointerEvents: 'none' }]}>
        <View style={styles.orbTop} />
        <View style={styles.orbBottom} />
      </View>

      {/* Subtle sticky scroll divider right under the Stack header */}
      <View
        style={[styles.headerDivider, scrolled && styles.headerDividerVisible, { pointerEvents: 'none' }]}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {Platform.OS === 'web' && (
            <View style={styles.topBar}>
              <Pressable
                onPress={() => router.replace('/welcome')}
                accessibilityRole="button"
                accessibilityLabel="Back to GwangLab Home"
                style={{ cursor: 'pointer' } as unknown as ViewStyle}
              >
                <GwangLabLogo />
              </Pressable>
            </View>
          )}

          <View style={styles.centerStage}>
            <View style={styles.cardWrap}>
              <View style={styles.glassCard}>
                {/* Subtle compact brand header on mobile */}
                {Platform.OS !== 'web' && (
                  <View style={styles.mobileBrandRow}>
                    <GwangLabLogo compact />
                  </View>
                )}

                {/* Animated Sliding Toggle */}
                {!resetMode && (
                  <SlidingModeToggle
                    activeIndex={0}
                    labels={['Log In', 'Create Account']}
                    onSelect={(idx) => {
                      if (idx === 1) {
                        router.replace(
                          redirect
                            ? `/auth/register?redirect=${encodeURIComponent(redirect)}`
                            : '/auth/register'
                        );
                      }
                    }}
                  />
                )}

                <View style={styles.headerText}>
                  <Text style={styles.title}>
                    {resetMode ? 'Reset Your Password' : 'Welcome Back'}
                  </Text>
                  <Text style={styles.subtitle}>
                    {resetMode
                      ? 'We will send a single-use verification code to your email.'
                      : 'Sign in to access your skin scanner, heatmaps, and personalized routine.'}
                  </Text>
                </View>

                {error ? (
                  <Animated.View
                    style={[styles.errorBox, { transform: [{ translateX: errorShake }] }]}
                  >
                    <SvgIcon name="alert" size={18} color={COLORS.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </Animated.View>
                ) : null}

                {infoMsg ? (
                  <View style={styles.infoBox}>
                    <SvgIcon name="info" size={18} color={COLORS.deepAccent} />
                    <Text style={styles.infoText}>{infoMsg}</Text>
                  </View>
                ) : null}

                {/* Email Field */}
                <View style={styles.field}>
                  <Text style={styles.label}>Email Address</Text>
                  <Pressable
                    onPress={() => emailRef.current?.focus()}
                    style={[
                      styles.inputShell,
                      focusedField === 'email' && styles.inputShellFocused,
                      emailInvalid && styles.inputShellError,
                    ]}
                  >
                    <View style={{ pointerEvents: 'none' }}>
                      <SvgIcon
                        name="mail"
                        size={18}
                        color={
                          emailInvalid
                            ? COLORS.danger
                            : focusedField === 'email'
                            ? COLORS.deepAccent
                            : COLORS.textSecondary
                        }
                      />
                    </View>
                    <TextInput
                      ref={emailRef}
                      style={styles.input}
                      value={email}
                      onChangeText={(text) => {
                        setEmail(text);
                        if (error) setError('');
                      }}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => {
                        setFocusedField((prev) => (prev === 'email' ? null : prev));
                        setEmailTouched(true);
                      }}
                      placeholder="you@example.com"
                      placeholderTextColor="#9D8D90"
                      editable
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      keyboardType="email-address"
                      returnKeyType={resetMode ? 'done' : 'next'}
                      blurOnSubmit={resetMode}
                      onSubmitEditing={() => {
                        if (resetMode && !resetSent) handleSendReset();
                        else passwordRef.current?.focus();
                      }}
                      cursorColor={COLORS.deepAccent}
                      selectionColor={COLORS.blush}
                    />
                  </Pressable>
                  {emailInvalid ? (
                    <Text style={styles.inlineError}>Please enter a valid email address.</Text>
                  ) : null}
                </View>

                {!resetMode ? (
                  <>
                    {/* Password Field with Eye Toggle */}
                    <View style={styles.field}>
                      <Text style={styles.label}>Password</Text>
                      <View
                        style={[
                          styles.inputShell,
                          focusedField === 'password' && styles.inputShellFocused,
                        ]}
                      >
                        <View style={{ pointerEvents: 'none' }}>
                          <SvgIcon
                            name="lock"
                            size={18}
                            color={
                              focusedField === 'password' ? COLORS.deepAccent : COLORS.textSecondary
                            }
                          />
                        </View>
                        <TextInput
                          ref={passwordRef}
                          style={styles.input}
                          value={password}
                          onChangeText={(text) => {
                            setPassword(text);
                            if (error) setError('');
                          }}
                          onFocus={() => setFocusedField('password')}
                          onBlur={() => setFocusedField((prev) => (prev === 'password' ? null : prev))}
                          placeholder="Enter your password"
                          placeholderTextColor="#9D8D90"
                          editable
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="password"
                          textContentType="password"
                          returnKeyType="go"
                          onSubmitEditing={handleLogin}
                          cursorColor={COLORS.deepAccent}
                          selectionColor={COLORS.blush}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                          onPress={() => setShowPassword((v) => !v)}
                          hitSlop={10}
                          style={styles.eyeBtn}
                        >
                          <SvgIcon
                            name={showPassword ? 'eyeOff' : 'eye'}
                            size={19}
                            color={showPassword ? COLORS.deepAccent : COLORS.textSecondary}
                          />
                        </Pressable>
                      </View>
                    </View>

                    {/* Remember Email & Forgot Password Row */}
                    <View style={styles.optionsRow}>
                      <View style={{ flex: 1 }}>
                        <RoseCheckbox
                          checked={rememberMe}
                          onToggle={() => setRememberMe((v) => !v)}
                          accessibilityLabel="Remember email"
                        >
                          <Text style={styles.rememberText}>Remember email</Text>
                        </RoseCheckbox>
                      </View>

                      <Pressable
                        onPress={() => {
                          setResetMode(true);
                          setError('');
                          setInfoMsg('');
                        }}
                        hitSlop={8}
                        style={styles.forgotBtn}
                      >
                        <Text style={styles.forgotText}>Forgot password?</Text>
                      </Pressable>
                    </View>

                    {/* Primary Log In Button */}
                    <SpringPressable
                      accessibilityLabel="Log In"
                      onPress={handleLogin}
                      disabled={loading}
                      scaleTo={0.97}
                      style={[styles.ctaButton, !isLoginReady && styles.ctaButtonMuted]}
                    >
                      {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Text style={styles.ctaText}>Log In</Text>
                          <Text style={styles.ctaArrow}>→</Text>
                        </>
                      )}
                    </SpringPressable>

                    {/* Divider */}
                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerLabel}>or</Text>
                      <View style={styles.dividerLine} />
                    </View>

                    <View style={styles.socialStack}>
                      {Platform.OS === 'web' && googleEnabled ? (
                        <SpringPressable
                          accessibilityLabel="Sign in with Google"
                          onPress={handleGoogleSignIn}
                          disabled={googleLoading}
                          style={styles.socialBtn}
                        >
                          {googleLoading ? (
                            <ActivityIndicator size="small" color={COLORS.deepAccent} />
                          ) : (
                            <>
                              <GoogleIcon />
                              <Text style={styles.socialBtnText}>Sign in with Google</Text>
                            </>
                          )}
                        </SpringPressable>
                      ) : null}

                      <SpringPressable
                        accessibilityLabel="Reset with Email Code"
                        onPress={() => {
                          setResetMode(true);
                          setError('');
                          setInfoMsg('');
                        }}
                        style={styles.miniOptionBtn}
                      >
                        <SvgIcon name="key" size={16} color={COLORS.deepAccent} />
                        <Text style={styles.miniOptionText}>Reset with Email Code</Text>
                      </SpringPressable>
                    </View>
                  </>
                ) : (
                  <>
                    {!resetSent ? (
                      <SpringPressable
                        accessibilityLabel="Send Reset Code"
                        onPress={handleSendReset}
                        disabled={loading}
                        style={styles.ctaButton}
                      >
                        {loading ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text style={styles.ctaText}>Send Reset Code</Text>
                        )}
                      </SpringPressable>
                    ) : (
                      <>
                        <View style={styles.field}>
                          <Text style={styles.label}>Reset Code</Text>
                          <Pressable
                            onPress={() => codeRef.current?.focus()}
                            style={[
                              styles.inputShell,
                              focusedField === 'code' && styles.inputShellFocused,
                            ]}
                          >
                            <View style={{ pointerEvents: 'none' }}>
                              <SvgIcon
                                name="key"
                                size={18}
                                color={
                                  focusedField === 'code' ? COLORS.deepAccent : COLORS.textSecondary
                                }
                              />
                            </View>
                            <TextInput
                              ref={codeRef}
                              style={styles.input}
                              value={resetToken}
                              onChangeText={setResetToken}
                              onFocus={() => setFocusedField('code')}
                              onBlur={() => setFocusedField((prev) => (prev === 'code' ? null : prev))}
                              placeholder="8-character code"
                              placeholderTextColor="#9D8D90"
                              editable
                              autoCapitalize="characters"
                              autoCorrect={false}
                              returnKeyType="next"
                              blurOnSubmit={false}
                              onSubmitEditing={() => newPasswordRef.current?.focus()}
                              cursorColor={COLORS.deepAccent}
                              selectionColor={COLORS.blush}
                            />
                          </Pressable>
                        </View>

                        <View style={styles.field}>
                          <Text style={styles.label}>New Password</Text>
                          <View
                            style={[
                              styles.inputShell,
                              focusedField === 'newPass' && styles.inputShellFocused,
                            ]}
                          >
                            <View style={{ pointerEvents: 'none' }}>
                              <SvgIcon
                                name="lock"
                                size={18}
                                color={
                                  focusedField === 'newPass'
                                    ? COLORS.deepAccent
                                    : COLORS.textSecondary
                                }
                              />
                            </View>
                            <TextInput
                              ref={newPasswordRef}
                              style={styles.input}
                              value={newPassword}
                              onChangeText={setNewPassword}
                              onFocus={() => setFocusedField('newPass')}
                              onBlur={() =>
                                setFocusedField((prev) => (prev === 'newPass' ? null : prev))
                              }
                              placeholder="Minimum 8 characters"
                              placeholderTextColor="#9D8D90"
                              editable
                              secureTextEntry={!showPassword}
                              autoCapitalize="none"
                              autoCorrect={false}
                              returnKeyType="go"
                              onSubmitEditing={handleConfirmReset}
                              cursorColor={COLORS.deepAccent}
                              selectionColor={COLORS.blush}
                            />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                              onPress={() => setShowPassword((v) => !v)}
                              hitSlop={10}
                              style={styles.eyeBtn}
                            >
                              <SvgIcon
                                name={showPassword ? 'eyeOff' : 'eye'}
                                size={19}
                                color={showPassword ? COLORS.deepAccent : COLORS.textSecondary}
                              />
                            </Pressable>
                          </View>
                        </View>

                        <SpringPressable
                          accessibilityLabel="Update Password"
                          onPress={handleConfirmReset}
                          disabled={loading}
                          style={styles.ctaButton}
                        >
                          {loading ? (
                            <ActivityIndicator color="#FFFFFF" />
                          ) : (
                            <Text style={styles.ctaText}>Update Password</Text>
                          )}
                        </SpringPressable>
                      </>
                    )}

                    <Pressable
                      onPress={() => {
                        setResetMode(false);
                        setError('');
                        setInfoMsg('');
                      }}
                      style={styles.backLink}
                    >
                      <Text style={styles.forgotText}>← Back to Log In</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function GoogleIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.25 0-6.01-2.19-6.99-5.14H1.01v3.14C3.03 21.18 7.2 24 12 24Z"
      />
      <Path
        fill="#FBBC05"
        d="M5.01 14.03A7.2 7.2 0 0 1 4.62 12c0-.7.13-1.39.39-2.03V6.83H1.01A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.01 5.17l4-3.14Z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.2 0 3.03 2.82 1.01 6.83l4 3.14c.98-2.95 3.74-5.14 6.99-5.14Z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
    position: 'relative',
  },
  bgLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  headerDivider: {
    height: 1,
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  headerDividerVisible: {
    backgroundColor: '#EBD4DC',
  },
  orbTop: {
    position: 'absolute',
    top: -100,
    left: -70,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: COLORS.blush,
    opacity: 0.55,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -120,
    right: -70,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: COLORS.peach,
    opacity: 0.65,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.md + 2,
    paddingTop: Platform.OS === 'web' ? SPACING.sm : 8,
    paddingBottom: SPACING.xl + 16,
  },
  topBar: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    paddingVertical: 14,
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: Platform.OS === 'web' ? 'center' : 'flex-start',
    paddingTop: Platform.OS === 'web' ? 8 : 4,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 440,
  },
  glassCard: {
    backgroundColor: 'rgba(255, 253, 251, 0.96)',
    borderRadius: 26,
    padding: 20,
    borderWidth: 1,
    borderColor: '#EED6DF',
    ...crossShadow({ color: '#C47791', opacity: 0.14, radius: 20, offsetY: 10, elevation: 4 }),
    gap: 13,
  },
  mobileBrandRow: {
    alignItems: 'center',
    paddingBottom: 2,
  },
  headerText: { gap: 3 },
  title: {
    fontFamily: FONTS.heading,
    fontSize: 23,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: RADII.sm,
    padding: 10,
  },
  errorText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12.5, color: COLORS.danger },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.blushSoft,
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: RADII.sm,
    padding: 10,
  },
  infoText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12.5, color: COLORS.textPrimary },
  field: { gap: 5 },
  label: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.4,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 13,
    minHeight: 50,
  },
  inputShellFocused: {
    borderColor: COLORS.accent,
    backgroundColor: '#FFFFFF',
    ...crossShadow({ color: '#C47791', opacity: 0.16, radius: 8, offsetY: 2, elevation: 2 }),
  },
  inputShellError: {
    borderColor: COLORS.danger,
    backgroundColor: '#FFF9FA',
  },
  input: {
    flex: 1,
    minHeight: 48,
    fontFamily: FONTS.body,
    fontSize: 14.5,
    color: COLORS.textPrimary,
    paddingVertical: 10,
    textAlignVertical: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : {}),
  },
  eyeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
  },
  inlineError: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.danger,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rememberText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    paddingTop: 2,
  },
  forgotBtn: {
    paddingVertical: 8,
  },
  forgotText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12.5,
    color: COLORS.deepAccent,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepAccent,
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.28, radius: 10, offsetY: 5, elevation: 3 }),
    marginTop: 2,
  },
  ctaButtonMuted: {
    backgroundColor: '#D8B3C1',
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.08, radius: 6, offsetY: 2, elevation: 0 }),
  },
  ctaText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 14.5,
    color: '#FFFFFF',
  },
  ctaArrow: {
    fontFamily: FONTS.headingSemi,
    fontSize: 15,
    color: '#FFFFFF',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerLabel: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  socialStack: {
    gap: 10,
  },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    minHeight: 46,
    paddingHorizontal: 16,
  },
  socialBtnText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  miniOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  miniOptionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  backLink: {
    alignItems: 'center',
    paddingVertical: 8,
  },
});
