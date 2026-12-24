import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { AI_REQUEST_TIMEOUT_MS, apiRequest } from '../src/api/client';
import { IngredientDetailModal } from '../src/components/IngredientDetailModal';
import { IngredientVisual } from '../src/components/IngredientVisual';
import { MotionCardReveal, MotionSkeletonCard } from '../src/components/Motion';
import { Card, Chip, EmptyState, ErrorState } from '../src/components/UI';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, crossShadow, FONTS, RADII, SPACING } from '../src/theme/tokens';
import { triggerLightImpact, triggerSelectionHaptic } from '../src/utils/haptics';
import {
  appendIngredientToRoutineText,
  deriveCategories,
  deriveConcerns,
  filterAndSortIngredients,
  formatMetricName,
  formatZoneLabel,
  getFitTone,
  IngredientContextSummary,
  IngredientItem,
  IngredientSortMode,
  IngredientViewMode,
} from '../src/utils/ingredientIntelligence';

function HoverVisualPreview({ ingredient, visible }: { ingredient: IngredientItem; visible: boolean }) {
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

  const fit = ingredient.skinFit;
  const tone = getFitTone(fit?.status);

  return (
    <Animated.View style={[styles.hoverPreview, animStyle, { pointerEvents: 'none' }]}>
      <IngredientVisual
        visualGroup={ingredient.visualGroup}
        category={ingredient.category}
        imageUrl={ingredient.imageUrl}
        imageAlt={ingredient.imageAlt || ingredient.name}
        timing={ingredient.suggestedTiming?.period}
        spfRequired={ingredient.suggestedTiming?.spfRequired}
        height={118}
        borderRadius={RADII.sm}
        showTimingBadge
      />
      <View style={styles.hoverMeta}>
        {ingredient.visualCaption ? (
          <Text style={styles.hoverCaption} numberOfLines={2}>
            {ingredient.visualCaption}
          </Text>
        ) : null}
        <View style={styles.hoverRow}>
          {fit ? (
            <View style={[styles.miniFitPill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
              <Text style={[styles.miniFitText, { color: tone.text }]}>{fit.label}</Text>
            </View>
          ) : null}
          {ingredient.zoneAffinity && ingredient.zoneAffinity.length > 0 ? (
            <Text style={styles.hoverZoneText}>
              {ingredient.zoneAffinity.slice(0, 2).map(formatZoneLabel).join(' · ')}
            </Text>
          ) : null}
        </View>
        {fit?.reasons && fit.reasons.length > 0 ? (
          <Text style={styles.hoverReason} numberOfLines={2}>
            {fit.reasons[0]}
          </Text>
        ) : fit?.cautionNotes && fit.cautionNotes.length > 0 ? (
          <Text style={[styles.hoverReason, { color: COLORS.danger }]} numberOfLines={2}>
            {fit.cautionNotes[0]}
          </Text>
        ) : (
          <Text style={styles.hoverReason} numberOfLines={1}>
            Click to see full skin-fit & layering guide
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

function IngredientGridCard({
  item,
  wideCard,
  hovered,
  onHoverChange,
  onOpen,
  onToggleFavorite,
}: {
  item: IngredientItem;
  wideCard: boolean;
  hovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  const fit = item.skinFit;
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
          accessibilityLabel={`Open ${item.name} details and skin fit`}
          style={[
            styles.cardHitArea,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as object) : undefined,
          ]}
        >
          <View style={styles.cardTopRow}>
            <IngredientVisual
              visualGroup={item.visualGroup}
              category={item.category}
              imageUrl={item.imageUrl}
              imageAlt={item.imageAlt || item.name}
              timing={item.suggestedTiming?.period}
              spfRequired={item.suggestedTiming?.spfRequired}
              size={68}
              borderRadius={RADII.sm}
            />
            <View style={styles.cardHeaderText}>
              <Text style={styles.cat}>{item.category.toUpperCase()}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              {item.inciName ? (
                <Text style={styles.inci} numberOfLines={1}>
                  {item.inciName}
                </Text>
              ) : item.koreanName ? (
                <Text style={styles.kr} numberOfLines={1}>
                  {item.koreanName}
                </Text>
              ) : null}
            </View>
          </View>

        <Text style={styles.desc} numberOfLines={2}>
          {item.role ? `${item.role} — ` : ''}
          {item.description}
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

        <View style={styles.benefitChips}>
          {item.benefits.slice(0, 2).map((b, i) => (
            <Text key={i} style={styles.benefitTag} numberOfLines={1}>
              {b}
            </Text>
          ))}
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.timingFoot}>
            {item.suggestedTiming?.period === 'AM'
              ? 'AM'
              : item.suggestedTiming?.period === 'PM'
              ? 'PM'
              : 'AM & PM'}
            {item.suggestedTiming?.spfRequired ? ' · SPF' : ''}
          </Text>
          <Text style={styles.ctaFoot}>Fits my skin? →</Text>
        </View>

        {canHover ? <HoverVisualPreview ingredient={item} visible={hovered} /> : null}
        </Pressable>
        <Pressable
          onPress={() => {
            triggerLightImpact();
            onToggleFavorite();
          }}
          hitSlop={8}
          style={[
            styles.favFloatBtn,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as object) : undefined,
          ]}
          accessibilityRole="button"
          accessibilityLabel={item.isFavorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
        >
          <Ionicons
            name={item.isFavorite ? 'heart' : 'heart-outline'}
            size={21}
            color={COLORS.deepAccent}
          />
        </Pressable>
      </View>
    </View>
  );
}

export default function IngredientsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 740;
  const { skinProfile, setSkinProfile } = useAuth();

  const [items, setItems] = useState<IngredientItem[]>([]);
  const [contextSummary, setContextSummary] = useState<IngredientContextSummary | null>(null);
  const [query, setQuery] = useState(typeof params.q === 'string' ? params.q : '');

  useEffect(() => {
    if (typeof params.q === 'string' && params.q.trim()) {
      setQuery(params.q.trim());
    }
  }, [params.q]);
  const [category, setCategory] = useState('All');
  const [concern, setConcern] = useState('All');
  const [viewMode, setViewMode] = useState<IngredientViewMode>('all');
  const [sortMode, setSortMode] = useState<IngredientSortMode>('best_fit');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<Record<string, { text: string; isFallback: boolean }>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{
        ingredients: IngredientItem[];
        contextSummary?: IngredientContextSummary;
      }>('/ingredients');
      setItems(res.ingredients || []);
      if (res.contextSummary) {
        setContextSummary(res.contextSummary);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ingredients');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => deriveCategories(items), [items]);
  const concerns = useMemo(() => deriveConcerns(items), [items]);

  const displayed = useMemo(
    () =>
      filterAndSortIngredients(items, {
        query,
        category,
        concern,
        viewMode,
        sortMode,
      }),
    [items, query, category, concern, viewMode, sortMode]
  );

  const selectedItem = useMemo(
    () => items.find((i) => i._id === selectedId) || null,
    [items, selectedId]
  );

  const inRoutineCount = useMemo(
    () => items.filter((i) => i.skinFit?.inCurrentRoutine).length,
    [items]
  );

  async function toggleFavorite(id: string) {
    try {
      const res = await apiRequest<{ isFavorite: boolean }>(`/ingredients/${id}/favorite`, {
        method: 'POST',
      });
      setItems((prev) =>
        prev.map((item) => (item._id === id ? { ...item, isFavorite: res.isFavorite } : item))
      );
    } catch (err) {
      Alert.alert(
        'Favourite Error',
        err instanceof Error ? err.message : 'Could not update favourite right now.'
      );
    }
  }

  async function handleAddToRoutine(ing: IngredientItem) {
    setSavingRoutine(true);
    try {
      const { nextValue, alreadyPresent } = appendIngredientToRoutineText(
        skinProfile?.currentRoutine,
        ing.name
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
        `${ing.name} is now tracked in your current routine. Active-conflict checks updated automatically.`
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

  async function askAiFit(ing: IngredientItem) {
    setAiLoadingId(ing._id);
    try {
      const res = await apiRequest<{
        explanation: string;
        aiSource?: 'gemini' | 'fallback';
        fallbackUsed?: boolean;
      }>('/ai/ingredient-explanation', {
        method: 'POST',
        body: JSON.stringify({ ingredientId: ing._id, ingredientName: ing.name }),
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      setAiNote((prev) => ({
        ...prev,
        [ing._id]: {
          text: res.explanation,
          isFallback: res.aiSource === 'fallback' || res.fallbackUsed === true,
        },
      }));
    } catch {
      setAiNote((prev) => ({
        ...prev,
        [ing._id]: { text: 'Could not fetch extra AI note right now.', isFallback: true },
      }));
    } finally {
      setAiLoadingId(null);
    }
  }

  const clearFilters = () => {
    triggerSelectionHaptic();
    setQuery('');
    setCategory('All');
    setConcern('All');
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
            <View style={styles.contextHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>INGREDIENT INTELLIGENCE</Text>
                <Text style={styles.heroTitle}>
                  {items.length > 0 ? `${items.length} K-Beauty Actives & Calm Helpers` : 'K-Beauty Ingredient Hub'}
                </Text>
                <Text style={styles.heroSub}>
                  {contextSummary?.hasProfile || contextSummary?.hasScan
                    ? `Fit scores reflect your real profile${contextSummary.skinType ? ` (${contextSummary.skinType})` : ''}${contextSummary.weakestMetric ? `, latest scan focus (${formatMetricName(contextSummary.weakestMetric)})` : ''}${contextSummary.hasCurrentRoutine ? `, and ${inRoutineCount} matched shelf active(s)` : ''}.`
                    : 'Tap any ingredient for full INCI info, visual preview, and real compatibility checks.'}
                </Text>
              </View>
            </View>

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
                  Recent check-in noted sensitivity — calming barrier ingredients are prioritized and strong actives are flagged.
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
            placeholder="Search name, INCI, concern, or benefit..."
            placeholderTextColor="#9D8D90"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            cursorColor={COLORS.deepAccent}
            selectionColor={COLORS.blush}
            accessibilityLabel="Search ingredients"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color="#9D8D90" />
            </Pressable>
          ) : null}
        </View>

        {/* Primary View Mode & Sort Controls */}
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
              label="Best Fit for Me"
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
              label="Favourites"
              selected={viewMode === 'favorites'}
              onPress={() => {
                triggerSelectionHaptic();
                setViewMode('favorites');
              }}
            />
          </ScrollView>

          <Pressable
            onPress={() => {
              triggerSelectionHaptic();
              setSortMode((prev) => (prev === 'best_fit' ? 'az' : prev === 'az' ? 'category' : 'best_fit'));
            }}
            style={styles.sortBtn}
            accessibilityRole="button"
            accessibilityLabel="Cycle ingredient sort order"
          >
            <Ionicons name="swap-vertical" size={14} color={COLORS.deepAccent} />
            <Text style={styles.sortText}>
              {sortMode === 'best_fit' ? 'Best Fit' : sortMode === 'az' ? 'A–Z' : 'Category'}
            </Text>
          </Pressable>
        </View>

        {/* Category Filter Chips */}
        {categories.length > 1 ? (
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
        ) : null}

        {/* Concern Filter Chips */}
        {concerns.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
            {concerns.slice(0, 10).map((c) => (
              <Pressable
                key={c}
                onPress={() => {
                  triggerSelectionHaptic();
                  setConcern(c);
                }}
                style={[styles.concernChip, concern === c && styles.concernChipActive]}
              >
                <Text style={[styles.concernText, concern === c && styles.concernTextActive]}>
                  {c === 'All' ? 'All Concerns' : c}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {/* Results Count */}
        {!loading && !error ? (
          <Text style={styles.countText}>
            Showing {displayed.length} of {items.length} ingredients
            {Platform.OS === 'web' ? ' · Hover any card for visual preview' : ' · Tap any card for skin-fit popup'}
          </Text>
        ) : null}

        {/* Content */}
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
            title="No matching ingredients"
            description="Try clearing your search or switching category/concern filters."
            actionLabel="Clear Filters"
            onAction={clearFilters}
          />
        ) : (
          <View style={[styles.grid, wide && styles.gridWide]}>
            {displayed.map((ing) => (
              <IngredientGridCard
                key={ing._id}
                item={ing}
                wideCard={wide}
                hovered={hoveredId === ing._id}
                onHoverChange={(isHov) => setHoveredId((prev) => (isHov ? ing._id : prev === ing._id ? null : prev))}
                onOpen={() => {
                  triggerSelectionHaptic();
                  setSelectedId(ing._id);
                }}
                onToggleFavorite={() => toggleFavorite(ing._id)}
              />
            ))}
          </View>
        )}

        <IngredientDetailModal
          ingredient={selectedItem}
          visible={Boolean(selectedItem)}
          onClose={() => setSelectedId(null)}
          onToggleFavorite={toggleFavorite}
          onAddToRoutine={handleAddToRoutine}
          savingRoutine={savingRoutine}
          aiNote={selectedItem ? aiNote[selectedItem._id] : undefined}
          aiLoading={Boolean(selectedItem && aiLoadingId === selectedItem._id)}
          onAskAi={askAiFit}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  outer: {
    padding: SPACING.lg,
    paddingBottom: 40,
  },
  container: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    gap: 12,
  },
  contextCard: {
    backgroundColor: COLORS.ivory,
    gap: 10,
  },
  contextHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  eyebrow: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.deepAccent,
    letterSpacing: 0.9,
  },
  heroTitle: {
    fontFamily: FONTS.headingSemi,
    fontSize: 19,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  heroSub: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  ctaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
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
  ctaPillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.deepAccent,
  },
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
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipsScroll: {
    gap: 7,
    paddingVertical: 1,
    alignItems: 'center',
  },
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
  sortText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.deepAccent,
  },
  concernChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  concernChipActive: {
    backgroundColor: COLORS.aiAccent,
    borderColor: '#9E8FB5',
  },
  concernText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  concernTextActive: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.aiText,
  },
  countText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  grid: {
    gap: 12,
  },
  gridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  gridItem: {
    width: '100%',
    position: 'relative',
    zIndex: 1,
  },
  gridItemWide: {
    width: '48.8%',
  },
  gridItemHovered: {
    zIndex: 20,
  },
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
    gap: 8,
  },
  favFloatBtn: {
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
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingRight: 28,
  },
  cardHeaderText: {
    flex: 1,
    gap: 1,
  },
  cat: {
    fontFamily: FONTS.bodySemi,
    fontSize: 9.5,
    color: COLORS.deepAccent,
    letterSpacing: 0.65,
  },
  name: {
    fontFamily: FONTS.headingSemi,
    fontSize: 16.5,
    color: COLORS.textPrimary,
  },
  inci: {
    fontFamily: FONTS.body,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  kr: {
    fontFamily: FONTS.body,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  desc: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    alignItems: 'center',
  },
  fitBadge: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  fitBadgeText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10.5,
  },
  routineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDF4EA',
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  routineBadgeText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.successText,
  },
  conflictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  conflictBadgeText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.danger,
  },
  benefitChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  benefitTag: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.beige,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(233, 221, 211, 0.7)',
    paddingTop: 7,
  },
  timingFoot: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  ctaFoot: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11.5,
    color: COLORS.deepAccent,
  },
  hoverPreview: {
    marginTop: 4,
    padding: 9,
    borderRadius: RADII.md,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.blush,
    gap: 8,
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
  hoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  miniFitPill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  miniFitText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
  },
  hoverZoneText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 10.5,
    color: COLORS.deepAccent,
  },
  hoverReason: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.textPrimary,
    lineHeight: 16,
  },
});
