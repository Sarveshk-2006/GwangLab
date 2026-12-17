import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  ImageStyle,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, Line } from 'react-native-svg';
import { useAuth } from '../../context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../theme/tokens';
import { FadeInSection, FloatingElement, HoverCard, HoverScaleButton } from './Interactive';

const SCAN_PORTRAIT = require('../../../assets/images/hero-scan-portrait.jpg');
const ANALYSIS_PORTRAIT = require('../../../assets/images/hero-analysis-portrait.jpg');

const PREVIEW_INDICATORS = [
  { label: 'Acne', percent: 12, note: 'Low blemish signal' },
  { label: 'Pores', percent: 78, note: 'Refined texture' },
  { label: 'Wrinkles', percent: 18, note: 'Smooth elasticity' },
  { label: 'Dryness', percent: 24, note: 'Hydration need' },
] as const;

const SAMPLE_ROUTINE_STEPS = [
  { id: 'am-1', title: 'Low-pH Green Tea Cleanser', time: 'AM • Step 1' },
  { id: 'am-2', title: 'Centella Soothing Toner', time: 'AM • Step 2' },
  { id: 'am-3', title: 'Birch Juice SPF 50+ PA++++', time: 'AM • Step 3' },
];

export interface HeroProductPreview {
  _id: string;
  name: string;
  brand: string;
  category: string;
  isWishlisted?: boolean;
}

export function HeroThreePanel({
  latestScore,
  featuredProducts,
  onToggleWishlist,
}: {
  latestScore?: number | null;
  featuredProducts: HeroProductPreview[];
  onToggleWishlist: (productId: string) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 700 && width < 1024;

  // Interactive preview state for Middle Panel
  const [checkedSteps, setCheckedSteps] = useState<string[]>(['am-1', 'am-2']);
  const [leftHovered, setLeftHovered] = useState(false);

  // Scanning line animation for Left Panel
  const scanLineAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 2400,
          useNativeDriver: true,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 2400,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [scanLineAnim]);

  const scanTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 220],
  });

  const progressPct = Math.round((checkedSteps.length / SAMPLE_ROUTINE_STEPS.length) * 100);
  const displayScore = user && typeof latestScore === 'number' ? latestScore : 86;
  const isSampleScore = !(user && typeof latestScore === 'number');

  function togglePreviewStep(id: string) {
    setCheckedSteps((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <View style={styles.heroBand}>
      {/* Soft decorative blush & peach ambient orbs */}
      <View style={styles.orbLeft} pointerEvents="none" />
      <View style={styles.orbRight} pointerEvents="none" />

      <View style={[styles.grid, isDesktop && styles.gridDesktop]}>
        {/* LEFT PANEL – AI SKIN SCAN */}
        <FadeInSection delay={40} style={[styles.panelCol, isDesktop && styles.panelLeftDesktop]}>
          <HoverCard style={styles.leftCard}>
            <View style={styles.pillRow}>
              <View style={styles.softPill}>
                <Ionicons name="sparkles" size={12} color={COLORS.deepAccent} />
                <Text style={styles.softPillText}>AI SKIN SCAN</Text>
              </View>
            </View>

            <Pressable
              onHoverIn={() => setLeftHovered(true)}
              onHoverOut={() => setLeftHovered(false)}
              onPress={() => router.push('/(tabs)/scan')}
              style={styles.scanFrameWrap}
            >
              <Image
                source={SCAN_PORTRAIT}
                style={[
                  styles.scanPortrait,
                  Platform.OS === 'web'
                    ? ({
                        transition: 'transform 350ms ease',
                        transform: [{ scale: leftHovered ? 1.04 : 1 }],
                      } as unknown as ImageStyle)
                    : undefined,
                ]}
                resizeMode="cover"
              />

              {/* Animated Scanning Frame Corners & Sweep */}
              <View style={styles.scanOverlay} pointerEvents="none">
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
              </View>

              <FloatingElement distance={4} duration={2600} style={styles.floatingTag}>
                <Ionicons name="scan-outline" size={13} color={COLORS.deepAccent} />
                <Text style={styles.floatingTagText}>T-Zone &amp; U-Zone Ready</Text>
              </FloatingElement>
            </Pressable>

            <Text style={styles.heroHeading}>Discover Your Skin. Unlock Your Glow.</Text>
            <Text style={styles.heroSupport}>
              Get AI-powered skin insights and personalized skincare recommendations.
            </Text>

            <HoverScaleButton
              onPress={() => router.push('/(tabs)/scan')}
              accessibilityLabel="Start Skin Scan"
              style={styles.scanCtaBtn}
            >
              <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
              <Text style={styles.scanCtaText}>Start Skin Scan</Text>
            </HoverScaleButton>
          </HoverCard>
        </FadeInSection>

        {/* MIDDLE PANEL – PERSONALIZED DASHBOARD */}
        <FadeInSection
          delay={130}
          style={[
            styles.panelCol,
            isDesktop && styles.panelMidDesktop,
            isTablet && styles.panelTablet,
          ]}
        >
          <HoverCard style={styles.midCard}>
            <View style={styles.dashHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dashGreeting}>
                  {user ? `Hello, ${user.name}!` : 'Hello, Beautiful!'}
                </Text>
                <Text style={styles.dashSub}>
                  {isSampleScore
                    ? 'Interactive routine & wellness preview'
                    : 'Your live GwangLab wellness summary'}
                </Text>
              </View>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreBadgeNum}>{displayScore}</Text>
                <Text style={styles.scoreBadgeLabel}>
                  {isSampleScore ? 'Sample Score' : 'Skin Score'}
                </Text>
              </View>
            </View>

            {/* Daily Progress Indicator */}
            <View style={styles.glassSubCard}>
              <View style={styles.progressHead}>
                <Text style={styles.subCardTitle}>Daily Routine Progress</Text>
                <Text style={styles.progressPctText}>{progressPct}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
              </View>
            </View>

            {/* Daily Skincare Routine */}
            <View style={styles.glassSubCard}>
              <View style={styles.progressHead}>
                <Text style={styles.subCardTitle}>Daily Skincare Routine</Text>
                <Pressable onPress={() => router.push('/(tabs)/routine')}>
                  <Text style={styles.inlineLink}>Open Routine</Text>
                </Pressable>
              </View>
              <View style={{ gap: 8 }}>
                {SAMPLE_ROUTINE_STEPS.map((step) => {
                  const done = checkedSteps.includes(step.id);
                  return (
                    <Pressable
                      key={step.id}
                      onPress={() => togglePreviewStep(step.id)}
                      style={[styles.routineItem, done && styles.routineItemDone]}
                    >
                      <Ionicons
                        name={done ? 'checkmark-circle' : 'ellipse-outline'}
                        size={19}
                        color={done ? COLORS.successText : COLORS.deepAccent}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.routineTitle, done && styles.routineTitleDone]}>
                          {step.title}
                        </Text>
                        <Text style={styles.routineTime}>{step.time}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Recommended Skincare Products */}
            <View style={styles.glassSubCard}>
              <View style={styles.progressHead}>
                <Text style={styles.subCardTitle}>Recommended For You</Text>
                <Pressable onPress={() => router.push('/products')}>
                  <Text style={styles.inlineLink}>View All</Text>
                </Pressable>
              </View>
              <View style={{ gap: 8 }}>
                {featuredProducts.slice(0, 2).map((prod) => (
                  <View key={prod._id} style={styles.recRow}>
                    <View style={styles.recIconBox}>
                      <Ionicons name="water-outline" size={16} color={COLORS.deepAccent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recName} numberOfLines={1}>
                        {prod.name}
                      </Text>
                      <Text style={styles.recBrand} numberOfLines={1}>
                        {prod.brand} • {prod.category}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Favorite ${prod.name}`}
                      onPress={() => onToggleWishlist(prod._id)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={prod.isWishlisted ? 'heart' : 'heart-outline'}
                        size={19}
                        color={COLORS.deepAccent}
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          </HoverCard>
        </FadeInSection>

        {/* RIGHT PANEL – SKIN ANALYSIS PREVIEW */}
        <FadeInSection delay={220} style={[styles.panelCol, isDesktop && styles.panelRightDesktop]}>
          <HoverCard style={styles.rightCard}>
            <View style={styles.pillRow}>
              <View style={styles.softPill}>
                <Ionicons name="analytics-outline" size={12} color={COLORS.deepAccent} />
                <Text style={styles.softPillText}>SKIN ANALYSIS PREVIEW</Text>
              </View>
              <Text style={styles.previewTag}>Illustrative Preview Data</Text>
            </View>

            <View style={styles.analysisPortraitWrap}>
              <Image source={ANALYSIS_PORTRAIT} style={styles.analysisPortrait} resizeMode="cover" />
              {/* AI Facial Analysis SVG Overlay */}
              <Svg
                width="100%"
                height="100%"
                viewBox="0 0 220 230"
                style={StyleSheet.absoluteFillObject}
              >
                <Ellipse
                  cx={110}
                  cy={112}
                  rx={62}
                  ry={82}
                  stroke="rgba(255, 249, 245, 0.85)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  fill="none"
                />
                <Line
                  x1={110}
                  y1={42}
                  x2={110}
                  y2={182}
                  stroke="rgba(245, 220, 227, 0.7)"
                  strokeWidth={1}
                />
                <Line
                  x1={60}
                  y1={108}
                  x2={160}
                  y2={108}
                  stroke="rgba(245, 220, 227, 0.7)"
                  strokeWidth={1}
                />
                {/* Landmark highlight dots */}
                <Circle cx={110} cy={62} r={4} fill="#F5DCE3" stroke="#A85D79" strokeWidth={1.5} />
                <Circle cx={80} cy={122} r={4} fill="#F5DCE3" stroke="#A85D79" strokeWidth={1.5} />
                <Circle cx={140} cy={122} r={4} fill="#F5DCE3" stroke="#A85D79" strokeWidth={1.5} />
                <Circle cx={110} cy={162} r={4} fill="#F5DCE3" stroke="#A85D79" strokeWidth={1.5} />
              </Svg>
            </View>

            {/* Circular Progress Rings for Acne, Pores, Wrinkles, Dryness */}
            <View style={styles.ringsGrid}>
              {PREVIEW_INDICATORS.map((item) => (
                <CircularIndicator
                  key={item.label}
                  label={item.label}
                  percent={item.percent}
                  note={item.note}
                />
              ))}
            </View>
          </HoverCard>
        </FadeInSection>
      </View>
    </View>
  );
}

function CircularIndicator({
  label,
  percent,
  note,
}: {
  label: string;
  percent: number;
  note: string;
}) {
  const size = 54;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <View style={styles.ringCard}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={COLORS.beige}
            strokeWidth={stroke}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={COLORS.accent}
            strokeWidth={stroke}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>
        <Text style={styles.ringPercent}>{percent}%</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.ringLabel}>{label}</Text>
        <Text style={styles.ringNote}>{note}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroBand: {
    position: 'relative',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    overflow: 'hidden',
  },
  orbLeft: {
    position: 'absolute',
    top: -40,
    left: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.blush,
    opacity: 0.55,
  },
  orbRight: {
    position: 'absolute',
    bottom: -30,
    right: -50,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: COLORS.peach,
    opacity: 0.65,
  },
  grid: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'column',
    gap: 18,
  },
  gridDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  panelCol: {
    width: '100%',
  },
  panelLeftDesktop: { flex: 1.05 },
  panelMidDesktop: { flex: 1.15 },
  panelRightDesktop: { flex: 1 },
  panelTablet: { width: '100%' },

  leftCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 253, 251, 0.92)',
    borderRadius: RADII.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#EED6DF',
    gap: 12,
    shadowColor: '#C47791',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  midCard: {
    flex: 1,
    backgroundColor: 'rgba(252, 238, 242, 0.85)',
    borderRadius: RADII.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E9C8D3',
    gap: 12,
    shadowColor: '#C47791',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  rightCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 253, 251, 0.92)',
    borderRadius: RADII.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#EED6DF',
    gap: 12,
    shadowColor: '#C47791',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  softPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.blush,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  softPillText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 10,
    letterSpacing: 0.8,
    color: COLORS.deepAccent,
  },
  previewTag: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 10,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.beige,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  scanFrameWrap: {
    height: 245,
    borderRadius: RADII.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.blushSoft,
  },
  scanPortrait: {
    width: '100%',
    height: '100%',
  },
  scanOverlay: {
    ...StyleSheet.absoluteFillObject,
    padding: 14,
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: '#FFF9F5',
  },
  cornerTL: { top: 14, left: 14, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 6 },
  cornerTR: { top: 14, right: 14, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 6 },
  cornerBL: { bottom: 14, left: 14, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 6 },
  cornerBR: { bottom: 14, right: 14, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 6 },
  scanLine: {
    height: 2,
    backgroundColor: '#FFF9F5',
    shadowColor: '#F5DCE3',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    opacity: 0.9,
  },
  floatingTag: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 249, 245, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  floatingTagText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  heroHeading: {
    fontFamily: FONTS.heading,
    fontSize: 22,
    lineHeight: 29,
    color: COLORS.textPrimary,
  },
  heroSupport: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
  scanCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.deepAccent,
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: RADII.pill,
    marginTop: 2,
  },
  scanCtaText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 14,
    color: '#FFFFFF',
  },

  // Middle Dashboard
  dashHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dashGreeting: {
    fontFamily: FONTS.heading,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  dashSub: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  scoreBadge: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: '#E8C5CF',
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  scoreBadgeNum: {
    fontFamily: FONTS.heading,
    fontSize: 22,
    color: COLORS.deepAccent,
    lineHeight: 26,
  },
  scoreBadgeLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  glassSubCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subCardTitle: {
    fontFamily: FONTS.headingSemi,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  progressPctText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 13,
    color: COLORS.deepAccent,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.beige,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 4,
  },
  inlineLink: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.deepAccent,
  },
  routineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 8,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  routineItemDone: {
    backgroundColor: '#F3F7F2',
    borderColor: COLORS.success,
  },
  routineTitle: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  routineTitleDone: {
    textDecorationLine: 'line-through',
    color: COLORS.textSecondary,
  },
  routineTime: {
    fontFamily: FONTS.body,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  recIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.blushSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recName: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  recBrand: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.textSecondary,
  },

  // Right Analysis Preview
  analysisPortraitWrap: {
    height: 225,
    borderRadius: RADII.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.blushSoft,
  },
  analysisPortrait: {
    width: '100%',
    height: '100%',
  },
  ringsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ringCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.ivory,
    borderRadius: RADII.sm,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ringPercent: {
    position: 'absolute',
    fontFamily: FONTS.headingSemi,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  ringLabel: {
    fontFamily: FONTS.headingSemi,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  ringNote: {
    fontFamily: FONTS.body,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
});
