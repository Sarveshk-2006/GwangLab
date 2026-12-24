import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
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
import { SpringPressable } from '../src/components/SvgIcons';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, crossShadow, FONTS, RADII, SPACING, USE_NATIVE_DRIVER } from '../src/theme/tokens';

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
  const isNarrow = width < 420;
  const horizontalPad = isNarrow ? 14 : SPACING.lg;
  const cardWidth = Math.min(470, width - horizontalPad * 2);
  const cardHeight = Math.max(480, Math.min(600, height - 148));

  const [cardHovered, setCardHovered] = useState(false);
  const [ctaHovered, setCtaHovered] = useState(false);
  const [navigating, setNavigating] = useState(false);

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

  // Scanning beam, corner breathing pulse & glass panel entrance animations
  const scanAnim = useRef(new Animated.Value(0)).current;
  const cornerPulse = useRef(new Animated.Value(0.72)).current;
  const cornerScale = useRef(new Animated.Value(1)).current;
  const glassOpacity = useRef(new Animated.Value(0)).current;
  const glassSlide = useRef(new Animated.Value(22)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(glassOpacity, {
        toValue: 1,
        duration: 520,
        delay: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(glassSlide, {
        toValue: 0,
        friction: 8,
        tension: 110,
        delay: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [glassOpacity, glassSlide]);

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
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scanAnim, {
          toValue: 0,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(cornerPulse, {
            toValue: 1,
            duration: 1650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(cornerScale, {
            toValue: 1.018,
            duration: 1650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.parallel([
          Animated.timing(cornerPulse, {
            toValue: 0.68,
            duration: 1650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(cornerScale, {
            toValue: 1,
            duration: 1650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
      ])
    );

    beamLoop.start();
    pulseLoop.start();
    return () => {
      beamLoop.stop();
      pulseLoop.stop();
    };
  }, [cornerPulse, cornerScale, scanAnim]);

  const scanTranslateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [44, Math.max(120, cardHeight - 236)],
  });

  function handleMouseMove(e: unknown) {
    if (!allowMouseFx || Platform.OS !== 'web') return;
    const evt = e as { nativeEvent?: { pageX?: number; pageY?: number } };
    const px = evt?.nativeEvent?.pageX;
    const py = evt?.nativeEvent?.pageY;
    if (typeof px !== 'number' || typeof py !== 'number') return;
    const nx = (px / Math.max(1, width) - 0.5) * 2;
    const ny = (py / Math.max(1, height) - 0.5) * 2;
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
    }, 120);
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
      {/* Non-interactive decorative background blobs */}
      <View style={[styles.bgLayer, { pointerEvents: 'none' }]}>
        <View
          style={[styles.orbTop, parallaxA]}
          {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-a' } as Record<string, unknown>) : {})}
        />
        <View
          style={[styles.orbBottom, parallaxB]}
          {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-b' } as Record<string, unknown>) : {})}
        />
        <View
          style={styles.translucentBlob}
          {...(Platform.OS === 'web' ? ({ className: 'gwang-orb-a' } as Record<string, unknown>) : {})}
        />
      </View>

      {/* Mouse-following soft blush radial glow on desktop */}
      {Platform.OS === 'web' && allowMouseFx && cursor && (
        <View
          style={
            {
              position: 'fixed',
              pointerEvents: 'none',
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
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: horizontalPad }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean Non-Colliding Navbar (fits comfortably at 360px) */}
        <View style={styles.navbar}>
          <Pressable
            onPress={() => router.replace('/welcome')}
            accessibilityRole="button"
            accessibilityLabel="GwangLab"
            style={[
              styles.brandWrap,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined,
            ]}
          >
            <GwangLabLogo showTagline={!isCompact} compact={isCompact} />
          </Pressable>

          <View style={styles.navActions}>
            {user ? (
              <SpringPressable
                accessibilityLabel="Dashboard"
                onPress={() => router.push('/(tabs)/home')}
                scaleTo={0.96}
                style={[styles.signupBtn, isNarrow && styles.navBtnCompact]}
              >
                <Text style={[styles.signupText, isNarrow && styles.navTextCompact]}>
                  Dashboard
                </Text>
              </SpringPressable>
            ) : (
              <>
                <SpringPressable
                  accessibilityLabel="Login"
                  onPress={() => router.push('/auth/login')}
                  scaleTo={0.96}
                  style={[styles.loginBtn, isNarrow && styles.navBtnCompact]}
                >
                  <Text style={[styles.loginText, isNarrow && styles.navTextCompact]}>
                    Login
                  </Text>
                </SpringPressable>

                <SpringPressable
                  accessibilityLabel="Create Account"
                  onPress={() => router.push('/auth/register')}
                  scaleTo={0.96}
                  style={[styles.signupBtn, isNarrow && styles.navBtnCompact]}
                >
                  <Text style={[styles.signupText, isNarrow && styles.navTextCompact]}>
                    {isNarrow ? 'Sign Up' : 'Create Account'}
                  </Text>
                </SpringPressable>
              </>
            )}
          </View>
        </View>

        {/* Centered Large Skincare Hero Card */}
        <View style={styles.heroStage}>
          <View
            style={[
              styles.heroAmbientGlow,
              { width: cardWidth + 56, height: cardHeight + 36, pointerEvents: 'none' },
              allowMouseFx && cursor
                ? { transform: [{ translateX: cursor.nx * 8 }, { translateY: cursor.ny * 8 }] }
                : undefined,
            ]}
            {...(Platform.OS === 'web'
              ? ({ className: 'gwang-hero-glow' } as Record<string, unknown>)
              : {})}
          />

          <FadeInSection delay={50}>
            <Pressable
              onHoverIn={Platform.OS === 'web' ? () => setCardHovered(true) : undefined}
              onHoverOut={Platform.OS === 'web' ? () => setCardHovered(false) : undefined}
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
                    ...crossShadow({
                      color: '#A85D79',
                      opacity: 0.24,
                      radius: 32,
                      offsetY: 12,
                      elevation: 6,
                    }),
                  },
              ]}
            >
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

              {/* Dual-contrast viewfinder brackets + animated rose-glow scan beam */}
              <View style={[styles.scanFrame, { pointerEvents: 'none' }]}>
                <Animated.View
                  style={[
                    StyleSheet.absoluteFillObject,
                    { opacity: cornerPulse, transform: [{ scale: cornerScale }] },
                  ]}
                >
                  <View style={[styles.cornerOuter, styles.cornerTLOuter]} />
                  <View style={[styles.cornerOuter, styles.cornerTROuter]} />
                  <View style={[styles.cornerOuter, styles.cornerBLOuter]} />
                  <View style={[styles.cornerOuter, styles.cornerBROuter]} />

                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </Animated.View>

                <Animated.View
                  style={[
                    styles.scanBeamWrap,
                    { transform: [{ translateY: scanTranslateY }] },
                  ]}
                >
                  <View style={styles.scanTrailFar} />
                  <View style={styles.scanTrailMid} />
                  <View style={styles.scanLine} />
                  <View style={styles.scanTrailBottom} />
                </Animated.View>
              </View>

              {/* Soft ivory glass content panel with smooth entrance */}
              <Animated.View
                style={[
                  styles.glassPanel,
                  {
                    opacity: glassOpacity,
                    transform: [{ translateY: glassSlide }],
                  },
                ]}
              >
                <Text style={styles.heading}>Launch your smart skin scan.</Text>
                <Text style={styles.description}>
                  Get personalized skin insights and a routine made for you.
                </Text>

                <View
                  onPointerEnter={Platform.OS === 'web' ? () => setCtaHovered(true) : undefined}
                  onPointerLeave={Platform.OS === 'web' ? () => setCtaHovered(false) : undefined}
                  style={{ alignSelf: 'flex-start', marginTop: 6 }}
                >
                  <SpringPressable
                    accessibilityLabel="Start Skin Scan"
                    onPress={handleStartScan}
                    scaleTo={0.965}
                    style={[
                      styles.ctaButton,
                      Platform.OS === 'web'
                        ? ({
                            backgroundImage: ctaHovered
                              ? 'linear-gradient(135deg, #C47791 0%, #9E536F 100%)'
                              : 'linear-gradient(135deg, #D58FA6 0%, #C47791 100%)',
                          } as unknown as ViewStyle)
                        : undefined,
                    ]}
                  >
                    {Platform.OS === 'web' && ctaHovered && (
                      <View
                        style={[styles.ctaSweep, { pointerEvents: 'none' }]}
                        {...({ className: 'gwang-cta-sweep' } as Record<string, unknown>)}
                      />
                    )}

                    {navigating ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.ctaText}>Start Skin Scan</Text>
                        <Text style={styles.ctaArrow}>→</Text>
                      </>
                    )}
                  </SpringPressable>
                </View>
              </Animated.View>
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
  },
  bgLayer: {
    ...StyleSheet.absoluteFillObject,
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
    paddingBottom: SPACING.xl,
  },
  navbar: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 14,
    zIndex: 10,
  },
  brandWrap: {
    flexShrink: 1,
    minWidth: 0,
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  loginBtn: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1.2,
    borderColor: '#E1B5C3',
    backgroundColor: 'rgba(255, 253, 251, 0.94)',
    minHeight: 38,
    justifyContent: 'center',
  },
  loginText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  signupBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepAccent,
    minHeight: 38,
    justifyContent: 'center',
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.2, radius: 6, offsetY: 3, elevation: 2 }),
  },
  signupText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: '#FFFFFF',
  },
  navBtnCompact: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    minHeight: 36,
  },
  navTextCompact: {
    fontSize: 12.5,
  },
  heroStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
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
    borderColor: 'rgba(255, 253, 251, 0.94)',
    ...crossShadow({ color: '#C47791', opacity: 0.2, radius: 26, offsetY: 14, elevation: 8 }),
  },
  portrait: {
    width: '100%',
    height: '100%',
  },
  scanFrame: {
    ...StyleSheet.absoluteFillObject,
  },
  cornerOuter: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: 'rgba(168, 93, 121, 0.45)',
  },
  cornerTLOuter: {
    top: 21,
    left: 21,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 10,
  },
  cornerTROuter: {
    top: 21,
    right: 21,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 10,
  },
  cornerBLOuter: {
    bottom: 201,
    left: 21,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 10,
  },
  cornerBROuter: {
    bottom: 201,
    right: 21,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 10,
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: 'rgba(255, 253, 251, 0.98)',
  },
  cornerTL: {
    top: 23,
    left: 23,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    top: 23,
    right: 23,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderTopRightRadius: 8,
  },
  cornerBL: {
    bottom: 203,
    left: 23,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    bottom: 203,
    right: 23,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
    borderBottomRightRadius: 8,
  },
  scanBeamWrap: {
    position: 'absolute',
    left: 26,
    right: 26,
    top: 0,
  },
  scanTrailFar: {
    height: 18,
    backgroundColor: 'rgba(196, 119, 145, 0.08)',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  scanTrailMid: {
    height: 10,
    backgroundColor: 'rgba(229, 165, 186, 0.22)',
  },
  scanLine: {
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 250, 252, 0.95)',
    borderTopWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: 'rgba(196, 119, 145, 0.55)',
    ...crossShadow({ color: '#C47791', opacity: 0.75, radius: 8, offsetY: 0, elevation: 0 }),
  },
  scanTrailBottom: {
    height: 12,
    backgroundColor: 'rgba(196, 119, 145, 0.12)',
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  glassPanel: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    borderRadius: 24,
    padding: 20,
    backgroundColor: 'rgba(255, 249, 245, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    gap: 7,
    ...crossShadow({ color: '#C47791', opacity: 0.12, radius: 12, offsetY: 4, elevation: 4 }),
    ...(Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(16px)' } as unknown as ViewStyle)
      : {}),
  },
  heading: {
    fontFamily: FONTS.headingSemi,
    fontSize: 22,
    lineHeight: 28,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 184,
    minHeight: 48,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.deepAccent,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: RADII.pill,
    ...crossShadow({ color: '#A85D79', opacity: 0.32, radius: 10, offsetY: 5, elevation: 4 }),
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
