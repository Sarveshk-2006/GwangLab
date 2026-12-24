import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { COLORS, crossShadow, FONTS, RADII, SPACING } from '../theme/tokens';
import {
  triggerLightImpact,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '../utils/haptics';
import {
  CompatibilityRating,
  formatZoneLabel,
  getFitTone,
} from '../utils/ingredientIntelligence';
import { ProductFitResult, ProductItem } from '../utils/productIntelligence';
import { MotionCardReveal } from './Motion';
import { ProductVisual } from './ProductVisual';
import { PrimaryButton, SecondaryButton } from './UI';

const SKIN_TYPE_ROWS: Array<{
  key: 'oily' | 'dry' | 'combination' | 'sensitive' | 'normal';
  label: string;
}> = [
  { key: 'oily', label: 'Oily' },
  { key: 'dry', label: 'Dry' },
  { key: 'combination', label: 'Combo' },
  { key: 'sensitive', label: 'Sensitive' },
  { key: 'normal', label: 'Normal' },
];

function compatPillStyle(rating?: CompatibilityRating) {
  if (rating === 'recommended') {
    return { bg: '#EDF4EA', border: '#8FA885', text: '#365031', label: 'Good' };
  }
  if (rating === 'avoid') {
    return { bg: '#FBECEE', border: '#C46C72', text: '#8C353C', label: 'Avoid' };
  }
  return { bg: '#FDF3E8', border: '#D49A6A', text: '#7C4D25', label: 'Caution' };
}

export function ProductDetailModal({
  product,
  visible,
  onClose,
  onToggleWishlist,
  onAddToRoutine,
  savingRoutine,
}: {
  product: ProductItem | null;
  visible: boolean;
  onClose: () => void;
  onToggleWishlist: (p: ProductItem) => void;
  onAddToRoutine: (p: ProductItem) => Promise<void>;
  savingRoutine: boolean;
}) {
  const router = useRouter();
  const [liveFit, setLiveFit] = useState<ProductFitResult | null>(null);
  const [fitRefreshing, setFitRefreshing] = useState(false);
  const [confirmConflict, setConfirmConflict] = useState(false);

  useEffect(() => {
    setConfirmConflict(false);
    if (!visible || !product) {
      setLiveFit(null);
      return;
    }
    setLiveFit(product.skinFit || null);
    let cancelled = false;
    setFitRefreshing(true);
    apiRequest<{ skinFit: ProductFitResult }>(`/products/${product._id}/fit`, {
      timeoutMs: 6000,
    })
      .then((res) => {
        if (!cancelled && res.skinFit) setLiveFit(res.skinFit);
      })
      .catch(() => {
        // Keep current fit payload if unauthenticated or offline
      })
      .finally(() => {
        if (!cancelled) setFitRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product, visible]);

  if (!product) return null;

  const fit = liveFit || product.skinFit;
  const tone = getFitTone(fit?.status);
  const hasConflictOrAvoid = Boolean(
    fit &&
      (fit.routineConflictsFound.length > 0 ||
        fit.sensitivityFlagsHit.length > 0 ||
        fit.status === 'not_ideal')
  );

  const handleRoutinePress = async () => {
    if (fit?.inCurrentRoutine) return;
    if (hasConflictOrAvoid && !confirmConflict) {
      triggerWarningHaptic();
      setConfirmConflict(true);
      return;
    }
    setConfirmConflict(false);
    await onAddToRoutine(product);
    triggerSuccessHaptic();
  };

  const navigateAndClose = (path: string) => {
    triggerSelectionHaptic();
    onClose();
    router.push(path as never);
  };

  const inspectIngredient = (ingName: string) => {
    triggerSelectionHaptic();
    onClose();
    router.push(`/ingredients?q=${encodeURIComponent(ingName)}` as never);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close product popup"
        />
        <MotionCardReveal distance={16} duration={220} style={styles.dialogShell}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Visual Preview Header */}
            <View style={styles.visualHeader}>
              <ProductVisual
                visualGroup={product.visualGroup}
                category={product.category}
                imageUrl={product.imageUrl}
                imageAlt={product.imageAlt || product.name}
                routineSlot={product.routineSlot}
                spfRequired={product.spfRequired}
                height={186}
                borderRadius={RADII.md}
                showSlotBadge
              />
              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close dialog"
                hitSlop={8}
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
              <Pressable
                onPress={() => {
                  triggerLightImpact();
                  onToggleWishlist(product);
                }}
                style={styles.saveBtn}
                accessibilityRole="button"
                accessibilityLabel={product.isWishlisted ? 'Remove saved product' : 'Save product'}
                hitSlop={8}
              >
                <Ionicons
                  name={product.isWishlisted ? 'bookmark' : 'bookmark-outline'}
                  size={19}
                  color={COLORS.deepAccent}
                />
              </Pressable>
            </View>

            {product.visualCaption ? (
              <Text style={styles.visualCaption}>{product.visualCaption}</Text>
            ) : null}

            {/* Title & Price Transparency */}
            <View style={styles.titleBlock}>
              <Text style={styles.brandLabel}>
                {product.brand.toUpperCase()} • {product.category.toUpperCase()}
                {product.size ? ` • ${product.size}` : ''}
              </Text>
              <Text style={styles.title}>{product.name}</Text>
              <Text style={styles.description}>{product.description}</Text>
              {product.priceVerified && product.price !== undefined ? (
                <Text style={styles.price}>
                  {product.currency || 'USD'} {product.price}
                </Text>
              ) : (
                <Text style={styles.unverifiedPrice}>
                  Price unverified — check official retailer for current pricing
                </Text>
              )}
            </View>

            {/* Real Dynamic "How Does It Fit My Skin?" Section */}
            <View style={[styles.fitCard, { backgroundColor: tone.bg, borderColor: tone.border }]}>
              <View style={styles.fitHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fitEyebrow}>HOW DOES IT FIT MY SKIN?</Text>
                  <Text style={[styles.fitStatusTitle, { color: tone.text }]}>
                    {fit ? fit.label : 'Checking your profile...'}
                  </Text>
                </View>
                {fitRefreshing ? (
                  <ActivityIndicator size="small" color={tone.text} />
                ) : fit && (fit.dataCompleteness.hasProfile || fit.dataCompleteness.hasScan) ? (
                  <View style={[styles.scoreBadge, { borderColor: tone.border }]}>
                    <Text style={[styles.scoreText, { color: tone.text }]}>{fit.score}</Text>
                    <Text style={[styles.scoreSub, { color: tone.text }]}>/100</Text>
                  </View>
                ) : null}
              </View>

              {fit?.reasons && fit.reasons.length > 0 ? (
                <View style={styles.bulletGroup}>
                  {fit.reasons.map((r, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={tone.text}
                        style={{ marginTop: 2 }}
                      />
                      <Text style={styles.fitBulletText}>{r}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {fit?.cautionNotes && fit.cautionNotes.length > 0 ? (
                <View style={styles.cautionBox}>
                  {fit.cautionNotes.map((c, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <Ionicons
                        name="warning"
                        size={15}
                        color={COLORS.danger}
                        style={{ marginTop: 2 }}
                      />
                      <Text style={styles.cautionText}>{c}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {fit?.planPacingSummary ? (
                <Text style={styles.pacingLine}>
                  <Text style={styles.bold}>Your plan pacing: </Text>
                  {fit.planPacingSummary}
                </Text>
              ) : null}

              {fit?.missingDataNotes && fit.missingDataNotes.length > 0 ? (
                <View style={styles.missingBox}>
                  <Text style={styles.missingTitle}>Complete your data for deeper accuracy</Text>
                  {fit.missingDataNotes.map((note, idx) => (
                    <Text key={idx} style={styles.missingText}>
                      • {note}
                    </Text>
                  ))}
                  <View style={styles.missingLinks}>
                    {!fit.dataCompleteness.hasProfile || !fit.dataCompleteness.hasSkinType ? (
                      <Pressable
                        onPress={() => navigateAndClose('/(tabs)/profile')}
                        style={styles.inlineLinkBtn}
                      >
                        <Text style={styles.inlineLinkText}>Update Profile →</Text>
                      </Pressable>
                    ) : null}
                    {!fit.dataCompleteness.hasCurrentRoutine ? (
                      <Pressable
                        onPress={() => navigateAndClose('/(tabs)/profile')}
                        style={styles.inlineLinkBtn}
                      >
                        <Text style={styles.inlineLinkText}>Add Current Shelf →</Text>
                      </Pressable>
                    ) : null}
                    {!fit.dataCompleteness.hasScan ? (
                      <Pressable
                        onPress={() => navigateAndClose('/(tabs)/scan')}
                        style={styles.inlineLinkBtn}
                      >
                        <Text style={styles.inlineLinkText}>Start Skin Scan →</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {/* Add to Current Routine Action with conflict safeguard */}
              {fit?.inCurrentRoutine ? (
                <View style={styles.onShelfRow}>
                  <Ionicons name="checkmark-done" size={16} color={COLORS.successText} />
                  <Text style={styles.onShelfText}>Already tracked on your current routine shelf</Text>
                </View>
              ) : (
                <View style={{ gap: 8, marginTop: 4 }}>
                  {confirmConflict ? (
                    <View style={styles.conflictConfirmBox}>
                      <Text style={styles.conflictConfirmText}>
                        This formula overlaps with a sensitivity or active on your current shelf. Only add it if you alternate nights or have patch-tested first.
                      </Text>
                      <View style={styles.rowGap}>
                        <SecondaryButton
                          title="Cancel"
                          onPress={() => setConfirmConflict(false)}
                          style={{ flex: 1 }}
                        />
                        <PrimaryButton
                          title="Add Anyway"
                          onPress={handleRoutinePress}
                          loading={savingRoutine}
                          style={{ flex: 1, backgroundColor: COLORS.warning }}
                        />
                      </View>
                    </View>
                  ) : (
                    <PrimaryButton
                      title={
                        hasConflictOrAvoid
                          ? 'Review & Add to Current Routine'
                          : 'Add to My Current Routine'
                      }
                      onPress={handleRoutinePress}
                      loading={savingRoutine}
                    />
                  )}
                </View>
              )}
            </View>

            {/* Key Ingredients — Deep-link directly into Ingredients Hub */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Key Ingredients (Tap to Inspect)</Text>
              <View style={styles.chipWrap}>
                {product.keyIngredients.map((ing) => (
                  <Pressable
                    key={ing}
                    onPress={() => inspectIngredient(ing)}
                    style={styles.ingLinkChip}
                    accessibilityRole="button"
                    accessibilityLabel={`Inspect ${ing} in Ingredients Library`}
                  >
                    <Text style={styles.ingLinkText}>{ing}</Text>
                    <Ionicons name="arrow-forward" size={12} color={COLORS.deepAccent} />
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Layering & How to Use */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Layering & Routine Fit</Text>
              <Text style={styles.bodyLine}>{fit?.layeringGuidance || product.pacingNotes}</Text>
              <Text style={styles.bodySub}>
                <Text style={styles.bold}>How to use: </Text>
                {product.howToUse}
              </Text>
              {product.zoneAffinity && product.zoneAffinity.length > 0 ? (
                <View style={styles.chipWrap}>
                  {product.zoneAffinity.map((z) => (
                    <View key={z} style={styles.zoneChip}>
                      <Text style={styles.zoneChipText}>{formatZoneLabel(z)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* Benefits */}
            {product.benefits && product.benefits.length > 0 ? (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionTitle}>Key Benefits</Text>
                {product.benefits.map((b, i) => (
                  <Text key={i} style={styles.bodyLine}>
                    • {b}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Skin-Type Fit Matrix */}
            {product.skinTypeFit ? (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionTitle}>Skin-Type Fit Matrix</Text>
                <View style={styles.compatGrid}>
                  {SKIN_TYPE_ROWS.map((row) => {
                    const p = compatPillStyle(product.skinTypeFit?.[row.key]);
                    return (
                      <View
                        key={row.key}
                        style={[styles.compatCell, { backgroundColor: p.bg, borderColor: p.border }]}
                      >
                        <Text style={styles.compatType}>{row.label}</Text>
                        <Text style={[styles.compatRating, { color: p.text }]}>{p.label}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.rowGap}>
              <SecondaryButton
                title={product.isWishlisted ? 'Remove Saved' : 'Save Product'}
                onPress={() => onToggleWishlist(product)}
                style={{ flex: 1 }}
              />
              <SecondaryButton title="Close" onPress={onClose} style={{ flex: 1 }} />
            </View>

            <Text style={styles.source}>
              Source: {product.source} • Verified {product.verificationDate}
            </Text>
            <Text style={styles.disclaimer}>
              Cosmetic skincare guidance only — not medical advice. Prices shown only when directly verified.
            </Text>
          </ScrollView>
        </MotionCardReveal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(54, 41, 44, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 20 : 12,
  },
  dialogShell: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '90%',
    backgroundColor: COLORS.background,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...crossShadow({ color: '#493B3D', opacity: 0.18, radius: 24, offsetY: 10, elevation: 10 }),
  },
  scrollContent: { padding: SPACING.md + 2, gap: 12 },
  visualHeader: { position: 'relative' },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 253, 251, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(73,59,61,0.12)',
  },
  saveBtn: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 253, 251, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(73,59,61,0.12)',
  },
  visualCaption: {
    fontFamily: FONTS.body,
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: -4,
  },
  titleBlock: { gap: 3 },
  brandLabel: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.deepAccent,
    letterSpacing: 0.7,
  },
  title: { fontFamily: FONTS.headingSemi, fontSize: 21, color: COLORS.textPrimary },
  description: {
    fontFamily: FONTS.body,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textPrimary,
    marginTop: 3,
  },
  price: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent, marginTop: 2 },
  unverifiedPrice: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  fitCard: { borderWidth: 1, borderRadius: RADII.md, padding: SPACING.md, gap: 10 },
  fitHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fitEyebrow: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.textSecondary,
    letterSpacing: 0.7,
  },
  fitStatusTitle: { fontFamily: FONTS.headingSemi, fontSize: 18 },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  scoreText: { fontFamily: FONTS.headingSemi, fontSize: 15 },
  scoreSub: { fontFamily: FONTS.body, fontSize: 10, opacity: 0.8 },
  bulletGroup: { gap: 5 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  fitBulletText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
  },
  cautionBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: RADII.sm,
    padding: 9,
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(184, 84, 90, 0.25)',
  },
  cautionText: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.danger,
  },
  pacingLine: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textPrimary,
  },
  missingBox: {
    backgroundColor: 'rgba(255, 253, 251, 0.85)',
    borderRadius: RADII.sm,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  missingTitle: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.textPrimary },
  missingText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  missingLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  inlineLinkBtn: {
    backgroundColor: COLORS.blushSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  inlineLinkText: { fontFamily: FONTS.bodySemi, fontSize: 11.5, color: COLORS.deepAccent },
  onShelfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  onShelfText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.successText },
  conflictConfirmBox: {
    backgroundColor: COLORS.warningBg,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.warning,
    padding: 10,
    gap: 8,
  },
  conflictConfirmText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textPrimary,
  },
  rowGap: { flexDirection: 'row', gap: 8 },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 7,
  },
  sectionTitle: { fontFamily: FONTS.headingSemi, fontSize: 14, color: COLORS.textPrimary },
  bodyLine: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
  },
  bodySub: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  bold: { fontFamily: FONTS.bodySemi, color: COLORS.textPrimary },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ingLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.blushSoft,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.accent,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  ingLinkText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  zoneChip: {
    backgroundColor: COLORS.beige,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  zoneChipText: { fontFamily: FONTS.bodyMedium, fontSize: 11.5, color: COLORS.textPrimary },
  compatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  compatCell: {
    flexGrow: 1,
    minWidth: 74,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  compatType: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.textPrimary },
  compatRating: { fontFamily: FONTS.bodyMedium, fontSize: 11 },
  source: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  disclaimer: {
    fontFamily: FONTS.body,
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});

