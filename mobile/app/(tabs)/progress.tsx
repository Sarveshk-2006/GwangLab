import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../src/api/client';
import { TrendLineChart } from '../../src/components/Charts';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  SecondaryButton,
} from '../../src/components/UI';
import { COLORS, FONTS, SPACING } from '../../src/theme/tokens';

interface ScanItem {
  _id: string;
  overallScore: number;
  createdAt: string;
  metrics: {
    luminosity: number;
    hydrationSebumBalance: number;
    poreTexture: number;
    toneEvenness: number;
    barrierRedness: number;
  } | null;
  zoneAnalysis: {
    zones: Array<{ zone: string; luminosity: number; hydrationSebumBalance: number }>;
  } | null;
}

export default function ProgressScreen() {
  const router = useRouter();
  const [scans, setScans] = useState<ScanItem[]>([]);
  const [range, setRange] = useState<'weekly' | 'monthly'>('weekly');
  const [metricView, setMetricView] = useState<
    'overall' | 'luminosity' | 'hydrationSebumBalance' | 'poreTexture' | 'toneEvenness' | 'barrierRedness'
  >('overall');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ scans: ScanItem[] }>('/scans?limit=30&order=asc');
      setScans(res.scans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load progress');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const daysBack = range === 'weekly' ? 7 : 30;
  const cutoff = Date.now() - daysBack * 24 * 60 * 60 * 1000;
  const filtered = scans.filter((s) => new Date(s.createdAt).getTime() >= cutoff);

  const points = filtered.slice(-6).map((s) => ({
    label: new Date(s.createdAt).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
    value:
      metricView === 'overall'
        ? s.overallScore
        : s.metrics
        ? s.metrics[metricView]
        : s.overallScore,
  }));

  const latest = filtered[filtered.length - 1];
  const tZone = latest?.zoneAnalysis?.zones.find((z) => z.zone === 'tZone');
  const uZone = latest?.zoneAnalysis?.zones.find((z) => z.zone === 'uZone');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Skin Progress</Text>
      <Text style={styles.caveat}>
        Lighting caveat: Scores reflect visual appearance under each scan&apos;s lighting and camera
        conditions.
      </Text>

      <View style={styles.chips}>
        <Chip label="Last 7 Days" selected={range === 'weekly'} onPress={() => setRange('weekly')} />
        <Chip
          label="Last 30 Days"
          selected={range === 'monthly'}
          onPress={() => setRange('monthly')}
        />
      </View>

      {loading ? (
        <LoadingState message="Loading trends..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Scans in This Range"
          description="Complete a skin scan to start tracking your Glass Skin trends over time."
          actionLabel="Take a Scan"
          onAction={() => router.push('/(tabs)/scan')}
        />
      ) : (
        <>
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Score Trend</Text>
            <View style={styles.chips}>
              {(
                [
                  ['overall', 'Overall'],
                  ['luminosity', 'Luminosity'],
                  ['hydrationSebumBalance', 'Hydration'],
                  ['poreTexture', 'Texture'],
                  ['toneEvenness', 'Tone'],
                  ['barrierRedness', 'Calmness'],
                ] as const
              ).map(([key, label]) => (
                <Chip
                  key={key}
                  label={label}
                  selected={metricView === key}
                  onPress={() => setMetricView(key)}
                />
              ))}
            </View>
            <TrendLineChart points={points} />
          </Card>

          {tZone && uZone && (
            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Latest T-Zone vs U-Zone</Text>
              <View style={styles.zoneRow}>
                <View style={styles.zoneBox}>
                  <Text style={styles.zoneLabel}>T-Zone</Text>
                  <Text style={styles.zoneVal}>Hydration/Sebum: {tZone.hydrationSebumBalance}</Text>
                  <Text style={styles.zoneVal}>Luminosity: {tZone.luminosity}</Text>
                </View>
                <View style={styles.zoneBox}>
                  <Text style={styles.zoneLabel}>U-Zone</Text>
                  <Text style={styles.zoneVal}>Hydration/Sebum: {uZone.hydrationSebumBalance}</Text>
                  <Text style={styles.zoneVal}>Luminosity: {uZone.luminosity}</Text>
                </View>
              </View>
            </Card>
          )}
        </>
      )}

      <View style={styles.actions}>
        <SecondaryButton
          title="Compare Two Scans"
          onPress={() => router.push('/scan-compare')}
          style={{ flex: 1 }}
        />
        <SecondaryButton
          title="Full Scan History"
          onPress={() => router.push('/scan-history')}
          style={{ flex: 1 }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 96, gap: 14 },
  title: { fontFamily: FONTS.heading, fontSize: 28, color: COLORS.textPrimary },
  caveat: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 12 },
  cardTitle: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  zoneRow: { flexDirection: 'row', gap: 10 },
  zoneBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  zoneLabel: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent },
  zoneVal: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textPrimary },
  actions: { flexDirection: 'row', gap: 10 },
});
