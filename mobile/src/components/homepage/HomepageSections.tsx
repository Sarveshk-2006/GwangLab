import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Rect, Circle as SvgCircle } from 'react-native-svg';
import { useAuth } from '../../context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../theme/tokens';
import { GwangLabLogo } from './GwangLabLogo';
import { FadeInSection, FloatingElement, HoverCard, HoverScaleButton } from './Interactive';

export interface FeaturedProduct {
  _id: string;
  name: string;
  brand: string;
  category: string;
  keyIngredients: string[];
  description: string;
  howToUse: string;
  size?: string;
  source: string;
  verificationDate: string;
  isWishlisted?: boolean;
}

const WHY_ITEMS = [
  {
    icon: 'scan-outline' as const,
    title: 'AI-Powered Skin Analysis',
    desc: 'Evaluates T-zone, U-zone, and under-eye areas using repeatable CIE L*a*b* visual metrics.',
  },
  {
    icon: 'sparkles-outline' as const,
    title: 'Personalized Recommendations',
    desc: 'Matches gentle K-beauty ingredients to your skin profile while strictly avoiding sensitivities.',
  },
  {
    icon: 'calendar-outline' as const,
    title: 'Daily Routine Tracking',
    desc: 'Build morning Protect and evening Repair habits with streaks and progress trends.',
  },
  {
    icon: 'flower-outline' as const,
    title: 'Korean Skincare Philosophy',
    desc: 'Rooted in barrier care, layered hydration, and calm consistency rather than harsh fixes.',
  },
];

const HOW_STEPS = [
  {
    step: 'Step 1',
    title: 'Upload or Capture Your Face Image',
    desc: 'Use natural, even lighting with our guided oval frame or upload a clear bare-face photo.',
    icon: 'camera-outline' as const,
    route: '/(tabs)/scan' as const,
  },
  {
    step: 'Step 2',
    title: 'AI Analyzes Your Skin',
    desc: 'On-device landmark mapping and pixel analysis evaluate luminosity, hydration, pores, tone, and redness.',
    icon: 'analytics-outline' as const,
    route: '/(tabs)/scan' as const,
  },
  {
    step: 'Step 3',
    title: 'Receive Personalized Skin Insights',
    desc: 'Explore interactive heatmaps, zone breakdowns, and your five-axis Glass Skin score.',
    icon: 'color-palette-outline' as const,
    route: '/(tabs)/progress' as const,
  },
  {
    step: 'Step 4',
    title: 'Get Your Skincare Routine',
    desc: 'Follow your tailored AM/PM K-beauty routine and track your glow every day.',
    icon: 'sunny-outline' as const,
    route: '/(tabs)/routine' as const,
  },
];

export function HomepageSections({
  products,
  onToggleWishlist,
  onLayoutWhy,
  onLayoutProducts,
  onLayoutFooter,
}: {
  products: FeaturedProduct[];
  onToggleWishlist: (productId: string) => void;
  onLayoutWhy?: (y: number) => void;
  onLayoutProducts?: (y: number) => void;
  onLayoutFooter?: (y: number) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const isTablet = width >= 640 && width < 960;

  const [selectedProduct, setSelectedProduct] = useState<FeaturedProduct | null>(null);

  const cardWidthStyle = isDesktop
    ? { width: '23.6%' as const }
    : isTablet
    ? { width: '48.5%' as const }
    : { width: '100%' as const };

  return (
    <View style={styles.sectionsRoot}>
      {/* A. Why GwangLab? */}
      <View
        onLayout={(e) => onLayoutWhy?.(e.nativeEvent.layout.y)}
        style={styles.sectionBlock}
      >
        <FadeInSection>
          <Text style={styles.eyebrow}>WHY GWANGLAB?</Text>
          <Text style={styles.sectionTitle}>Gentle Science Meets K-Beauty Rituals</Text>
          <Text style={styles.sectionSub}>
            Designed to help you understand your skin clearly without guesswork or jargon.
          </Text>
        </FadeInSection>

        <View style={styles.gridWrap}>
          {WHY_ITEMS.map((item, idx) => (
            <FadeInSection key={item.title} delay={idx * 70} style={cardWidthStyle}>
              <HoverCard style={styles.whyCard}>
                <FloatingElement distance={3} duration={3000 + idx * 300} style={styles.whyIcon}>
                  <Ionicons name={item.icon} size={22} color={COLORS.deepAccent} />
                </FloatingElement>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDesc}>{item.desc}</Text>
              </HoverCard>
            </FadeInSection>
          ))}
        </View>
      </View>

      {/* B. How It Works */}
      <View style={[styles.sectionBlock, styles.ivoryBand]}>
        <View style={styles.innerMax}>
          <FadeInSection>
            <Text style={styles.eyebrow}>HOW IT WORKS</Text>
            <Text style={styles.sectionTitle}>Four Simple Steps to Your Routine</Text>
          </FadeInSection>

          <View style={styles.gridWrap}>
            {HOW_STEPS.map((s, idx) => (
              <FadeInSection key={s.step} delay={idx * 70} style={cardWidthStyle}>
                <HoverCard
                  onPress={() => router.push(s.route)}
                  style={styles.stepCard}
                >
                  <View style={styles.stepBadgeRow}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>{s.step}</Text>
                    </View>
                    <Ionicons name={s.icon} size={20} color={COLORS.deepAccent} />
                  </View>
                  <Text style={styles.cardTitle}>{s.title}</Text>
                  <Text style={styles.cardDesc}>{s.desc}</Text>
                </HoverCard>
              </FadeInSection>
            ))}
          </View>
        </View>
      </View>

      {/* C. Featured Skincare Products */}
      <View
        onLayout={(e) => onLayoutProducts?.(e.nativeEvent.layout.y)}
        style={styles.sectionBlock}
      >
        <View style={styles.productsHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>FEATURED SKINCARE PRODUCTS</Text>
            <Text style={styles.sectionTitle}>Curated K-Beauty Essentials</Text>
            <Text style={styles.sectionSub}>
              Verified formulas from our curated catalogue — never fabricated or sponsored.
            </Text>
          </View>
          <HoverScaleButton
            onPress={() => router.push(user ? '/products' : '/auth/login')}
            style={styles.browseAllBtn}
          >
            <Text style={styles.browseAllText}>Browse Full Catalogue</Text>
            <Ionicons name="arrow-forward" size={14} color={COLORS.deepAccent} />
          </HoverScaleButton>
        </View>

        <View style={styles.gridWrap}>
          {products.slice(0, 4).map((product, idx) => (
            <FadeInSection key={product._id} delay={idx * 70} style={cardWidthStyle}>
              <HoverCard style={styles.productCard}>
                <View style={styles.productVisual}>
                  <ProductBottleIllustration index={idx} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Favorite ${product.name}`}
                    onPress={() => onToggleWishlist(product._id)}
                    style={styles.favBtn}
                  >
                    <Ionicons
                      name={product.isWishlisted ? 'heart' : 'heart-outline'}
                      size={18}
                      color={COLORS.deepAccent}
                    />
                  </Pressable>
                </View>

                <Text style={styles.prodBrand}>
                  {product.brand.toUpperCase()} • {product.category.toUpperCase()}
                </Text>
                <Text style={styles.prodName} numberOfLines={2}>
                  {product.name}
                </Text>
                <Text style={styles.cardDesc} numberOfLines={3}>
                  {product.description}
                </Text>

                <HoverScaleButton
                  onPress={() => setSelectedProduct(product)}
                  style={styles.viewDetailBtn}
                >
                  <Text style={styles.viewDetailText}>View Details</Text>
                </HoverScaleButton>
              </HoverCard>
            </FadeInSection>
          ))}
        </View>
      </View>

      {/* D. Call to Action */}
      <View style={styles.sectionBlock}>
        <FadeInSection>
          <View style={styles.ctaBanner}>
            <Text style={styles.ctaTitle}>
              Your Journey to Healthy, Glowing Skin Starts Here.
            </Text>
            <Text style={styles.ctaSub}>
              Cosmetic zone-by-zone skin insights, interactive heatmaps, and a routine tailored to
              your sensitivities.
            </Text>
            <HoverScaleButton
              onPress={() => router.push('/(tabs)/scan')}
              accessibilityLabel="Analyze My Skin"
              style={styles.ctaMainBtn}
            >
              <Ionicons name="sparkles" size={17} color="#FFFFFF" />
              <Text style={styles.ctaMainBtnText}>Analyze My Skin</Text>
            </HoverScaleButton>
          </View>
        </FadeInSection>
      </View>

      {/* E. Footer */}
      <View
        onLayout={(e) => onLayoutFooter?.(e.nativeEvent.layout.y)}
        style={styles.footer}
      >
        <View style={[styles.footerInner, isDesktop && styles.footerInnerDesktop]}>
          <View style={styles.footerColWide}>
            <GwangLabLogo />
            <Text style={styles.footerDesc}>
              GwangLab is your personal Korean skincare companion—combining gentle K-beauty wisdom
              with transparent, cosmetic skin analysis.
            </Text>
          </View>

          <View style={styles.footerCol}>
            <Text style={styles.footerHeading}>Quick Links</Text>
            <FooterLink label="Home" onPress={() => router.push(user ? '/(tabs)/home' : '/welcome')} />
            <FooterLink label="Skin Analysis" onPress={() => router.push('/(tabs)/scan')} />
            <FooterLink label="My Routine" onPress={() => router.push('/(tabs)/routine')} />
            <FooterLink label="Products" onPress={() => router.push('/products')} />
            <FooterLink label="About & Privacy" onPress={() => router.push('/legal')} />
          </View>

          <View style={styles.footerCol}>
            <Text style={styles.footerHeading}>Contact</Text>
            <Text style={styles.footerText}>hello@gwanglab.app</Text>
            <Text style={styles.footerText}>Cosmetic wellness &amp; educational use only</Text>
            <View style={styles.socialRow}>
              <View style={styles.socialIcon}>
                <Ionicons name="logo-instagram" size={16} color={COLORS.deepAccent} />
              </View>
              <View style={styles.socialIcon}>
                <Ionicons name="logo-youtube" size={16} color={COLORS.deepAccent} />
              </View>
              <View style={styles.socialIcon}>
                <Ionicons name="mail-outline" size={16} color={COLORS.deepAccent} />
              </View>
            </View>
          </View>
        </View>

        <View style={styles.copyrightBar}>
          <Text style={styles.copyrightText}>
            © 2026 GwangLab. All rights reserved. Not a medical diagnosis tool.
          </Text>
        </View>
      </View>

      {/* Product Detail Modal */}
      <Modal
        visible={Boolean(selectedProduct)}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {selectedProduct && (
              <>
                <Text style={styles.prodBrand}>
                  {selectedProduct.brand.toUpperCase()} • {selectedProduct.category.toUpperCase()}
                </Text>
                <Text style={styles.modalTitle}>{selectedProduct.name}</Text>
                <Text style={styles.cardDesc}>{selectedProduct.description}</Text>
                <Text style={styles.modalMeta}>
                  <Text style={styles.bold}>Key Ingredients: </Text>
                  {selectedProduct.keyIngredients.join(', ')}
                </Text>
                <Text style={styles.modalMeta}>
                  <Text style={styles.bold}>How to Use: </Text>
                  {selectedProduct.howToUse}
                </Text>
                <Text style={styles.modalSource}>
                  Source: {selectedProduct.source} • Verified {selectedProduct.verificationDate}
                </Text>
                <View style={styles.modalActions}>
                  <HoverScaleButton
                    onPress={() => onToggleWishlist(selectedProduct._id)}
                    style={styles.modalWishBtn}
                  >
                    <Ionicons
                      name={selectedProduct.isWishlisted ? 'heart' : 'heart-outline'}
                      size={16}
                      color={COLORS.deepAccent}
                    />
                    <Text style={styles.viewDetailText}>
                      {selectedProduct.isWishlisted ? 'Saved' : 'Save'}
                    </Text>
                  </HoverScaleButton>
                  <HoverScaleButton
                    onPress={() => setSelectedProduct(null)}
                    style={styles.modalCloseBtn}
                  >
                    <Text style={styles.ctaMainBtnText}>Close</Text>
                  </HoverScaleButton>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function FooterLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 3 }}>
      <Text style={styles.footerLink}>{label}</Text>
    </Pressable>
  );
}

function ProductBottleIllustration({ index }: { index: number }) {
  const tints = ['#F5DCE3', '#FBE8DF', '#EDE1D5', '#FCEEF2'];
  const bg = tints[index % tints.length];
  return (
    <View style={[styles.bottleBox, { backgroundColor: bg }]}>
      <Svg width={64} height={72} viewBox="0 0 64 72">
        <Rect x={24} y={8} width={16} height={10} rx={3} fill="#A85D79" />
        <Rect x={20} y={18} width={24} height={6} rx={2} fill="#C47791" />
        <Rect x={16} y={24} width={32} height={40} rx={10} fill="#FFFDFB" stroke="#C47791" strokeWidth={1.5} />
        <SvgCircle cx={32} cy={44} r={7} fill="#F5DCE3" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionsRoot: { gap: 12 },
  sectionBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  ivoryBand: {
    maxWidth: '100%',
    backgroundColor: COLORS.ivory,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  innerMax: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  eyebrow: {
    fontFamily: FONTS.headingSemi,
    fontSize: 11,
    letterSpacing: 1.2,
    color: COLORS.deepAccent,
  },
  sectionTitle: {
    fontFamily: FONTS.heading,
    fontSize: 26,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  sectionSub: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textSecondary,
    maxWidth: 640,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  whyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    height: '100%',
  },
  whyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.blushSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: FONTS.headingSemi,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  cardDesc: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  stepCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADII.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#EED6DF',
    gap: 10,
    height: '100%',
  },
  stepBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepBadge: {
    backgroundColor: COLORS.blush,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  stepBadgeText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 11,
    color: COLORS.deepAccent,
  },
  productsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 12,
  },
  browseAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.blushSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: '#E8C5CF',
  },
  browseAllText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.deepAccent,
  },
  productCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
    height: '100%',
  },
  productVisual: {
    position: 'relative',
  },
  bottleBox: {
    height: 116,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodBrand: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    letterSpacing: 0.7,
    color: COLORS.deepAccent,
  },
  prodName: {
    fontFamily: FONTS.headingSemi,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  viewDetailBtn: {
    marginTop: 'auto',
    backgroundColor: COLORS.blush,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  viewDetailText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  ctaBanner: {
    backgroundColor: COLORS.blush,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: '#E8C5CF',
    alignItems: 'center',
    gap: 12,
  },
  ctaTitle: {
    fontFamily: FONTS.heading,
    fontSize: 26,
    color: COLORS.textPrimary,
    textAlign: 'center',
    maxWidth: 640,
  },
  ctaSub: {
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
    textAlign: 'center',
    maxWidth: 560,
    lineHeight: 20,
  },
  ctaMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.deepAccent,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: RADII.pill,
    marginTop: 4,
  },
  ctaMainBtnText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 14,
    color: '#FFFFFF',
  },
  footer: {
    backgroundColor: COLORS.ivory,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: 20,
  },
  footerInner: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'column',
    gap: 24,
  },
  footerInnerDesktop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerColWide: { flex: 1.4, gap: 10 },
  footerCol: { flex: 1, gap: 6 },
  footerDesc: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSecondary,
    maxWidth: 360,
  },
  footerHeading: {
    fontFamily: FONTS.headingSemi,
    fontSize: 14,
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  footerLink: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.deepAccent,
  },
  footerText: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  socialRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  socialIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.blushSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyrightBar: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
  },
  copyrightText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(73, 59, 61, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    maxWidth: 460,
    width: '100%',
    backgroundColor: COLORS.ivory,
    borderRadius: RADII.lg,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  modalMeta: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
  },
  bold: { fontFamily: FONTS.bodySemi },
  modalSource: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalWishBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.blush,
    paddingVertical: 12,
    borderRadius: RADII.pill,
  },
  modalCloseBtn: {
    flex: 1.3,
    backgroundColor: COLORS.deepAccent,
    paddingVertical: 12,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
