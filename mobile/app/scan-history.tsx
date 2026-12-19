import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../src/api/client';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  SecondaryButton,
} from '../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

interface ScanRow {
  _id: string;
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  algorithmVersion: string;
  photoRetained: boolean;
  thumbnailDataUrl?: string;
  createdAt: string;
}

export default function ScanHistoryScreen() {
  const router = useRouter();
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [sortBy, setSortBy] = useState<'date' | 'score'>('date');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ scans: ScanRow[] }>(`/scans?sort=${sortBy}&order=desc`);
      setScans(res.scans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scan history');
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(id: string) {
    Alert.alert('Delete Scan', 'Remove this scan record permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/scans/${id}`, { method: 'DELETE' });
            setScans((prev) => prev.filter((s) => s._id !== id));
          } catch (err) {
            Alert.alert('Delete Error', err instanceof Error ? err.message : 'Could not delete scan.');
          }
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <View style={styles.sortRow}>
        <Chip label="Newest First" selected={sortBy === 'date'} onPress={() => setSortBy('date')} />
        <Chip
          label="Highest Score"
          selected={sortBy === 'score'}
          onPress={() => setSortBy('score')}
        />
      </View>

      {loading ? (
        <LoadingState message="Loading scan history..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : scans.length === 0 ? (
        <EmptyState
          title="No Scans Yet"
          description="Your completed facial skin scans will appear here."
          actionLabel="Start a Scan"
          onAction={() => router.push('/(tabs)/scan')}
        />
      ) : (
        scans.map((s) => (
          <Card key={s._id} style={styles.card}>
            <View style={styles.row}>
              {s.photoRetained && s.thumbnailDataUrl ? (
                <Image source={{ uri: s.thumbnailDataUrl }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.deepAccent} />
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.score}>Score: {s.overallScore}/100</Text>
                <Text style={styles.date}>
                  {new Date(s.createdAt).toLocaleDateString()} • v{s.algorithmVersion}
                </Text>
                <Text style={styles.sub}>
                  Top: {s.strongestMetric} • Focus: {s.weakestMetric}
                </Text>
              </View>
              <Pressable onPress={() => handleDelete(s._id)} hitSlop={8}>
                <Ionicons name="trash-outline" size={19} color={COLORS.textSecondary} />
              </Pressable>
            </View>
            <SecondaryButton
              title="View Full Results & Report"
              onPress={() => router.push(`/scan-results/${s._id}`)}
            />
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 12 },
  sortRow: { flexDirection: 'row', gap: 8 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: RADII.sm },
  thumbPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  date: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  sub: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
});
