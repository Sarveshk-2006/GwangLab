import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../src/api/client';
import { Card, Chip, ErrorState, LoadingState, SecondaryButton } from '../src/components/UI';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';
import { scoreProductForUser } from '../src/utils/productMatching';

interface ProductItem {
  _id: string;
  name: string;
  brand: string;
  category: string;
  keyIngredients: string[];
  skinTypes: string[];
  concerns: string[];
  description: string;
  howToUse: string;
  size?: string;
  price?: number;
  currency?: string;
  priceVerified: boolean;
  source: string;
  verificationDate: string;
  isWishlisted: boolean;
}

export default function ProductsScreen() {
  const { skinProfile } = useAuth();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [latestWeakMetric, setLatestWeakMetric] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [sortMode, setSortMode] = useState<'match' | 'catalog'>(
    skinProfile ? 'match' : 'catalog'
  );
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
      const [prodRes, scanRes] = await Promise.all([
        apiRequest<{ products: ProductItem[] }>(`/products${qs}`),
        apiRequest<{ scans: Array<{ weakestMetric?: string }> }>('/scans?limit=1').catch(() => ({
          scans: [],
        })),
      ]);
      setProducts(prodRes.products);
      setLatestWeakMetric(scanRes.scans[0]?.weakestMetric || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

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
      setSelectedProduct((prev) =>
        prev && prev._id === p._id ? { ...prev, isWishlisted: !p.isWishlisted } : prev
      );
    } catch (err) {
      Alert.alert(
        'Wishlist Error',
        err instanceof Error ? err.message : 'Could not update wishlist right now.'
      );
    }
  }

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category))).sort();
    return ['All', ...unique];
  }, [products]);

  const scored = useMemo(() => {
    return products.map((product) => ({
      product,
      match: scoreProductForUser(
        product,
        skinProfile,
        latestWeakMetric ? { weakestMetric: latestWeakMetric } : null
      ),
    }));
  }, [products, skinProfile, latestWeakMetric]);

  const displayed = useMemo(() => {
    const filtered = scored.filter(({ product }) => {
      if (wishlistOnly && !product.isWishlisted) return false;
      if (category !== 'All' && product.category !== category) return false;
      return true;
    });
    if (sortMode === 'match') {
      return [...filtered].sort((a, b) => b.match.matchScore - a.match.matchScore);
    }
    return filtered;
  }, [scored, wishlistOnly, category, sortMode]);

  const selectedScored = selectedProduct
    ? scored.find((s) => s.product._id === selectedProduct._id)
    : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <TextInput
        style={styles.search}
        placeholder="Search brand, product, or ingredient..."
        placeholderTextColor={COLORS.textSecondary}
        value={query}
        onChangeText={setQuery}
      />

      <View style={styles.filters}>
        <Chip label="All Products" selected={!wishlistOnly} onPress={() => setWishlistOnly(false)} />
        <Chip label="Saved" selected={wishlistOnly} onPress={() => setWishlistOnly(true)} />
        <Chip
          label="Best Match"
          selected={sortMode === 'match'}
          onPress={() => setSortMode('match')}
        />
        <Chip
          label="Catalog"
          selected={sortMode === 'catalog'}
          onPress={() => setSortMode('catalog')}
        />
      </View>

      {categories.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catScroll}
        >
          {categories.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              selected={category === cat}
              onPress={() => setCategory(cat)}
            />
          ))}
        </ScrollView>
      ) : null}

      {loading ? (
        <LoadingState message="Loading curated K-beauty catalogue..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : displayed.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>No products match your current filter.</Text>
        </Card>
      ) : (
        displayed.map(({ product: p, match }) => (
          <Pressable key={p._id} onPress={() => setSelectedProduct(p)}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.brand}>
                    {p.brand.toUpperCase()} • {p.category.toUpperCase()}
                  </Text>
                  <Text style={styles.name}>{p.name}</Text>
                </View>
                <Pressable onPress={() => toggleWishlist(p)} hitSlop={8}>
                  <Ionicons
                    name={p.isWishlisted ? 'bookmark' : 'bookmark-outline'}
                    size={22}
                    color={COLORS.deepAccent}
                  />
                </Pressable>
              </View>

              {(skinProfile || latestWeakMetric) ? (
                <View style={styles.badgeRow}>
                  <View style={styles.matchPill}>
                    <Text style={styles.matchPillText}>{match.matchScore}% Match</Text>
                  </View>
                  {match.sensitivityWarnings.length > 0 ? (
                    <View style={styles.warnPill}>
                      <Text style={styles.warnPillText}>Sensitivity caution</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {match.matchReasons.length > 0 ? (
                <Text style={styles.reasonText}>{match.matchReasons[0]}</Text>
              ) : null}
              {match.sensitivityWarnings.length > 0 ? (
                <Text style={styles.warnText}>{match.sensitivityWarnings[0]}</Text>
              ) : null}

              <Text style={styles.desc}>{p.description}</Text>
              <Text style={styles.meta}>
                Key ingredients: {p.keyIngredients.join(', ')} {p.size ? `• ${p.size}` : ''}
              </Text>
              {p.priceVerified && p.price !== undefined ? (
                <Text style={styles.price}>
                  {p.currency || 'USD'} {p.price}
                </Text>
              ) : (
                <Text style={styles.unverifiedPrice}>Price unverified — check retailer</Text>
              )}
              <Text style={styles.source}>
                Source: {p.source} • Verified {p.verificationDate}
              </Text>
            </Card>
          </Pressable>
        ))
      )}

      <Modal visible={Boolean(selectedProduct)} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          {selectedScored ? (
            <Card style={styles.modalCard}>
              <Text style={styles.brand}>
                {selectedScored.product.brand.toUpperCase()} •{' '}
                {selectedScored.product.category.toUpperCase()}
              </Text>
              <Text style={styles.modalTitle}>{selectedScored.product.name}</Text>

              {selectedScored.match.matchReasons.map((r, i) => (
                <Text key={i} style={styles.reasonText}>
                  • {r}
                </Text>
              ))}
              {selectedScored.match.sensitivityWarnings.map((w, i) => (
                <Text key={i} style={styles.warnText}>
                  • {w}
                </Text>
              ))}

              <Text style={styles.desc}>{selectedScored.product.description}</Text>
              <Text style={styles.meta}>
                How to use: {selectedScored.product.howToUse}
              </Text>
              <Text style={styles.meta}>
                Skin types: {selectedScored.product.skinTypes.join(', ')}
              </Text>
              {selectedScored.product.priceVerified &&
              selectedScored.product.price !== undefined ? (
                <Text style={styles.price}>
                  {selectedScored.product.currency || 'USD'} {selectedScored.product.price}
                </Text>
              ) : (
                <Text style={styles.unverifiedPrice}>Price unverified — check retailer</Text>
              )}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <SecondaryButton
                  title={selectedScored.product.isWishlisted ? 'Remove Saved' : 'Save Product'}
                  onPress={() => toggleWishlist(selectedScored.product)}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  title="Close"
                  onPress={() => setSelectedProduct(null)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          ) : null}
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 12 },
  search: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 11,
    fontFamily: FONTS.body,
    color: COLORS.textPrimary,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catScroll: { gap: 8, paddingVertical: 2 },
  card: { gap: 6 },
  emptyCard: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textSecondary },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  brand: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.deepAccent, letterSpacing: 0.7 },
  name: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  matchPill: {
    backgroundColor: '#EFF5ED',
    borderColor: COLORS.success,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  matchPillText: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.successText },
  warnPill: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warning,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  warnPillText: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.warning },
  reasonText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.successText },
  warnText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.danger },
  desc: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  meta: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  price: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent },
  unverifiedPrice: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  source: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: { gap: 8 },
  modalTitle: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.textPrimary },
});
