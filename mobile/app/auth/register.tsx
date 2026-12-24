import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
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
  SvgIconName,
} from '../../src/components/SvgIcons';
import { SkinProfileInfo, useAuth, UserInfo } from '../../src/context/AuthContext';
import { COLORS, crossShadow, FONTS, RADII, SPACING, USE_NATIVE_DRIVER } from '../../src/theme/tokens';
import { signInWithGoogleOAuth } from '../../src/utils/googleAuth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERKS: Array<{ icon: SvgIconName; short: string; title: string; desc: string }> = [
  {
    icon: 'scan',
    short: 'Zone Scan',
    title: 'Smart Zone Analysis',
    desc: 'Cosmetic insights for T-zone, U-zone & under-eye.',
  },
  {
    icon: 'flower',
    short: 'AM/PM',
    title: 'Gentle K-Beauty Routines',
    desc: 'AM Protect & PM Repair steps tailored to sensitivities.',
  },
  {
    icon: 'shield',
    short: 'Private',
    title: 'Privacy First',
    desc: 'Photos are never saved without your explicit opt-in.',
  },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken, googleEnabled, googleClientId } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const errorShake = useRef(new Animated.Value(0)).current;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [focusedField, setFocusedField] = useState<'name' | 'email' | 'password' | null>(null);
  const [emailTouched, setEmailTouched] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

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

  const emailInvalid = emailTouched && email.trim().length > 0 && !EMAIL_RE.test(email.trim());
  const isFormReady =
    name.trim().length >= 2 && EMAIL_RE.test(email.trim()) && password.length >= 8 && termsAccepted;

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

  async function handleRegister() {
    setError('');
    setInfoMsg('');
    setEmailTouched(true);

    if (name.trim().length < 2) {
      showError('Please enter your name (at least 2 characters).');
      nameRef.current?.focus();
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      showError('Please enter a valid email address.');
      emailRef.current?.focus();
      return;
    }
    if (password.length < 8) {
      showError('Password must be at least 8 characters.');
      passwordRef.current?.focus();
      return;
    }
    if (!termsAccepted) {
      setTermsError(true);
      showError('Please accept the Terms of Use and Privacy Policy to continue.');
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
      showError(err instanceof Error ? err.message : 'Registration failed');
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
      showError('Google Client ID is missing. Check GOOGLE_CLIENT_ID in backend/.env.');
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
      showError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setGoogleLoading(false);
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
            <View style={[styles.cardWrap, isWide && styles.cardWrapWide]}>
              <View style={[styles.splitShell, isWide && styles.splitShellRow]}>
                {/* Compact mobile header strip vs. wide desktop split aside */}
                {isWide ? (
                  <View style={[styles.asidePanel, styles.asidePanelWide]}>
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
                            <SvgIcon name={p.icon} size={17} color={COLORS.deepAccent} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.perkTitle}>{p.title}</Text>
                            <Text style={styles.perkDesc}>{p.desc}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <View style={styles.compactBanner}>
                    <View style={styles.compactTopRow}>
                      <View style={styles.asideBadge}>
                        <Text style={styles.asideBadgeText}>K-BEAUTY COMPANION</Text>
                      </View>
                      <Text style={styles.compactTagline}>Glass skin starts here</Text>
                    </View>
                    <View style={styles.perkChipRow}>
                      {PERKS.map((p) => (
                        <View key={p.short} style={styles.perkChip}>
                          <View style={styles.perkChipIcon}>
                            <SvgIcon name={p.icon} size={13} color={COLORS.deepAccent} />
                          </View>
                          <Text style={styles.perkChipText} numberOfLines={1}>
                            {p.short}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Form Panel */}
                <View style={[styles.formPanel, isWide && styles.formPanelWide]}>
                  {/* Animated Sliding Segmented Toggle */}
                  <SlidingModeToggle
                    activeIndex={1}
                    labels={['Log In', 'Create Account']}
                    onSelect={(idx) => {
                      if (idx === 0) {
                        router.replace(
                          redirect
                            ? `/auth/login?redirect=${encodeURIComponent(redirect)}`
                            : '/auth/login'
                        );
                      }
                    }}
                  />

                  <View style={styles.headerText}>
                    <Text style={styles.title}>Create Your Account</Text>
                    <Text style={styles.subtitle}>
                      Takes less than a minute — personalized insights await.
                    </Text>
                  </View>

                  {Platform.OS === 'web' && googleEnabled ? (
                    <>
                      <View style={styles.socialRow}>
                        <SpringPressable
                          accessibilityLabel="Sign up with Google"
                          onPress={handleGoogleSignUp}
                          disabled={googleLoading}
                          style={styles.socialBtn}
                        >
                          {googleLoading ? (
                            <ActivityIndicator size="small" color={COLORS.deepAccent} />
                          ) : (
                            <>
                              <GoogleIcon />
                              <Text style={styles.socialBtnText}>Sign up with Google</Text>
                            </>
                          )}
                        </SpringPressable>
                      </View>

                      <View style={styles.dividerRow}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerLabel}>or sign up with email</Text>
                        <View style={styles.dividerLine} />
                      </View>
                    </>
                  ) : null}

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

                  {/* Full Name Field */}
                  <View style={styles.field}>
                    <Text style={styles.label}>Full Name</Text>
                    <Pressable
                      onPress={() => nameRef.current?.focus()}
                      style={[
                        styles.inputShell,
                        focusedField === 'name' && styles.inputShellFocused,
                      ]}
                    >
                      <View style={{ pointerEvents: 'none' }}>
                        <SvgIcon
                          name="person"
                          size={18}
                          color={
                            focusedField === 'name' ? COLORS.deepAccent : COLORS.textSecondary
                          }
                        />
                      </View>
                      <TextInput
                        ref={nameRef}
                        style={styles.input}
                        value={name}
                        onChangeText={(text) => {
                          setName(text);
                          if (error) setError('');
                        }}
                        onFocus={() => setFocusedField('name')}
                        onBlur={() => setFocusedField((prev) => (prev === 'name' ? null : prev))}
                        placeholder="Your name"
                        placeholderTextColor="#9D8D90"
                        editable
                        autoCapitalize="words"
                        autoCorrect={false}
                        autoComplete="name"
                        textContentType="name"
                        returnKeyType="next"
                        blurOnSubmit={false}
                        onSubmitEditing={() => emailRef.current?.focus()}
                        cursorColor={COLORS.deepAccent}
                        selectionColor={COLORS.blush}
                      />
                    </Pressable>
                  </View>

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
                        returnKeyType="next"
                        blurOnSubmit={false}
                        onSubmitEditing={() => passwordRef.current?.focus()}
                        cursorColor={COLORS.deepAccent}
                        selectionColor={COLORS.blush}
                      />
                    </Pressable>
                    {emailInvalid ? (
                      <Text style={styles.inlineError}>Please enter a valid email address.</Text>
                    ) : null}
                  </View>

                  {/* Password Field with Eye Toggle & Strength Meter */}
                  <View style={styles.field}>
                    <View style={styles.labelRow}>
                      <Text style={styles.label}>Password</Text>
                      <Text
                        style={[
                          styles.strengthText,
                          { color: password.length > 0 ? passwordStrength.color : COLORS.textSecondary },
                        ]}
                      >
                        {password.length > 0
                          ? `${passwordStrength.label} (${password.length}/8+)`
                          : 'Min 8 characters'}
                      </Text>
                    </View>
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
                        onBlur={() =>
                          setFocusedField((prev) => (prev === 'password' ? null : prev))
                        }
                        placeholder="Minimum 8 characters"
                        placeholderTextColor="#9D8D90"
                        editable
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="password-new"
                        textContentType="newPassword"
                        returnKeyType="done"
                        onSubmitEditing={handleRegister}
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

                  {/* Crisp Visible Font-Free Terms Checkbox + Modal Link */}
                  <View>
                    <RoseCheckbox
                      checked={termsAccepted}
                      hasError={termsError}
                      accessibilityLabel="Accept GwangLab Terms of Use and Privacy Policy"
                      onToggle={() => {
                        setTermsAccepted((v) => {
                          const next = !v;
                          if (next) setTermsError(false);
                          return next;
                        });
                        if (error.includes('Terms')) setError('');
                      }}
                    >
                      <Text style={styles.termsText}>
                        I accept the GwangLab{' '}
                        <Text
                          style={styles.termsLink}
                          onPress={() => setTermsModalOpen(true)}
                        >
                          Terms of Use &amp; Privacy Policy
                        </Text>{' '}
                        (cosmetic skincare insights only, not medical advice).
                      </Text>
                    </RoseCheckbox>
                    {termsError && !termsAccepted ? (
                      <Text style={styles.termsHint}>Please check the box above to continue.</Text>
                    ) : null}
                  </View>

                  {/* Primary Create Account CTA (visually muted until ready) */}
                  <SpringPressable
                    accessibilityLabel="Create Account"
                    onPress={handleRegister}
                    disabled={loading}
                    scaleTo={0.97}
                    style={[styles.ctaButton, !isFormReady && styles.ctaButtonMuted]}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.ctaText}>Create Account</Text>
                        <Text style={styles.ctaArrow}>→</Text>
                      </>
                    )}
                  </SpringPressable>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Tappable Terms & Privacy Preview Modal */}
      <Modal
        visible={termsModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setTermsModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <SvgIcon name="shield" size={20} color={COLORS.deepAccent} />
              <Text style={styles.modalTitle}>Terms &amp; Privacy Summary</Text>
            </View>
            <ScrollView style={{ maxHeight: 280 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalBody}>
                • <Text style={styles.modalBold}>Cosmetic Guidance Only:</Text> GwangLab provides
                visual cosmetic skincare insights from facial photos — it is not a medical device
                and does not diagnose, treat, or prevent any skin condition.
                {'\n\n'}• <Text style={styles.modalBold}>Photo Privacy:</Text> Analysis runs on
                GwangLab&apos;s server and photos are discarded immediately unless you explicitly
                opt in to retain a photo on a scan.
                {'\n\n'}• <Text style={styles.modalBold}>AI Companion:</Text> Only your skin
                profile, metric scores, and questions (never raw photos) are sent to Google Gemini
                when using AI features.
                {'\n\n'}• <Text style={styles.modalBold}>Full Control:</Text> You can export or
                permanently delete your account and all data anytime in Settings.
              </Text>
            </ScrollView>
            <View style={styles.modalActions}>
              <SpringPressable
                accessibilityLabel="Close terms modal"
                onPress={() => setTermsModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>Close</Text>
              </SpringPressable>
              <SpringPressable
                accessibilityLabel="Accept terms and close"
                onPress={() => {
                  setTermsAccepted(true);
                  setTermsError(false);
                  setTermsModalOpen(false);
                  if (error.includes('Terms')) setError('');
                }}
                style={styles.modalAcceptBtn}
              >
                <Text style={styles.modalAcceptText}>Accept &amp; Close</Text>
              </SpringPressable>
            </View>
          </View>
        </View>
      </Modal>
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
    maxWidth: 460,
  },
  cardWrapWide: {
    maxWidth: 880,
  },
  splitShell: {
    backgroundColor: 'rgba(255, 253, 251, 0.96)',
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EED6DF',
    ...crossShadow({ color: '#C47791', opacity: 0.14, radius: 20, offsetY: 10, elevation: 4 }),
  },
  splitShellRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  compactBanner: {
    backgroundColor: COLORS.blushSoft,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EED6DF',
    gap: 9,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactTagline: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  perkChipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  perkChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: '#EED6DF',
    borderRadius: RADII.pill,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  perkChipIcon: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: COLORS.blush,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  perkChipText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10.5,
    color: COLORS.textPrimary,
    flexShrink: 0,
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
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  asideBadgeText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 9.5,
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
    borderWidth: 1,
    borderColor: '#E8C5CF',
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
    padding: 18,
    gap: 11,
  },
  formPanelWide: {
    flex: 1.12,
    padding: 26,
  },
  headerText: { gap: 2 },
  title: {
    fontFamily: FONTS.heading,
    fontSize: 21,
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
  errorText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.danger },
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
  infoText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textPrimary },
  field: { gap: 4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  strengthText: { fontFamily: FONTS.bodySemi, fontSize: 11 },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.4,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 13,
    minHeight: 49,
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
  strengthTrack: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  termsText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  termsLink: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.deepAccent,
    textDecorationLine: 'underline',
  },
  termsHint: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.danger,
    marginLeft: 33,
    marginTop: 2,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(73, 59, 61, 0.45)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#EED6DF',
    gap: 12,
    ...crossShadow({ color: '#493B3D', opacity: 0.2, radius: 16, offsetY: 8, elevation: 8 }),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontFamily: FONTS.headingSemi,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  modalBody: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
  modalBold: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCloseBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.beige,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  modalAcceptBtn: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAcceptText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
});
