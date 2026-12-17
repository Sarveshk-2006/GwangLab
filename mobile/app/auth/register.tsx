import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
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
  useWindowDimensions,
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

const PERKS = [
  {
    icon: 'scan-outline' as const,
    title: 'Smart Zone Analysis',
    desc: 'Cosmetic insights for T-zone, U-zone & under-eye.',
  },
  {
    icon: 'flower-outline' as const,
    title: 'Gentle K-Beauty Routines',
    desc: 'AM Protect & PM Repair steps tailored to sensitivities.',
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Privacy First',
    desc: 'On-device analysis; photos never saved without opt-in.',
  },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken, googleEnabled, googleClientId } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [focusedField, setFocusedField] = useState<'name' | 'email' | 'password' | null>(null);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Hover & active states
  const [ctaHovered, setCtaHovered] = useState(false);
  const [ctaActive, setCtaActive] = useState(false);
  const [googleHovered, setGoogleHovered] = useState(false);
  const [appleHovered, setAppleHovered] = useState(false);

  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: '', color: COLORS.border };
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score++;
    if (score <= 1) return { score: 1, label: 'Weak', color: COLORS.danger };
    if (score === 2) return { score: 2, label: 'Good', color: COLORS.warning };
    return { score: 3, label: 'Strong', color: COLORS.successText };
  }, [password]);

  async function handleRegister() {
    setError('');
    setInfoMsg('');
    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms of Use and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserInfo;
        skinProfile: SkinProfileInfo | null;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          termsAccepted: true,
        }),
      });

      await signInWithToken(res.token, res.user, res.skinProfile);
      if (redirect && redirect.startsWith('/')) {
        router.replace(redirect as '/(tabs)/scan');
      } else {
        router.replace('/onboarding');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignUp() {
    setError('');
    setInfoMsg('');
    const clientId = googleClientId || process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || null;
    if (!googleEnabled && !clientId) {
      setInfoMsg(
        'Google Sign-Up is not configured. Add GOOGLE_CLIENT_ID in backend/.env to enable live Google OAuth.'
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
      if (redirect && redirect.startsWith('/')) {
        router.replace(redirect as '/(tabs)/scan');
      } else if (!res.skinProfile || !res.skinProfile.onboardingCompleted) {
        router.replace('/onboarding');
      } else {
        router.replace('/(tabs)/home');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  function handleAppleSignUp() {
    setError('');
    setInfoMsg(
      'Sign up with Apple is available on iOS builds once Apple Developer credentials are configured.'
    );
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
            <FadeInSection
              delay={40}
              style={[styles.cardWrap, isWide && styles.cardWrapWide]}
            >
              <View style={[styles.splitShell, isWide && styles.splitShellRow]}>
                {/* Left Blush Accent Panel (distinct from Login layout) */}
                <View style={[styles.asidePanel, isWide && styles.asidePanelWide]}>
                  <View style={styles.asideBadge}>
                    <Text style={styles.asideBadgeText}>K-BEAUTY COMPANION</Text>
                  </View>
                  <Text style={styles.asideTitle}>Begin Your Glass Skin Ritual.</Text>
                  <Text style={styles.asideSub}>
                    Join GwangLab to unlock personalized cosmetic skin insights and gentle daily
                    routines.
                  </Text>

                  <View style={styles.perksList}>
                    {PERKS.map((p) => (
                      <View key={p.title} style={styles.perkRow}>
                        <View style={styles.perkIcon}>
                          <Ionicons name={p.icon} size={17} color={COLORS.deepAccent} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.perkTitle}>{p.title}</Text>
                          <Text style={styles.perkDesc}>{p.desc}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Right Form Panel */}
                <View style={[styles.formPanel, isWide && styles.formPanelWide]}>
                  {/* Interactive Mode Switcher */}
                  <View style={styles.tabRow}>
                    <Pressable
                      onPress={() =>
                        router.replace(
                          redirect
                            ? `/auth/login?redirect=${encodeURIComponent(redirect)}`
                            : '/auth/login'
                        )
                      }
                      style={[
                        styles.tabBtn,
                        Platform.OS === 'web'
                          ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                          : undefined,
                      ]}
                    >
                      <Text style={styles.tabText}>Log In</Text>
                    </Pressable>
                    <View style={[styles.tabBtn, styles.tabBtnActive]}>
                      <Text style={styles.tabTextActive}>Create Account</Text>
                    </View>
                  </View>

                  <View style={styles.headerText}>
                    <Text style={styles.title}>Create Your Account</Text>
                    <Text style={styles.subtitle}>
                      Start with a quick sign-up — takes less than a minute.
                    </Text>
                  </View>

                  {/* Social Sign-Up Options at Top for Quick Onboarding */}
                  <View style={styles.socialRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Sign up with Google"
                      onPress={handleGoogleSignUp}
                      disabled={googleLoading}
                      onHoverIn={() => setGoogleHovered(true)}
                      onHoverOut={() => setGoogleHovered(false)}
                      style={[
                        styles.socialBtn,
                        Platform.OS === 'web'
                          ? ({
                              transition: 'background-color 200ms ease, border-color 200ms ease',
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
                          <Text style={styles.socialBtnText}>Google</Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Sign up with Apple"
                      onPress={handleAppleSignUp}
                      onHoverIn={() => setAppleHovered(true)}
                      onHoverOut={() => setAppleHovered(false)}
                      style={[
                        styles.socialBtn,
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
                      <Text style={styles.socialBtnText}>Apple</Text>
                    </Pressable>
                  </View>

                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerLabel}>or sign up with email</Text>
                    <View style={styles.dividerLine} />
                  </View>

                  {error ? (
                    <View style={styles.errorBox}>
                      <Ionicons name="alert-circle-outline" size={18} color={COLORS.danger} />
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  ) : null}

                  {infoMsg ? (
                    <View style={styles.infoBox}>
                      <Ionicons
                        name="information-circle-outline"
                        size={18}
                        color={COLORS.deepAccent}
                      />
                      <Text style={styles.infoText}>{infoMsg}</Text>
                    </View>
                  ) : null}

                  {/* Name Field */}
                  <View style={styles.field}>
                    <Text style={styles.label}>Full Name</Text>
                    <View
                      style={[
                        styles.inputShell,
                        focusedField === 'name' && styles.inputShellFocused,
                      ]}
                    >
                      <Ionicons
                        name="person-outline"
                        size={18}
                        color={focusedField === 'name' ? COLORS.deepAccent : COLORS.textSecondary}
                      />
                      <TextInput
                        style={styles.input}
                        value={name}
                        onChangeText={setName}
                        onFocus={() => setFocusedField('name')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="Your name"
                        placeholderTextColor={COLORS.textSecondary}
                      />
                    </View>
                  </View>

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

                  {/* Password Field with Strength Meter */}
                  <View style={styles.field}>
                    <View style={styles.labelRow}>
                      <Text style={styles.label}>Password</Text>
                      {password.length > 0 && (
                        <Text style={[styles.strengthText, { color: passwordStrength.color }]}>
                          {passwordStrength.label}
                        </Text>
                      )}
                    </View>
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
                        placeholder="Minimum 8 characters"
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
                    {password.length > 0 && (
                      <View style={styles.strengthTrack}>
                        {[1, 2, 3].map((idx) => (
                          <View
                            key={idx}
                            style={[
                              styles.strengthBar,
                              {
                                backgroundColor:
                                  passwordStrength.score >= idx
                                    ? passwordStrength.color
                                    : COLORS.border,
                              },
                            ]}
                          />
                        ))}
                      </View>
                    )}
                  </View>

                  {/* Terms Checkbox */}
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: termsAccepted }}
                    onPress={() => setTermsAccepted((v) => !v)}
                    style={[
                      styles.termsRow,
                      Platform.OS === 'web'
                        ? ({ cursor: 'pointer' } as unknown as ViewStyle)
                        : undefined,
                    ]}
                  >
                    <Ionicons
                      name={termsAccepted ? 'checkbox' : 'square-outline'}
                      size={21}
                      color={termsAccepted ? COLORS.deepAccent : COLORS.textSecondary}
                    />
                    <Text style={styles.termsText}>
                      I accept the GwangLab Terms of Use and Privacy Policy (cosmetic skincare
                      insights only, not medical advice).
                    </Text>
                  </Pressable>

                  {/* Primary Create Account CTA */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create Account"
                    onPress={handleRegister}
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
                        <Text style={styles.ctaText}>Create Account</Text>
                        <Text style={styles.ctaArrow}>→</Text>
                      </>
                    )}
                  </Pressable>
                </View>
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
    maxWidth: 460,
  },
  cardWrapWide: {
    maxWidth: 880,
  },
  splitShell: {
    backgroundColor: 'rgba(255, 253, 251, 0.94)',
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EED6DF',
    shadowColor: '#C47791',
    shadowOpacity: 0.14,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  splitShellRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  asidePanel: {
    backgroundColor: COLORS.blushSoft,
    padding: 22,
    borderBottomWidth: 1,
    borderBottomColor: '#EED6DF',
    gap: 12,
  },
  asidePanelWide: {
    flex: 0.92,
    padding: 28,
    justifyContent: 'center',
    borderBottomWidth: 0,
    borderRightWidth: 1,
    borderRightColor: '#EED6DF',
  },
  asideBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.blush,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  asideBadgeText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 10,
    letterSpacing: 0.9,
    color: COLORS.deepAccent,
  },
  asideTitle: {
    fontFamily: FONTS.heading,
    fontSize: 24,
    lineHeight: 31,
    color: COLORS.textPrimary,
  },
  asideSub: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  perksList: {
    gap: 12,
    marginTop: 6,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  perkIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkTitle: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  perkDesc: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  formPanel: {
    padding: 22,
    gap: 12,
  },
  formPanelWide: {
    flex: 1.12,
    padding: 26,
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
  headerText: { gap: 2 },
  title: {
    fontFamily: FONTS.heading,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  socialRow: {
    flexDirection: 'row',
    gap: 10,
  },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    minHeight: 42,
    paddingHorizontal: 14,
  },
  socialBtnHover: {
    backgroundColor: COLORS.blushSoft,
    borderColor: COLORS.accent,
  },
  socialBtnText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.textPrimary,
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
    fontSize: 11.5,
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
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  strengthText: { fontFamily: FONTS.bodySemi, fontSize: 11.5 },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    minHeight: 46,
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
    paddingVertical: 9,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : {}),
  },
  strengthTrack: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 3,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  termsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 2,
  },
  termsText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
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
});
