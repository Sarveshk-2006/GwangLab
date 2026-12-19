import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, apiRequest } from '../src/api/client';
import { Card, Chip, ErrorState, LoadingState, SecondaryButton } from '../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

interface IngredientItem {
  _id: string;
  name: string;
  koreanName?: string;
  category: string;
  benefits: string[];
  suitableFor: string[];
  cautions: string[];
  description: string;
  howToUse: string;
  pairWellWith: string[];
  avoidWith: string[];
  isFavorite: boolean;
}

export default function IngredientsScreen() {
  const [items, setItems] = useState<IngredientItem[]>([]);
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<Record<string, { text: string; isFallback: boolean }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
      const res = await apiRequest<{ ingredients: IngredientItem[] }>(`/ingredients${qs}`);
      setItems(res.ingredients);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ingredients');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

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

  async function askAiFit(id: string, name: string) {
    try {
      const res = await apiRequest<{
        explanation: string;
        aiSource?: 'gemini' | 'fallback';
        fallbackUsed?: boolean;
      }>('/ai/ingredient-explanation', {
        method: 'POST',
        body: JSON.stringify({ ingredientName: name }),
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      setAiNote((prev) => ({
        ...prev,
        [id]: {
          text: res.explanation,
          isFallback: res.aiSource === 'fallback' || res.fallbackUsed === true,
        },
      }));
    } catch {
      setAiNote((prev) => ({
        ...prev,
        [id]: { text: 'Could not fetch personalized note right now.', isFallback: true },
      }));
    }
  }

  const displayed = favOnly ? items.filter((i) => i.isFavorite) : items;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <TextInput
        style={styles.search}
        placeholder="Search Centella, Niacinamide, Snail Mucin..."
        placeholderTextColor={COLORS.textSecondary}
        value={query}
        onChangeText={setQuery}
      />

      <View style={styles.filters}>
        <Chip label="All" selected={!favOnly} onPress={() => setFavOnly(false)} />
        <Chip label="Favourites" selected={favOnly} onPress={() => setFavOnly(true)} />
      </View>

      {loading ? (
        <LoadingState message="Loading K-beauty ingredients..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        displayed.map((ing) => {
          const open = selectedId === ing._id;
          return (
            <Card key={ing._id} style={styles.card}>
              <View style={styles.row}>
                <Pressable
                  onPress={() => setSelectedId(open ? null : ing._id)}
                  style={{ flex: 1 }}
                >
                  <Text style={styles.cat}>{ing.category.toUpperCase()}</Text>
                  <Text style={styles.name}>{ing.name}</Text>
                  {ing.koreanName ? <Text style={styles.kr}>{ing.koreanName}</Text> : null}
                </Pressable>
                <Pressable onPress={() => toggleFavorite(ing._id)} hitSlop={8}>
                  <Ionicons
                    name={ing.isFavorite ? 'heart' : 'heart-outline'}
                    size={22}
                    color={COLORS.deepAccent}
                  />
                </Pressable>
              </View>
              <Text style={styles.desc}>{ing.description}</Text>

              {open && (
                <View style={styles.details}>
                  <Text style={styles.detailLine}>
                    <Text style={styles.bold}>Benefits: </Text>
                    {ing.benefits.join(' • ')}
                  </Text>
                  <Text style={styles.detailLine}>
                    <Text style={styles.bold}>Suitable for: </Text>
                    {ing.suitableFor.join(', ')}
                  </Text>
                  <Text style={styles.detailLine}>
                    <Text style={styles.bold}>How to use: </Text>
                    {ing.howToUse}
                  </Text>
                  {ing.cautions.length > 0 && (
                    <Text style={styles.detailLine}>
                      <Text style={styles.bold}>Cautions: </Text>
                      {ing.cautions.join('; ')}
                    </Text>
                  )}
                  <SecondaryButton
                    title="How does this fit my skin?"
                    onPress={() => askAiFit(ing._id, ing.name)}
                    style={{ backgroundColor: COLORS.aiAccent, marginTop: 6 }}
                  />
                  {aiNote[ing._id] ? (
                    <View style={styles.aiBox}>
                      {aiNote[ing._id].isFallback ? (
                        <Text style={styles.fallbackTag}>Standard K-Beauty guide (AI busy)</Text>
                      ) : null}
                      <Text style={styles.aiText}>{aiNote[ing._id].text}</Text>
                    </View>
                  ) : null}
                </View>
              )}
            </Card>
          );
        })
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
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cat: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.deepAccent, letterSpacing: 0.7 },
  name: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
  kr: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  desc: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  details: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
    gap: 6,
  },
  detailLine: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
  bold: { fontFamily: FONTS.bodySemi, color: COLORS.textPrimary },
  aiBox: {
    backgroundColor: COLORS.aiAccent,
    padding: 10,
    borderRadius: RADII.sm,
    gap: 4,
  },
  fallbackTag: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.aiText,
  },
  aiText: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.aiText,
  },
});
