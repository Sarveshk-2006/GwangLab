import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { apiRequest } from '../src/api/client';
import { MotionCardReveal, MotionSkeletonCard } from '../src/components/Motion';
import { ProductDetailModal } from '../src/components/ProductDetailModal';
import { ProductVisual } from '../src/components/ProductVisual';
import { Card, Chip, EmptyState, ErrorState } from '../src/components/UI';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, crossShadow, FONTS, RADII, SPACING } from '../src/theme/tokens';
import { triggerLightImpact, triggerSelectionHaptic } from '../src/utils/haptics';
import {
  formatMetricName,
  formatTimingShort,
  getFitTone,
} from '../src/utils/ingredientIntelligence';
import {
  appendProductToRoutineText,
  deriveProductCategories,
  filterAndSortProducts,
  ProductContextSummary,
  ProductItem,
  ProductSlotFilter,
  ProductSortMode,
  ProductViewMode,
} from '../src/utils/productIntelligence';

function ProductHoverPreview({ product, visible }: { product: ProductItem; visible: boolean }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      progress.value = visible ? 1 : 0;
      return;
    }
    progress.value = withTiming(visible ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, reduced, visible]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -6 }, { scale: 0.97 + progress.value * 0.03 }],
  }));

  if (!visible) return null;

  const fit = product.skinFit;
  const tone = getFitTone(fit?.status);

  return (
    <Animated.View style={[styles.hoverPreview, animStyle, { pointerEvents: 'none' }]}>
      <ProductVisual
        visualGroup={product.visualGroup}
        category={product.category}
        imageUrl={product.imageUrl}
        imageAlt={product.imageAlt || product.name}
        routineSlot={product.routineSlot}
        spfRequired={product.spfRequired}
        height={118}
        borderRadius={RADII.sm}
        showSlotBadge
      />
      <View style={styles.hoverMeta}>
        {product.visualCaption ? (
          <Text style={styles.hoverCaption} numberOfLines={2}>
            {product.visualCaption}
          </Text>
        ) : null}
        <Text style={styles.hoverActives} numberOfLines={1}>
          Key actives: {product.keyIngredients.slice(0, 3).join(', ')}
        </Text>
        <View style={styles.hoverRow}>
          {fit ? (
            <View style={[styles.miniFitPill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
              <Text style={[styles.miniFitText, { color: tone.text }]}>{fit.label}</Text>
            </View>
          ) : null}
          <Text style={styles.hoverSlotText}>{formatTimingShort(product.routineSlot)}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

function ProductGridCard({
  product,
  wideCard,
  hovered,
  onHoverChange,
  onOpen,
  onToggleWishlist,
}: {
  product: ProductItem;
  wideCard: boolean;
  hovered: boolean;
  onHoverChange: (hov: boolean) => void;
  onOpen: () => void;
  onToggleWishlist: () => void;
}) {
  const fit = product.skinFit;
  const tone = getFitTone(fit?.status);
  const canHover = Platform.OS === 'web';

  return (
    <View
      style={[
        styles.gridItem,
        wideCard && styles.gridItemWide,
        hovered && styles.gridItemHovered,
      ]}
    >
      <View style={[styles.card, hovered && styles.cardHovered]}>
        <Pressable
          onPress={onOpen}
          onHoverIn={canHover ? () => onHoverChange(true) : undefined}
          onHoverOut={canHover ? () => onHoverChange(false) : undefined}
          onFocus={canHover ? () => onHoverChange(true) : undefined}
          onBlur={canHover ? () => onHoverChange(false) : undefined}
          accessibilityRole="button"
          accessibilityLabel={`Open ${product.brand} ${product.name} details and skin fit`}
          style={[
            styles.cardHitArea,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as object) : undefined,
          ]}
        >
          <View style={styles.cardTopRow}>
            <ProductVisual
              visualGroup={product.visualGroup}
              category={product.category}
              imageUrl={product.imageUrl}
              imageAlt={product.imageAlt || product.name}
              routineSlot={product.routineSlot}
              spfRequired={product.spfRequired}
              size={68}
              borderRadius={RADII.sm}
            />
            <View style={styles.cardHeaderText}>
              <Text style={styles.brand}>
                {product.brand.toUpperCase()} • {product.category.toUpperCase()}
              </Text>
              <Text style={styles.name} numberOfLines={2}>
                {product.name}
              </Text>
            </View>
          </View>

        <Text style={styles.desc} numberOfLines={2}>
          {product.description}
        </Text>

        <View style={styles.badgeRow}>
          {fit ? (
            <View style={[styles.fitBadge, { backgroundColor: tone.bg, borderColor: tone.border }]}>
              <Text style={[styles.fitBadgeText, { color: tone.text }]}>{tone.shortLabel}</Text>
            </View>
          ) : null}
          {fit?.inCurrentRoutine ? (
            <View style={styles.routineBadge}>
              <Ionicons name="checkmark-circle" size={11} color={COLORS.successText} />
              <Text style={styles.routineBadgeText}>In Routine</Text>
            </View>
          ) : null}
          {fit && fit.routineConflictsFound.length > 0 ? (
            <View style={styles.conflictBadge}>
              <Ionicons name="warning" size={11} color={COLORS.danger} />
              <Text style={styles.conflictBadgeText}>Conflict</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          Key actives: {product.keyIngredients.join(', ')}
        </Text>

        {product.priceVerified && product.price !== undefined ? (
          <Text style={styles.price}>
            {product.currency || 'USD'} {product.price}
          </Text>
        ) : (
          <Text style={styles.unverifiedPrice}>Price unverified — check retailer</Text>
        )}

        <View style={styles.cardFooter}>
          <Text style={styles.slotFoot}>
            {formatTimingShort(product.routineSlot)}
            {product.spfRequired ? ' · SPF' : ''}
            {product.size ? ` · ${product.size}` : ''}
          </Text>
          <Text style={styles.ctaFoot}>Fits my skin? →</Text>
        </View>

        {canHover ? <ProductHoverPreview product={product} visible={hovered} /> : null}
        </Pressable>
        <Pressable
          onPress={() => {
            triggerLightImpact();
            onToggleWishlist();
          }}
          hitSlop={8}
          style={[
            styles.saveFloatBtn,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as object) : undefined,
          ]}
          accessibilityRole="button"
          accessibilityLabel={product.isWishlisted ? `Remove ${product.name} from saved` : `Save ${product.name}`}
        >
          <Ionicons
            name={product.isWishlisted ? 'bookmark' : 'bookmark-outline'}
            size={20}
            color={COLORS.deepAccent}
          />
        </Pressable>
      </View>
    </View>
  );
}

export default function ProductsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 740;
  const { skinProfile, setSkinProfile } = useAuth();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [contextSummary, setContextSummary] = useState<ProductContextSummary | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [slot, setSlot] = useState<ProductSlotFilter>('ALL');
  const [viewMode, setViewMode] = useState<ProductViewMode>('all');
  const [sortMode, setSortMode] = useState<ProductSortMode>('best_fit');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{
        products: ProductItem[];
        contextSummary?: ProductContextSummary;
      }>('/products');
      setProducts(res.products || []);
      if (res.contextSummary) setContextSummary(res.contextSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => deriveProductCategories(products), [products]);

  const displayed = useMemo(
    () =>
      filterAndSortProducts(products, {
        query,
        category,
        slot,
        viewMode,
        sortMode,
      }),
    [products, query, category, slot, viewMode, sortMode]
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p._id === selectedId) || null,
    [products, selectedId]
  );

  const inRoutineCount = useMemo(
    () => products.filter((p) => p.skinFit?.inCurrentRoutine).length,
    [products]
  );

  async function toggleWishlist(p: ProductItem) {
    try {
      if (p.isWishlisted) {
        await apiRequest(`/products/wishlist/${p._id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/products/wishlist/${p._id}`, { method: 'POST' });
      }
      setProducts((prev) =>
        prev.map((item) => (item._id === p._id ? { ...item, isWishlisted: !p.isWishlisted } : item))
      );
    } catch (err) {
      Alert.alert(
        'Wishlist Error',
        err instanceof Error ? err.message : 'Could not update wishlist right now.'
      );
    }
  }

  async function handleAddToRoutine(p: ProductItem) {
    setSavingRoutine(true);
    try {
      const { nextValue, alreadyPresent } = appendProductToRoutineText(
        skinProfile?.currentRoutine,
        p.name
      );
      if (alreadyPresent) return;

      const updated = await apiRequest<{ skinProfile: typeof skinProfile }>('/skin-profile', {
        method: 'PUT',
        body: JSON.stringify({ currentRoutine: nextValue }),
      });
      if (updated.skinProfile) {
        setSkinProfile(updated.skinProfile);
      }
      await load();
      Alert.alert(
        'Added to Your Shelf',
        `${p.name} is now tracked in your current routine. Active-conflict checks updated automatically.`
      );
    } catch (err) {
      Alert.alert(
        'Could Not Update Routine',
        err instanceof Error ? err.message : 'Please try again in a moment.'
      );
    } finally {
      setSavingRoutine(false);
    }
  }

  const clearFilters = () => {
    triggerSelectionHaptic();
    setQuery('');
    setCategory('All');
    setSlot('ALL');
    setViewMode('all');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.outer}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
    >
      <View style={styles.container}>
        {/* Personalization Context Header */}
        <MotionCardReveal delay={0} distance={8}>
          <Card style={styles.contextCard}>
            <Text style={styles.eyebrow}>CURATED K-BEAUTY HUB</Text>
            <Text style={styles.heroTitle}>
              {products.length > 0
                ? `${products.length} Curated Formulations`
                : 'Curated K-Beauty Products'}
            </Text>
            <Text style={styles.heroSub}>
              {contextSummary?.hasProfile || contextSummary?.hasScan
                ? `Fit badges reflect your real profile${contextSummary.skinType ? ` (${contextSummary.skinType})` : ''}${contextSummary.pacing ? `, ${contextSummary.pacing} pacing` : ''}${contextSummary.weakestMetric ? `, and scan focus (${formatMetricName(contextSummary.weakestMetric)})` : ''}. Unverified prices stay hidden.`
                : 'Explore verified Korean skincare staples with real active checks and direct links into the Ingredients Library.'}
            </Text>

            {contextSummary && (!contextSummary.hasProfile || !contextSummary.hasScan) ? (
              <View style={styles.ctaStrip}>
                {!contextSummary.hasProfile ? (
                  <Pressable
                    onPress={() => router.push('/(tabs)/profile' as never)}
                    style={styles.ctaPill}
                  >
                    <Ionicons name="person-outline" size={14} color={COLORS.deepAccent} />
                    <Text style={styles.ctaPillText}>Add Skin Type & Shelf</Text>
                  </Pressable>
                ) : null}
                {!contextSummary.hasScan ? (
                  <Pressable
                    onPress={() => router.push('/(tabs)/scan' as never)}
                    style={styles.ctaPill}
                  >
                    <Ionicons name="scan-outline" size={14} color={COLORS.deepAccent} />
                    <Text style={styles.ctaPillText}>Take Skin Scan</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {contextSummary?.recentIrritation ? (
              <View style={styles.irritationBanner}>
                <Ionicons name="leaf-outline" size={14} color="#7C4D25" />
                <Text style={styles.irritationText}>
                  Recent check-in noted sensitivity — calming barrier staples are boosted and potent actives are paused/flagged.
                </Text>
              </View>
            ) : null}
          </Card>
        </MotionCardReveal>

        {/* Search Input */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#9D8D90" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search brand, product, or key ingredient..."
            placeholderTextColor="#9D8D90"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            cursorColor={COLORS.deepAccent}
            selectionColor={COLORS.blush}
            accessibilityLabel="Search products"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color="#9D8D90" />
            </Pressable>
          ) : null}
        </View>

        {/* View Mode + Sort */}
        <View style={styles.controlsRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
            <Chip
              label="All"
              selected={viewMode === 'all'}
              onPress={() => {
                triggerSelectionHaptic();
                setViewMode('all');
              }}
            />
            <Chip
              label="Best Fit"
              selected={viewMode === 'best_fit'}
              onPress={() => {
                triggerSelectionHaptic();
                setViewMode('best_fit');
              }}
            />
            <Chip
              label={`In My Routine${inRoutineCount > 0 ? ` (${inRoutineCount})` : ''}`}
              selected={viewMode === 'in_routine'}
              onPress={() => {
                triggerSelectionHaptic();
                setViewMode('in_routine');
              }}
            />
            <Chip
              label="Saved"
              selected={viewMode === 'saved'}
              onPress={() => {
                triggerSelectionHaptic();
                setViewMode('saved');
              }}
            />
          </ScrollView>

          <Pressable
            onPress={() => {
              triggerSelectionHaptic();
              setSortMode((prev) =>
                prev === 'best_fit' ? 'brand' : prev === 'brand' ? 'category' : 'best_fit'
              );
            }}
            style={styles.sortBtn}
            accessibilityRole="button"
            accessibilityLabel="Cycle product sort order"
          >
            <Ionicons name="swap-vertical" size={14} color={COLORS.deepAccent} />
            <Text style={styles.sortText}>
              {sortMode === 'best_fit' ? 'Best Fit' : sortMode === 'brand' ? 'Brand' : 'Category'}
            </Text>
          </Pressable>
        </View>

        {/* Category + AM/PM Slot Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {categories.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              selected={category === cat}
              onPress={() => {
                triggerSelectionHaptic();
                setCategory(cat);
              }}
            />
          ))}
        </ScrollView>

        <View style={styles.slotRow}>
          {(['ALL', 'AM', 'PM'] as ProductSlotFilter[]).map((s) => (
            <Pressable
              key={s}
              onPress={() => {
                triggerSelectionHaptic();
                setSlot(s);
              }}
              style={[styles.slotChip, slot === s && styles.slotChipActive]}
            >
              <Text style={[styles.slotChipText, slot === s && styles.slotChipTextActive]}>
                {s === 'ALL' ? 'All Slots (AM & PM)' : s === 'AM' ? 'AM Morning' : 'PM Evening'}
              </Text>
            </Pressable>
          ))}
        </View>

        {!loading && !error ? (
          <Text style={styles.countText}>
            Showing {displayed.length} of {products.length} products
            {Platform.OS === 'web'
              ? ' · Hover any card for texture preview'
              : ' · Tap any card for skin-fit popup'}
          </Text>
        ) : null}

        {loading ? (
          <View style={{ gap: 12 }}>
            <MotionSkeletonCard lines={3} />
            <MotionSkeletonCard lines={3} />
            <MotionSkeletonCard lines={2} />
          </View>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : displayed.length === 0 ? (
          <EmptyState
            title="No matching products"
            description="Try clearing your search or switching category / AM–PM filters."
            actionLabel="Clear Filters"
            onAction={clearFilters}
          />
        ) : (
          <View style={[styles.grid, wide && styles.gridWide]}>
            {displayed.map((p) => (
              <ProductGridCard
                key={p._id}
                product={p}
                wideCard={wide}
                hovered={hoveredId === p._id}
                onHoverChange={(hov) =>
                  setHoveredId((prev) => (hov ? p._id : prev === p._id ? null : prev))
                }
                onOpen={() => {
                  triggerSelectionHaptic();
                  setSelectedId(p._id);
                }}
                onToggleWishlist={() => toggleWishlist(p)}
              />
            ))}
          </View>
        )}

        <ProductDetailModal
          product={selectedProduct}
          visible={Boolean(selectedProduct)}
          onClose={() => setSelectedId(null)}
          onToggleWishlist={toggleWishlist}
          onAddToRoutine={handleAddToRoutine}
          savingRoutine={savingRoutine}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  outer: { padding: SPACING.lg, paddingBottom: 40 },
  container: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 12 },
  contextCard: { backgroundColor: COLORS.ivory, gap: 8 },
  eyebrow: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.deepAccent,
    letterSpacing: 0.9,
  },
  heroTitle: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
  heroSub: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  ctaStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.blushSoft,
    borderColor: COLORS.accent,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  ctaPillText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  irritationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.warningBg,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: 'rgba(198, 139, 89, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  irritationText: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    lineHeight: 17,
    color: '#7C4D25',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
  controlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipsScroll: { gap: 7, paddingVertical: 1, alignItems: 'center' },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: 36,
  },
  sortText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  slotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  slotChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotChipActive: { backgroundColor: COLORS.aiAccent, borderColor: '#9E8FB5' },
  slotChipText: { fontFamily: FONTS.bodyMedium, fontSize: 11.5, color: COLORS.textSecondary },
  slotChipTextActive: { fontFamily: FONTS.bodySemi, color: COLORS.aiText },
  countText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  grid: { gap: 12 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  gridItem: { width: '100%', position: 'relative', zIndex: 1 },
  gridItemWide: { width: '48.8%' },
  gridItemHovered: { zIndex: 20 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
    ...crossShadow({ color: '#C47791', opacity: 0.06, radius: 10, offsetY: 3, elevation: 1 }),
  },
  cardHitArea: {
    padding: SPACING.md,
    gap: 7,
  },
  saveFloatBtn: {
    position: 'absolute',
    top: SPACING.md,
    right: SPACING.md,
    zIndex: 5,
    padding: 2,
  },
  cardHovered: {
    borderColor: COLORS.accent,
    ...crossShadow({ color: '#A85D79', opacity: 0.14, radius: 16, offsetY: 6, elevation: 4 }),
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingRight: 28 },
  cardHeaderText: { flex: 1, gap: 2 },
  brand: {
    fontFamily: FONTS.bodySemi,
    fontSize: 9.5,
    color: COLORS.deepAccent,
    letterSpacing: 0.65,
  },
  name: { fontFamily: FONTS.headingSemi, fontSize: 15.5, lineHeight: 20, color: COLORS.textPrimary },
  desc: { fontFamily: FONTS.body, fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  fitBadge: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  fitBadgeText: { fontFamily: FONTS.bodySemi, fontSize: 10.5 },
  routineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDF4EA',
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  routineBadgeText: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.successText },
  conflictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  conflictBadgeText: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.danger },
  meta: { fontFamily: FONTS.bodyMedium, fontSize: 11.5, color: COLORS.textSecondary },
  price: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.deepAccent },
  unverifiedPrice: { fontFamily: FONTS.body, fontSize: 11.5, color: COLORS.textSecondary },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(233, 221, 211, 0.7)',
    paddingTop: 7,
  },
  slotFoot: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.textSecondary },
  ctaFoot: { fontFamily: FONTS.bodySemi, fontSize: 11.5, color: COLORS.deepAccent },
  hoverPreview: {
    marginTop: 4,
    padding: 9,
    borderRadius: RADII.md,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.blush,
    gap: 7,
    ...crossShadow({ color: '#493B3D', opacity: 0.08, radius: 12, offsetY: 4, elevation: 3 }),
  },
  hoverMeta: { gap: 4 },
  hoverCaption: {
    fontFamily: FONTS.body,
    fontSize: 11.5,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  hoverActives: { fontFamily: FONTS.bodyMedium, fontSize: 11, color: COLORS.textPrimary },
  hoverRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  miniFitPill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  miniFitText: { fontFamily: FONTS.bodySemi, fontSize: 10 },
  hoverSlotText: { fontFamily: FONTS.bodySemi, fontSize: 10.5, color: COLORS.deepAccent },
});
