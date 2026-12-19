import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '../src/api/client';
import { Card, Chip, ErrorState, LoadingState } from '../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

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
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [query, setQuery] = useState('');
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
      const res = await apiRequest<{ products: ProductItem[] }>(`/products${qs}`);
      setProducts(res.products);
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
    } catch (err) {
      Alert.alert(
        'Wishlist Error',
        err instanceof Error ? err.message : 'Could not update wishlist right now.'
      );
    }
  }

  const displayed = wishlistOnly ? products.filter((p) => p.isWishlisted) : products;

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
        <Chip label="Wishlist" selected={wishlistOnly} onPress={() => setWishlistOnly(true)} />
      </View>

      {loading ? (
        <LoadingState message="Loading curated K-beauty catalogue..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        displayed.map((p) => (
          <Card key={p._id} style={styles.card}>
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
            <Text style={styles.desc}>{p.description}</Text>
            <Text style={styles.meta}>
              Key ingredients: {p.keyIngredients.join(', ')} {p.size ? `• ${p.size}` : ''}
            </Text>
            {p.priceVerified && p.price !== undefined ? (
              <Text style={styles.price}>
                {p.currency || 'USD'} {p.price}
              </Text>
            ) : null}
            <Text style={styles.source}>
              Source: {p.source} • Verified {p.verificationDate}
            </Text>
          </Card>
        ))
      )}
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
  filters: { flexDirection: 'row', gap: 8 },
  card: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  brand: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.deepAccent, letterSpacing: 0.7 },
  name: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  desc: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  meta: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  price: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent },
  source: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary },
});
