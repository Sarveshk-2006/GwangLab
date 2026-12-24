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
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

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

function zoneTakeaway(tScore: number, uScore: number): string {
  const diff = tScore - uScore;
  if (diff <= -8) {
    return 'Your T-zone shows more shine/imbalance than your U-zone — try lightweight gel hydration on forehead/nose and extra cushion cream on cheeks.';
  }
  if (diff >= 8) {
    return 'Your U-zone (cheeks) needs extra barrier comfort compared to your T-zone — layer a soothing essence or ceramide cream on drier cheek areas.';
  }
  return 'T-zone and U-zone hydration balance look closely aligned — keep your steady, even layering routine.';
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
  const recent = filtered.slice(-6);

  const dayCounts = new Map<string, number>();
  for (const s of recent) {
    const dk = new Date(s.createdAt).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
    dayCounts.set(dk, (dayCounts.get(dk) || 0) + 1);
  }

  const points = recent.map((s) => {
    const dt = new Date(s.createdAt);
    const dk = dt.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
    const hasSameDay = (dayCounts.get(dk) || 0) > 1;
    const label = hasSameDay
      ? `${dt.getHours().toString().padStart(2, '0')}:${dt.getMinutes().toString().padStart(2, '0')}`
      : dk;
    return {
      label,
      value:
        metricView === 'overall'
          ? s.overallScore
          : s.metrics
          ? s.metrics[metricView]
          : s.overallScore,
    };
  });

  const deltaNote =
    points.length < 2
      ? 'Baseline scan saved — take a follow-up scan in 1–2 weeks to see your trend.'
      : (() => {
          const diff = points[points.length - 1].value - points[points.length - 2].value;
          if (diff === 0) return 'Steady vs previous scan (0 pts change).';
          return `${diff > 0 ? '+' : ''}${diff} pts vs previous scan (${points[points.length - 2].value} → ${points[points.length - 1].value}).`;
        })();

  const latest = filtered[filtered.length - 1];
  const tZone = latest?.zoneAnalysis?.zones.find((z) => z.zone === 'tZone');
  const uZone = latest?.zoneAnalysis?.zones.find((z) => z.zone === 'uZone');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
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
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Score Trend</Text>
              <Text style={styles.scaleTag}>Scale 0–100</Text>
            </View>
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
            <Text style={styles.deltaNote}>{deltaNote}</Text>
            <Text style={styles.caveat}>
              Scores reflect visual appearance under each scan&apos;s lighting and camera angle.
            </Text>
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
              <View style={styles.takeawayBox}>
                <Text style={styles.takeawayLabel}>ROUTINE TAKEAWAY</Text>
                <Text style={styles.takeawayText}>
                  {zoneTakeaway(tZone.hydrationSebumBalance, uZone.hydrationSebumBalance)}
                </Text>
              </View>
            </Card>
          )}

          {/* Clear Post-Scan Action Hub */}
          <Card style={styles.nextCard}>
            <Text style={styles.cardTitle}>Next Step in Your Loop</Text>
            <Text style={styles.caveat}>
              Log how your skin feels, review any pacing adjustments, or take a fresh scan under
              matching lighting.
            </Text>
            <View style={styles.actions}>
              <PrimaryButton
                title="Check-In & Review"
                onPress={() => router.push('/check-in')}
                style={{ flex: 1.2 }}
              />
              <SecondaryButton
                title="Re-Scan"
                onPress={() => router.push('/(tabs)/scan')}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </>
      )}

      <View style={styles.actions}>
        <SecondaryButton
          title="Compare Two Scans"
          onPress={() => router.push('/scan-compare')}
          style={{ flex: 1 }}
        />
        <SecondaryButton
          title="Scan History"
          onPress={() => router.push('/scan-history')}
          style={{ flex: 1 }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
    paddingBottom: 36,
    gap: 14,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 10 },
  nextCard: { backgroundColor: COLORS.blushSoft, borderColor: '#E8C5CF', gap: 10 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  scaleTag: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.textSecondary },
  deltaNote: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.deepAccent, textAlign: 'center' },
  caveat: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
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
  takeawayBox: {
    backgroundColor: COLORS.beige,
    borderRadius: RADII.sm,
    padding: 10,
    gap: 2,
  },
  takeawayLabel: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 0.7, color: COLORS.deepAccent },
  takeawayText: { fontFamily: FONTS.body, fontSize: 12.5, color: COLORS.textPrimary, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10 },
});
