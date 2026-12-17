import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../src/api/client';
import { Card, Chip, EmptyState, ErrorState, LoadingState } from '../src/components/UI';
import { COLORS, FONTS, SPACING } from '../src/theme/tokens';

interface ScanCompareItem {
  _id: string;
  overallScore: number;
  algorithmVersion: string;
  createdAt: string;
  metrics: {
    luminosity: number;
    hydrationSebumBalance: number;
    poreTexture: number;
    toneEvenness: number;
    barrierRedness: number;
  } | null;
}

export default function ScanCompareScreen() {
  const [scans, setScans] = useState<ScanCompareItem[]>([]);
  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ scans: ScanCompareItem[] }>('/scans?limit=20&order=desc')
      .then((res) => {
        setScans(res.scans);
        if (res.scans.length >= 2) {
          setLeftId(res.scans[1]._id);
          setRightId(res.scans[0]._id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load scans'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading scans..." />;
  if (error) return <ErrorState message={error} />;
  if (scans.length < 2) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.background, padding: SPACING.lg }}>
        <EmptyState
          title="Need at Least Two Scans"
          description="Complete at least two skin scans to compare metrics side by side."
        />
      </View>
    );
  }

  const left = scans.find((s) => s._id === leftId) || scans[1];
  const right = scans.find((s) => s._id === rightId) || scans[0];
  const versionDiff = left.algorithmVersion !== right.algorithmVersion;

  const metricRows: Array<{ label: string; a: number; b: number }> = [
    { label: 'Overall Score', a: left.overallScore, b: right.overallScore },
    {
      label: 'Luminosity',
      a: left.metrics?.luminosity ?? 0,
      b: right.metrics?.luminosity ?? 0,
    },
    {
      label: 'Hydration & Sebum',
      a: left.metrics?.hydrationSebumBalance ?? 0,
      b: right.metrics?.hydrationSebumBalance ?? 0,
    },
    {
      label: 'Pore Texture',
      a: left.metrics?.poreTexture ?? 0,
      b: right.metrics?.poreTexture ?? 0,
    },
    {
      label: 'Tone Evenness',
      a: left.metrics?.toneEvenness ?? 0,
      b: right.metrics?.toneEvenness ?? 0,
    },
    {
      label: 'Barrier Redness',
      a: left.metrics?.barrierRedness ?? 0,
      b: right.metrics?.barrierRedness ?? 0,
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Compare Two Scans</Text>

      {versionDiff && (
        <Card style={{ backgroundColor: COLORS.warningBg, borderColor: COLORS.warning }}>
          <Text style={styles.warnText}>
            Note: These scans used different algorithm versions (v{left.algorithmVersion} vs v
            {right.algorithmVersion}). Direct score differences may reflect model updates.
          </Text>
        </Card>
      )}

      <Text style={styles.label}>Baseline Scan (Earlier)</Text>
      <View style={styles.chips}>
        {scans.map((s) => (
          <Chip
            key={`l-${s._id}`}
            label={`${new Date(s.createdAt).toLocaleDateString()} (${s.overallScore})`}
            selected={left._id === s._id}
            onPress={() => setLeftId(s._id)}
          />
        ))}
      </View>

      <Text style={styles.label}>Comparison Scan (Later)</Text>
      <View style={styles.chips}>
        {scans.map((s) => (
          <Chip
            key={`r-${s._id}`}
            label={`${new Date(s.createdAt).toLocaleDateString()} (${s.overallScore})`}
            selected={right._id === s._id}
            onPress={() => setRightId(s._id)}
          />
        ))}
      </View>

      <Card style={styles.tableCard}>
        <View style={styles.tableHeader}>
          <Text style={[styles.colMetric, styles.th]}>Metric</Text>
          <Text style={[styles.colVal, styles.th]}>
            {new Date(left.createdAt).toLocaleDateString()}
          </Text>
          <Text style={[styles.colVal, styles.th]}>
            {new Date(right.createdAt).toLocaleDateString()}
          </Text>
          <Text style={[styles.colDiff, styles.th]}>Diff</Text>
        </View>
        {metricRows.map((row) => {
          const diff = row.b - row.a;
          return (
            <View key={row.label} style={styles.tableRow}>
              <Text style={styles.colMetric}>{row.label}</Text>
              <Text style={styles.colVal}>{row.a}</Text>
              <Text style={styles.colVal}>{row.b}</Text>
              <Text
                style={[
                  styles.colDiff,
                  { color: diff >= 0 ? COLORS.successText : COLORS.danger },
                ]}
              >
                {diff >= 0 ? `+${diff}` : diff}
              </Text>
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 12 },
  title: { fontFamily: FONTS.heading, fontSize: 26, color: COLORS.textPrimary },
  label: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warnText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.textPrimary },
  tableCard: { gap: 8 },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  th: { fontFamily: FONTS.bodySemi, color: COLORS.deepAccent, fontSize: 12 },
  colMetric: { flex: 1.6, fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.textPrimary },
  colVal: { flex: 0.9, textAlign: 'center', fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary },
  colDiff: { flex: 0.7, textAlign: 'right', fontFamily: FONTS.bodySemi, fontSize: 13 },
});
