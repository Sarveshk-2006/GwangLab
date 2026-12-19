import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageStyle,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GwangLabLogo } from '../src/components/homepage/GwangLabLogo';
import { FadeInSection } from '../src/components/homepage/Interactive';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

const HERO_PORTRAIT = require('../assets/images/hero-scan-portrait.jpg');

const WEB_KEYFRAMES_CSS = `
@keyframes gwangOrbDriftA {
  0%, 100% { transform: translate3d(0px, 0px, 0) scale(1); border-radius: 54% 46% 52% 48% / 48% 54% 46% 52%; }
  50% { transform: translate3d(28px, 22px, 0) scale(1.07); border-radius: 46% 54% 48% 52% / 54% 46% 52% 48%; }
}
@keyframes gwangOrbDriftB {
  0%, 100% { transform: translate3d(0px, 0px, 0) scale(1); border-radius: 48% 52% 44% 56% / 52% 46% 54% 48%; }
  50% { transform: translate3d(-26px, -18px, 0) scale(1.06); border-radius: 56% 44% 52% 48% / 46% 54% 48% 52%; }
}
@keyframes gwangGradShift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}
@keyframes gwangCtaSweep {
  0% { transform: translateX(-140%) skewX(-20deg); opacity: 0; }
  30% { opacity: 0.55; }
  100% { transform: translateX(260%) skewX(-20deg); opacity: 0; }
}
.gwang-bg-gradient {
  background: linear-gradient(125deg, #FFF9F5 0%, #FCEEF2 38%, #FBE8DF 70%, #FFFDFB 100%);
  background-size: 200% 200%;
  animation: gwangGradShift 18s ease-in-out infinite;
}
.gwang-orb-a {
  animation: gwangOrbDriftA 16s ease-in-out infinite;
  filter: blur(52px);
}
.gwang-orb-b {
  animation: gwangOrbDriftB 20s ease-in-out infinite;
  filter: blur(56px);
}
.gwang-hero-glow {
  filter: blur(44px);
}
.gwang-cta-sweep {
  animation: gwangCtaSweep 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@media (prefers-reduced-motion: reduce) {
  .gwang-bg-gradient, .gwang-orb-a, .gwang-orb-b, .gwang-cta-sweep {
    animation: none !important;
  }
}
`;

export default function WelcomeLandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { width, height } = useWindowDimensions();

  const isCompact = width < 520;
  const cardWidth = Math.min(470, width - SPACING.lg * 2);
  const cardHeight = Math.max(490, Math.min(600, height - 150));

  const [cardHovered, setCardHovered] = useState(false);
  const [ctaHovered, setCtaHovered] = useState(false);
  const [ctaActive, setCtaActive] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [loginHovered, setLoginHovered] = useState(false);
  const [signupHovered, setSignupHovered] = useState(false);

  // Desktop mouse-following gradient & subtle parallax (disabled on touch & reduced-motion)
  const [cursor, setCursor] = useState<{ x: number; y: number; nx: number; ny: number } | null>(
    null
  );
  const [allowMouseFx, setAllowMouseFx] = useState(false);

  // Inject CSS keyframes once on web and detect fine pointer + reduced motion
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const styleId = 'gwanglab-landing-keyframes';
    if (!document.getElementById(styleId)) {
      const styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent = WEB_KEYFRAMES_CSS;
      document.head.appendChild(styleEl);
    }

    const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setAllowMouseFx(finePointer && !reducedMotion);
  }, []);

  // Scanning line & corner pulse animations
  const scanAnim = useRef(new Animated.Value(0)).current;
  const cornerPulse = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const reducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      if (reducedMotion) return;
    }

    const beamLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        }),
        Animated.timing(scanAnim, {
          toValue: 0,
          duration: 3000,
          useNativeDriver: true,
        }),
      ])
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(cornerPulse, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(cornerPulse, {
          toValue: 0.55,
          duration: 1800,
          useNativeDriver: true,
        }),
      ])
    );

    beamLoop.start();
    pulseLoop.start();
    return () => {
      beamLoop.stop();
      pulseLoop.stop();
    };
  }, [cornerPulse, scanAnim]);

  const scanTranslateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [30, cardHeight - 210],
  });

  function handleMouseMove(e: unknown) {
    if (!allowMouseFx || Platform.OS !== 'web') return;
    const evt = e as { nativeEvent?: { pageX?: number; pageY?: number } };
    const px = evt?.nativeEvent?.pageX;
    const py = evt?.nativeEvent?.pageY;
    if (typeof px !== 'number' || typeof py !== 'number') return;
    const nx = (px / Math.max(1, width) - 0.5) * 2; // -1..1
    const ny = (py / Math.max(1, height) - 0.5) * 2; // -1..1
    setCursor({ x: px, y: py, nx, ny });
  }

  function handleStartScan() {
    if (navigating) return;
    setNavigating(true);
    setTimeout(() => {
      if (user) {
        router.push('/(tabs)/scan');
      } else {
        router.push('/auth/login?redirect=/(tabs)/scan');
      }
      setNavigating(false);
    }, 140);
  }

  const webBgProps =
    Platform.OS === 'web'
      ? ({
          className: 'gwang-bg-gradient',
          onMouseMove: handleMouseMove,
          onMouseLeave: () => setCursor(null),
        } as Record<string, unknown>)
      : {};

  const parallaxA =
    allowMouseFx && cursor
      ? { transform: [{ translateX: cursor.nx * 14 }, { translateY: cursor.ny * 10 }] }
      : undefined;
  const parallaxB =
    allowMouseFx && cursor
      ? { transform: [{ translateX: -cursor.nx * 18 }, { translateY: -cursor.ny * 12 }] }
      : undefined;

  return (
    <SafeAreaView style={styles.safe} {...webBgProps}>
      {/* Slowly drifting blurred pastel pink & ivory gradient blobs */}
      <View
        pointerEvents="none"
        style={[styles.orbTop, parallaxA]}
        {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-a' } as Record<string, unknown>) : {})}
      />
      <View
        pointerEvents="none"
        style={[styles.orbBottom, parallaxB]}
        {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-b' } as Record<string, unknown>) : {})}
      />
      <View
        pointerEvents="none"
        style={[styles.translucentBlob]}
        {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-a' } as Record<string, unknown>) : {})}
      />

      {/* Mouse-following soft blush radial glow on desktop */}
      {Platform.OS === 'web' && allowMouseFx && cursor && (
        <View
          pointerEvents="none"
          style={
            {
              position: 'fixed',
              left: cursor.x - 210,
              top: cursor.y - 210,
              width: 420,
              height: 420,
              borderRadius: 210,
              backgroundImage:
                'radial-gradient(circle, rgba(245,220,227,0.48) 0%, rgba(251,232,223,0.22) 45%, rgba(255,249,245,0) 72%)',
              transition: 'left 120ms ease-out, top 120ms ease-out',
              zIndex: 0,
            } as unknown as ViewStyle
          }
        />
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Clean Navbar */}
        <View style={styles.navbar}>
          <Pressable
            onPress={() => router.replace('/welcome')}
            accessibilityRole="button"
            accessibilityLabel="GwangLab"
            style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined}
          >
            <GwangLabLogo showTagline={!isCompact} compact={isCompact} />
          </Pressable>

          <View style={styles.navActions}>
            {user ? (
              <Pressable
                onPress={() => router.push('/(tabs)/home')}
                onHoverIn={() => setSignupHovered(true)}
                onHoverOut={() => setSignupHovered(false)}
                style={[
                  styles.signupBtn,
                  Platform.OS === 'web'
                    ? ({
                        transition: 'transform 250ms ease, box-shadow 250ms ease, background-color 250ms ease',
                        cursor: 'pointer',
                      } as unknown as ViewStyle)
                    : undefined,
                  signupHovered && {
                    backgroundColor: COLORS.deepAccent,
                    transform: [{ scale: 1.03 }],
                  },
                ]}
              >
                <Text style={styles.signupText}>Dashboard</Text>
              </Pressable>
            ) : (
              <>
                <Pressable
                  onPress={() => router.push('/auth/login')}
                  onHoverIn={() => setLoginHovered(true)}
                  onHoverOut={() => setLoginHovered(false)}
                  style={[
                    styles.loginBtn,
                    Platform.OS === 'web'
                      ? ({
                          transition:
                            'background-color 250ms ease, border-color 250ms ease, transform 250ms ease',
                          cursor: 'pointer',
                        } as unknown as ViewStyle)
                      : undefined,
                    loginHovered && {
                      backgroundColor: COLORS.blushSoft,
                      borderColor: COLORS.accent,
                      transform: [{ translateY: -1 }],
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.loginText,
                      Platform.OS === 'web'
                        ? ({ transition: 'color 250ms ease' } as unknown as ViewStyle)
                        : undefined,
                      loginHovered && { color: COLORS.deepAccent },
                    ]}
                  >
                    Login
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push('/auth/register')}
                  onHoverIn={() => setSignupHovered(true)}
                  onHoverOut={() => setSignupHovered(false)}
                  style={[
                    styles.signupBtn,
                    Platform.OS === 'web'
                      ? ({
                          transition:
                            'transform 250ms ease, box-shadow 250ms ease, background-color 250ms ease',
                          cursor: 'pointer',
                        } as unknown as ViewStyle)
                      : undefined,
                    signupHovered && {
                      backgroundColor: COLORS.deepAccent,
                      transform: [{ scale: 1.03 }],
                      shadowColor: COLORS.accent,
                      shadowOpacity: 0.28,
                      shadowRadius: 12,
                      shadowOffset: { width: 0, height: 4 },
                    },
                  ]}
                >
                  <Text style={styles.signupText}>Create Account</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        {/* Centered Single Large Skincare Hero Card */}
        <View style={styles.heroStage}>
          {/* Soft Ambient Lighting Behind the Hero Image */}
          <View
            pointerEvents="none"
            style={[
              styles.heroAmbientGlow,
              { width: cardWidth + 56, height: cardHeight + 36 },
              allowMouseFx && cursor
                ? { transform: [{ translateX: cursor.nx * 8 }, { translateY: cursor.ny * 8 }] }
                : undefined,
            ]}
            {...(Platform.OS === 'web'
              ? ({ className: 'gwang-hero-glow' } as Record<string, unknown>)
              : {})}
          />

          <FadeInSection delay={60}>
            <Pressable
              onHoverIn={() => setCardHovered(true)}
              onHoverOut={() => setCardHovered(false)}
              style={[
                styles.heroCard,
                { width: cardWidth, height: cardHeight },
                Platform.OS === 'web'
                  ? ({
                      transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 320ms ease',
                    } as unknown as ViewStyle)
                  : undefined,
                cardHovered &&
                  Platform.OS === 'web' && {
                    transform: [{ translateY: -3 }],
                    shadowOpacity: 0.24,
                    shadowRadius: 32,
                  },
              ]}
            >
              {/* Close-up Glowing Skincare Portrait with Gentle Zoom */}
              <Image
                source={HERO_PORTRAIT}
                resizeMode="cover"
                style={[
                  styles.portrait,
                  Platform.OS === 'web'
                    ? ({
                        transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                        transform: [{ scale: cardHovered ? 1.04 : 1 }],
                      } as unknown as ImageStyle)
                    : undefined,
                ]}
              />

              {/* Animated Scanning Corner Indicators & Subtle Sweeping Scan Line */}
              <Animated.View
                style={[styles.scanFrame, { opacity: cornerPulse }]}
                pointerEvents="none"
              >
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />

                <Animated.View
                  style={[
                    styles.scanLine,
                    { transform: [{ translateY: scanTranslateY }] },
                  ]}
                />
              </Animated.View>

              {/* Translucent Warm Ivory Glass Content Panel */}
              <View style={styles.glassPanel}>
                <Text style={styles.heading}>Launch your smart skin scan.</Text>
                <Text style={styles.description}>
                  Get personalized skin insights and a routine made for you.
                </Text>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Start Skin Scan"
                  onPress={handleStartScan}
                  onPressIn={() => setCtaActive(true)}
                  onPressOut={() => setCtaActive(false)}
                  onHoverIn={() => setCtaHovered(true)}
                  onHoverOut={() => {
                    setCtaHovered(false);
                    setCtaActive(false);
                  }}
                  style={[
                    styles.ctaButton,
                    Platform.OS === 'web'
                      ? ({
                          backgroundImage: ctaHovered
                            ? 'linear-gradient(135deg, #C47791 0%, #9E536F 100%)'
                            : 'linear-gradient(135deg, #D58FA6 0%, #C47791 100%)',
                          transition:
                            'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms ease, background-image 280ms ease',
                          cursor: 'pointer',
                        } as unknown as ViewStyle)
                      : undefined,
                    ctaHovered && {
                      transform: [{ scale: 1.05 }],
                      shadowColor: '#C47791',
                      shadowOpacity: 0.55,
                      shadowRadius: 22,
                      shadowOffset: { width: 0, height: 8 },
                    },
                    ctaActive && {
                      transform: [{ scale: 0.97 }],
                      shadowOpacity: 0.25,
                      shadowRadius: 8,
                    },
                  ]}
                >
                  {/* Subtle Highlight Sweep on Hover */}
                  {Platform.OS === 'web' && ctaHovered && (
                    <View
                      pointerEvents="none"
                      style={styles.ctaSweep}
                      {...({ className: 'gwang-cta-sweep' } as Record<string, unknown>)}
                    />
                  )}

                  {navigating ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Text style={styles.ctaText}>Start Skin Scan</Text>
                      <View
                        style={
                          Platform.OS === 'web'
                            ? ({
                                transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                                transform: [{ translateX: ctaHovered ? 5 : 0 }],
                              } as unknown as ViewStyle)
                            : undefined
                        }
                      >
                        <Text style={styles.ctaArrow}>→</Text>
                      </View>
                    </>
                  )}
                </Pressable>
              </View>
            </Pressable>
          </FadeInSection>
        </View>
      </ScrollView>
    </SafeAreaView>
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
    top: -110,
    left: -80,
    width: 390,
    height: 390,
    borderRadius: 195,
    backgroundColor: COLORS.blush,
    opacity: 0.65,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -130,
    right: -80,
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: COLORS.peach,
    opacity: 0.72,
  },
  translucentBlob: {
    position: 'absolute',
    top: '36%',
    right: '14%',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(245, 220, 227, 0.45)',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  navbar: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    zIndex: 10,
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loginBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: '#E8C5CF',
    backgroundColor: 'rgba(255, 253, 251, 0.88)',
  },
  loginText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  signupBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  signupText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: '#FFFFFF',
  },
  heroStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    position: 'relative',
  },
  heroAmbientGlow: {
    position: 'absolute',
    borderRadius: 48,
    backgroundColor: 'rgba(245, 220, 227, 0.65)',
  },
  heroCard: {
    borderRadius: 32,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.blushSoft,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 253, 251, 0.92)',
    shadowColor: '#C47791',
    shadowOpacity: 0.18,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  portrait: {
    width: '100%',
    height: '100%',
  },
  scanFrame: {
    ...StyleSheet.absoluteFillObject,
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: 'rgba(255, 249, 245, 0.92)',
  },
  cornerTL: { top: 24, left: 24, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 8 },
  cornerTR: { top: 24, right: 24, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 8 },
  cornerBL: { bottom: 204, left: 24, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 204, right: 24, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 8 },
  scanLine: {
    marginHorizontal: 30,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 249, 245, 0.78)',
    shadowColor: '#F5DCE3',
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  glassPanel: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    borderRadius: 24,
    padding: 20,
    backgroundColor: 'rgba(255, 249, 245, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    gap: 8,
    ...(Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(16px)' } as unknown as ViewStyle)
      : {}),
  },
  heading: {
    fontFamily: FONTS.headingSemi,
    fontSize: 23,
    lineHeight: 29,
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
  },
  description: {
    fontFamily: FONTS.body,
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  ctaButton: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 184,
    minHeight: 46,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.accent,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: RADII.pill,
    shadowColor: '#C47791',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  ctaSweep: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 64,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  ctaText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 14,
    color: '#FFFFFF',
  },
  ctaArrow: {
    fontFamily: FONTS.headingSemi,
    fontSize: 15,
    color: '#FFFFFF',
  },
});
