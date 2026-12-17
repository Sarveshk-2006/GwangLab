import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { apiRequest } from '../../src/api/client';
import { GwangLabLogo } from '../../src/components/homepage/GwangLabLogo';
import { FadeInSection } from '../../src/components/homepage/Interactive';
import { SkinProfileInfo, useAuth, UserInfo } from '../../src/context/AuthContext';
import { signInWithGoogleOAuth } from '../../src/utils/googleAuth';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

const REMEMBER_EMAIL_KEY = 'gwanglab_remember_email';

export default function LoginScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken, googleEnabled, googleClientId } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | 'code' | 'newPass' | null>(
    null
  );

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Hover states for web micro-interactions
  const [ctaHovered, setCtaHovered] = useState(false);
  const [ctaActive, setCtaActive] = useState(false);
  const [googleHovered, setGoogleHovered] = useState(false);
  const [appleHovered, setAppleHovered] = useState(false);
  const [codeHovered, setCodeHovered] = useState(false);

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
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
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
      setError(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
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
      setError('Google Client ID is missing. Check GOOGLE_CLIENT_ID in backend/.env.');
      return;
    }

    setGoogleLoading(true);
    try {
      const res = await signInWithGoogleOAuth(clientId);
      await signInWithToken(res.token, res.user, res.skinProfile);
      navigateAfterAuth(res.skinProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  function handleAppleSignIn() {
    setError('');
    setInfoMsg(
      'Sign in with Apple is available on iOS builds once Apple Developer credentials are configured.'
    );
  }

  async function handleSendReset() {
    setError('');
    setInfoMsg('');
    if (!email.trim()) {
      setError('Enter your account email first.');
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
      setError(err instanceof Error ? err.message : 'Could not send reset code');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset() {
    setError('');
    if (!resetToken.trim() || newPassword.length < 8) {
      setError('Enter the reset code and a new password (8+ characters).');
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
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Soft pastel pink & peach ambient background */}
      <View style={styles.orbTop} pointerEvents="none" />
      <View style={styles.orbBottom} pointerEvents="none" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top bar back to landing page */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.replace('/welcome')}
              accessibilityRole="button"
              accessibilityLabel="Back to GwangLab Home"
              style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined}
            >
              <GwangLabLogo />
            </Pressable>
          </View>

          <View style={styles.centerStage}>
            <FadeInSection delay={40} style={styles.cardWrap}>
              <View style={styles.glassCard}>
                {/* Interactive Mode Switcher: Log In / Create Account */}
                {!resetMode && (
                  <View style={styles.tabRow}>
                    <View style={[styles.tabBtn, styles.tabBtnActive]}>
                      <Text style={styles.tabTextActive}>Log In</Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        router.replace(
                          redirect
                            ? `/auth/register?redirect=${encodeURIComponent(redirect)}`
                            : '/auth/register'
                        )
                      }
                      style={[
                        styles.tabBtn,
                        Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined,
                      ]}
                    >
                      <Text style={styles.tabText}>Create Account</Text>
                    </Pressable>
                  </View>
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
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={COLORS.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                {infoMsg ? (
                  <View style={styles.infoBox}>
                    <Ionicons name="information-circle-outline" size={18} color={COLORS.deepAccent} />
                    <Text style={styles.infoText}>{infoMsg}</Text>
                  </View>
                ) : null}

                {/* Email Field */}
                <View style={styles.field}>
                  <Text style={styles.label}>Email Address</Text>
                  <View
                    style={[
                      styles.inputShell,
                      focusedField === 'email' && styles.inputShellFocused,
                    ]}
                  >
                    <Ionicons
                      name="mail-outline"
                      size={18}
                      color={focusedField === 'email' ? COLORS.deepAccent : COLORS.textSecondary}
                    />
                    <TextInput
                      style={styles.input}
                      value={email}
                      onChangeText={setEmail}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="you@example.com"
                      placeholderTextColor={COLORS.textSecondary}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                  </View>
                </View>

                {!resetMode ? (
                  <>
                    {/* Password Field with Visibility Toggle */}
                    <View style={styles.field}>
                      <Text style={styles.label}>Password</Text>
                      <View
                        style={[
                          styles.inputShell,
                          focusedField === 'password' && styles.inputShellFocused,
                        ]}
                      >
                        <Ionicons
                          name="lock-closed-outline"
                          size={18}
                          color={
                            focusedField === 'password' ? COLORS.deepAccent : COLORS.textSecondary
                          }
                        />
                        <TextInput
                          style={styles.input}
                          value={password}
                          onChangeText={setPassword}
                          onFocus={() => setFocusedField('password')}
                          onBlur={() => setFocusedField(null)}
                          placeholder="Enter your password"
                          placeholderTextColor={COLORS.textSecondary}
                          secureTextEntry={!showPassword}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                          onPress={() => setShowPassword((v) => !v)}
                          hitSlop={8}
                          style={
                            Platform.OS === 'web'
                              ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                              : undefined
                          }
                        >
                          <Ionicons
                            name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                            size={19}
                            color={COLORS.textSecondary}
                          />
                        </Pressable>
                      </View>
                    </View>

                    {/* Remember Me & Forgot Password Row */}
                    <View style={styles.optionsRow}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: rememberMe }}
                        onPress={() => setRememberMe((v) => !v)}
                        style={[
                          styles.rememberRow,
                          Platform.OS === 'web'
                            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                            : undefined,
                        ]}
                      >
                        <Ionicons
                          name={rememberMe ? 'checkbox' : 'square-outline'}
                          size={19}
                          color={rememberMe ? COLORS.deepAccent : COLORS.textSecondary}
                        />
                        <Text style={styles.rememberText}>Remember email</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setResetMode(true);
                          setError('');
                          setInfoMsg('');
                        }}
                        style={
                          Platform.OS === 'web'
                            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                            : undefined
                        }
                      >
                        <Text style={styles.forgotText}>Forgot password?</Text>
                      </Pressable>
                    </View>

                    {/* Primary Interactive Log In Button */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Log In"
                      onPress={handleLogin}
                      onPressIn={() => setCtaActive(true)}
                      onPressOut={() => setCtaActive(false)}
                      onHoverIn={() => setCtaHovered(true)}
                      onHoverOut={() => {
                        setCtaHovered(false);
                        setCtaActive(false);
                      }}
                      disabled={loading}
                      style={[
                        styles.ctaButton,
                        Platform.OS === 'web'
                          ? ({
                              backgroundImage: ctaHovered
                                ? 'linear-gradient(135deg, #C47791 0%, #9E536F 100%)'
                                : 'linear-gradient(135deg, #D58FA6 0%, #C47791 100%)',
                              transition:
                                'transform 250ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 250ms ease',
                              cursor: 'pointer',
                            } as unknown as ViewStyle)
                          : undefined,
                        ctaHovered && {
                          transform: [{ scale: 1.02 }],
                          shadowColor: '#C47791',
                          shadowOpacity: 0.45,
                          shadowRadius: 18,
                          shadowOffset: { width: 0, height: 6 },
                        },
                        ctaActive && { transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Text style={styles.ctaText}>Log In</Text>
                          <Text style={styles.ctaArrow}>→</Text>
                        </>
                      )}
                    </Pressable>

                    {/* Divider */}
                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerLabel}>or continue with</Text>
                      <View style={styles.dividerLine} />
                    </View>

                    {/* Social & Additional Sign-In Options */}
                    <View style={styles.socialStack}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Sign in with Google"
                        onPress={handleGoogleSignIn}
                        disabled={googleLoading}
                        onHoverIn={() => setGoogleHovered(true)}
                        onHoverOut={() => setGoogleHovered(false)}
                        style={[
                          styles.socialBtn,
                          Platform.OS === 'web'
                            ? ({
                                transition:
                                  'background-color 200ms ease, border-color 200ms ease, transform 200ms ease',
                                cursor: 'pointer',
                              } as unknown as ViewStyle)
                            : undefined,
                          googleHovered && styles.socialBtnHover,
                        ]}
                      >
                        {googleLoading ? (
                          <ActivityIndicator size="small" color={COLORS.deepAccent} />
                        ) : (
                          <>
                            <GoogleIcon />
                            <Text style={styles.socialBtnText}>Sign in with Google</Text>
                          </>
                        )}
                      </Pressable>

                      <View style={styles.secondaryOptionsRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Sign in with Apple"
                          onPress={handleAppleSignIn}
                          onHoverIn={() => setAppleHovered(true)}
                          onHoverOut={() => setAppleHovered(false)}
                          style={[
                            styles.miniOptionBtn,
                            Platform.OS === 'web'
                              ? ({
                                  transition: 'background-color 200ms ease, border-color 200ms ease',
                                  cursor: 'pointer',
                                } as unknown as ViewStyle)
                              : undefined,
                            appleHovered && styles.socialBtnHover,
                          ]}
                        >
                          <Ionicons name="logo-apple" size={18} color={COLORS.textPrimary} />
                          <Text style={styles.miniOptionText}>Apple</Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Reset with Email Code"
                          onPress={() => {
                            setResetMode(true);
                            setError('');
                            setInfoMsg('');
                          }}
                          onHoverIn={() => setCodeHovered(true)}
                          onHoverOut={() => setCodeHovered(false)}
                          style={[
                            styles.miniOptionBtn,
                            Platform.OS === 'web'
                              ? ({
                                  transition: 'background-color 200ms ease, border-color 200ms ease',
                                  cursor: 'pointer',
                                } as unknown as ViewStyle)
                              : undefined,
                            codeHovered && styles.socialBtnHover,
                          ]}
                        >
                          <Ionicons name="key-outline" size={17} color={COLORS.deepAccent} />
                          <Text style={styles.miniOptionText}>Email Code</Text>
                        </Pressable>
                      </View>
                    </View>
                  </>
                ) : (
                  <>
                    {!resetSent ? (
                      <Pressable
                        onPress={handleSendReset}
                        disabled={loading}
                        style={[
                          styles.ctaButton,
                          Platform.OS === 'web'
                            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                            : undefined,
                        ]}
                      >
                        {loading ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text style={styles.ctaText}>Send Reset Code</Text>
                        )}
                      </Pressable>
                    ) : (
                      <>
                        <View style={styles.field}>
                          <Text style={styles.label}>Reset Code</Text>
                          <View
                            style={[
                              styles.inputShell,
                              focusedField === 'code' && styles.inputShellFocused,
                            ]}
                          >
                            <Ionicons name="key-outline" size={18} color={COLORS.textSecondary} />
                            <TextInput
                              style={styles.input}
                              value={resetToken}
                              onChangeText={setResetToken}
                              onFocus={() => setFocusedField('code')}
                              onBlur={() => setFocusedField(null)}
                              placeholder="8-character code"
                              placeholderTextColor={COLORS.textSecondary}
                              autoCapitalize="characters"
                            />
                          </View>
                        </View>

                        <View style={styles.field}>
                          <Text style={styles.label}>New Password</Text>
                          <View
                            style={[
                              styles.inputShell,
                              focusedField === 'newPass' && styles.inputShellFocused,
                            ]}
                          >
                            <Ionicons
                              name="lock-closed-outline"
                              size={18}
                              color={COLORS.textSecondary}
                            />
                            <TextInput
                              style={styles.input}
                              value={newPassword}
                              onChangeText={setNewPassword}
                              onFocus={() => setFocusedField('newPass')}
                              onBlur={() => setFocusedField(null)}
                              placeholder="Minimum 8 characters"
                              placeholderTextColor={COLORS.textSecondary}
                              secureTextEntry={!showPassword}
                            />
                          </View>
                        </View>

                        <Pressable
                          onPress={handleConfirmReset}
                          disabled={loading}
                          style={[
                            styles.ctaButton,
                            Platform.OS === 'web'
                              ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                              : undefined,
                          ]}
                        >
                          {loading ? (
                            <ActivityIndicator color="#FFFFFF" />
                          ) : (
                            <Text style={styles.ctaText}>Update Password</Text>
                          )}
                        </Pressable>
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
            </FadeInSection>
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
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
    position: 'relative',
    overflow: 'hidden',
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
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  topBar: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    paddingVertical: 16,
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 440,
  },
  glassCard: {
    backgroundColor: 'rgba(255, 253, 251, 0.92)',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: '#EED6DF',
    shadowColor: '#C47791',
    shadowOpacity: 0.14,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
    gap: 14,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.blushSoft,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.surface,
    shadowColor: '#C47791',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  tabText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    fontFamily: FONTS.headingSemi,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  headerText: { gap: 4 },
  title: {
    fontFamily: FONTS.heading,
    fontSize: 25,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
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
  field: { gap: 6 },
  label: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  inputShellFocused: {
    borderColor: COLORS.accent,
    backgroundColor: '#FFFFFF',
    shadowColor: '#C47791',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  input: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 10,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : {}),
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rememberText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    color: COLORS.textSecondary,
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
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    shadowColor: '#C47791',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    marginTop: 2,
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
    marginVertical: 2,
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
  socialBtnHover: {
    backgroundColor: COLORS.blushSoft,
    borderColor: COLORS.accent,
  },
  socialBtnText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  secondaryOptionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    minHeight: 42,
    paddingHorizontal: 12,
  },
  miniOptionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  backLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
});
