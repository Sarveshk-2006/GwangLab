import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, apiRequest, V2ScanResult } from '../../src/api/client';
import { FiveMetrics, HeatmapOverlayGrid, ScoreRadarChart } from '../../src/components/Charts';
import {
  Card,
  Chip,
  ErrorState,
  LoadingState,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';
import {
  generateAndSharePdfReport,
  PdfIngredientInput,
  PdfRoutineInput,
} from '../../src/utils/pdfReport';

interface ZoneItem {
  zone: string;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  oilinessLevel: number;
  rednessLevel: number;
  textureLevel: number;
  hydrationLevel: number;
  levels?: {
    oiliness?: string;
    redness?: string;
    texture?: string;
    dehydration?: string;
  };
  summary: string;
}

interface ScanDetailResponse {
  scan: V2ScanResult;
  metrics: FiveMetrics;
  zoneAnalysis: { zones: ZoneItem[] };
}

const METRIC_DETAILS: Array<{
  key: keyof FiveMetrics;
  title: string;
  meaning: string;
  ingredients: string[];
  careStep: string;
}> = [
  {
    key: 'luminosity',
    title: 'Luminosity',
    meaning: 'Reflects surface lightness (L*) and even light bounce.',
    ingredients: ['Vitamin C', 'Niacinamide', 'Propolis'],
    careStep: 'Layer a hydrating essence after toning and wear daily SPF 50+.',
  },
  {
    key: 'hydrationSebumBalance',
    title: 'Hydration & Sebum Balance',
    meaning: 'Compares T-zone specular shine against U-zone moisture balance.',
    ingredients: ['Hyaluronic Acid', 'Green Tea', 'Panthenol'],
    careStep: 'Use lightweight watery layers on the T-zone and a sealing cream on drier cheeks.',
  },
  {
    key: 'poreTexture',
    title: 'Pore Texture',
    meaning: 'Measures local high-frequency surface contrast.',
    ingredients: ['Niacinamide', 'Snail Mucin'],
    careStep: 'Keep cleansing gentle and avoid harsh physical scrubs.',
  },
  {
    key: 'toneEvenness',
    title: 'Tone Evenness',
    meaning: 'Evaluates L*, a*, and b* consistency across facial zones.',
    ingredients: ['Niacinamide', 'Vitamin C'],
    careStep: 'Consistent AM sun protection helps maintain even visual tone.',
  },
  {
    key: 'barrierRedness',
    title: 'Barrier Redness',
    meaning: 'Checks elevated red-axis (a*) warmth relative to your baseline.',
    ingredients: ['Centella Asiatica', 'Ceramides', 'Mugwort'],
    careStep: 'Focus on calming, fragrance-free barrier repair in your PM routine.',
  },
];

const HEATMAP_MODES: Array<{ key: 'oiliness' | 'redness' | 'texture' | 'hydration'; label: string }> = [
  { key: 'oiliness', label: 'Oiliness' },
  { key: 'redness', label: 'Redness' },
  { key: 'texture', label: 'Texture' },
  { key: 'hydration', label: 'Hydration' },
];

const REGION_CHIPS: Array<{ key: string; label: string }> = [
  { key: 'tZone', label: 'T-Zone' },
  { key: 'uZone', label: 'U-Zone' },
  { key: 'forehead', label: 'Forehead' },
  { key: 'nose', label: 'Nose' },
  { key: 'leftCheek', label: 'Left Cheek' },
  { key: 'rightCheek', label: 'Right Cheek' },
  { key: 'chin', label: 'Chin' },
  { key: 'underEye', label: 'Under-Eye' },
];

function getConfidenceStyle(level: 'high' | 'medium' | 'low') {
  if (level === 'high') {
    return { bg: '#EFF5ED', border: COLORS.success, text: COLORS.successText };
  }
  if (level === 'medium') {
    return { bg: COLORS.warningBg, border: COLORS.beige, text: COLORS.textPrimary };
  }
  return { bg: COLORS.blushSoft, border: COLORS.accent, text: COLORS.deepAccent };
}

export default function ScanResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, skinProfile } = useAuth();

  const [data, setData] = useState<ScanDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [heatmapMode, setHeatmapMode] = useState<'oiliness' | 'redness' | 'texture' | 'hydration'>('oiliness');
  const [selectedRegion, setSelectedRegion] = useState('forehead');
  const [expandedMetric, setExpandedMetric] = useState<string | null>('luminosity');
  const [generatingRoutine, setGeneratingRoutine] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [showPhotoLayer, setShowPhotoLayer] = useState(false);
  const [photoAspectRatio, setPhotoAspectRatio] = useState(3 / 4);

  const loadScan = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<ScanDetailResponse>(`/scans/${id}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scan results');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadScan();
  }, [loadScan]);

  async function handleGenerateRoutine() {
    setGeneratingRoutine(true);
    try {
      await apiRequest('/routines/generate', {
        method: 'POST',
        body: JSON.stringify({ scanId: id, save: true }),
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      router.push('/(tabs)/routine');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate routine');
    } finally {
      setGeneratingRoutine(false);
    }
  }

  async function handleSharePdf() {
    if (!data) return;
    setPdfError('');
    setSharingPdf(true);
    try {
      const [routinesRes, ingredientsRes] = await Promise.all([
        apiRequest<{ routines: Array<PdfRoutineInput & { isActive?: boolean }> }>('/routines').catch(
          () => ({ routines: [] })
        ),
        apiRequest<{ ingredients: PdfIngredientInput[] }>('/ingredients').catch(() => ({
          ingredients: [],
        })),
      ]);
      const activeRoutines = routinesRes.routines.filter((r) => r.isActive !== false);

      await generateAndSharePdfReport({
        userName: user?.name || 'GwangLab User',
        scanDate: data.scan.createdAt,
        algorithmVersion: data.scan.algorithmVersion,
        overallScore: data.scan.overallScore,
        strongestMetric: data.scan.strongestMetric,
        weakestMetric: data.scan.weakestMetric,
        confidence: data.scan.confidence,
        metrics: data.metrics,
        observations: data.scan.observations,
        zones: data.zoneAnalysis.zones,
        routines: activeRoutines,
        ingredients: ingredientsRes.ingredients,
        sensitivities: skinProfile?.sensitivities || [],
        disclaimer: data.scan.disclaimer,
        photoIncluded: data.scan.photoRetained,
        photoDataUrl: data.scan.photoDataUrl,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export PDF report right now.';
      setPdfError(msg);
      Alert.alert('PDF Export Error', msg);
    } finally {
      setSharingPdf(false);
    }
  }

  if (loading) return <LoadingState message="Loading scan results..." />;
  if (error || !data) return <ErrorState message={error || 'Scan not found'} onRetry={loadScan} />;

  const { scan, metrics, zoneAnalysis } = data;
  const availableRegionChips = REGION_CHIPS.filter((chip) =>
    zoneAnalysis.zones.some((z) => z.zone === chip.key)
  );
  const effectiveRegion = availableRegionChips.some((c) => c.key === selectedRegion)
    ? selectedRegion
    : availableRegionChips[0]?.key || selectedRegion;
  const activeZone = zoneAnalysis.zones.find((z) => z.zone === effectiveRegion);
  const gridValues = scan.heatmapGrid ? scan.heatmapGrid[heatmapMode] : [];
  const hasRetainedPhoto = Boolean(scan.photoRetained && scan.photoDataUrl);
  const confStyle = scan.confidence ? getConfidenceStyle(scan.confidence.level) : null;
  const useCroppedFace = !showPhotoLayer || !hasRetainedPhoto;
  const heatmapWidth = 220;
  const clampedAspect = Math.max(0.55, Math.min(1.6, photoAspectRatio || 3 / 4));
  const heatmapHeight =
    !useCroppedFace ? Math.round(heatmapWidth / clampedAspect) : heatmapWidth;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      {/* Overall Score & Radar Chart (SCAN-6) */}
      <Card style={styles.heroCard}>
        <Text style={styles.dateLabel}>
          {new Date(scan.createdAt).toLocaleDateString()} • {scan.algorithmVersion}
        </Text>
        <Text style={styles.overallScore}>{scan.overallScore} / 100</Text>
        {scan.confidence && confStyle ? (
          <View
            style={[
              styles.confBox,
              { backgroundColor: confStyle.bg, borderColor: confStyle.border },
            ]}
          >
            <Text style={[styles.confPillText, { color: confStyle.text }]}>
              Capture Confidence: {scan.confidence.level.toUpperCase()} ({scan.confidence.score}/100)
            </Text>
            {scan.confidence.reasons.map((r, i) => (
              <Text key={i} style={styles.confReasonText}>
                • {r}
              </Text>
            ))}
          </View>
        ) : null}
        <Text style={styles.subSummary}>
          Strongest: <Text style={{ fontFamily: FONTS.bodySemi }}>{scan.strongestMetric}</Text> •
          Focus: <Text style={{ fontFamily: FONTS.bodySemi }}>{scan.weakestMetric}</Text>
        </Text>
        <ScoreRadarChart metrics={metrics} />
        {scan.observations.map((obs, i) => (
          <Text key={i} style={styles.obsText}>
            • {obs}
          </Text>
        ))}
      </Card>

      {/* Interactive Heatmap & Region Selector (MAP-1, MAP-2) */}
      {scan.heatmapGrid && (
        <Card style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Interactive Skin Heatmap</Text>
          <View style={styles.chips}>
            {HEATMAP_MODES.map((m) => (
              <Chip
                key={m.key}
                label={m.label}
                selected={heatmapMode === m.key}
                onPress={() => setHeatmapMode(m.key)}
              />
            ))}
          </View>

          {hasRetainedPhoto ? (
            <View style={styles.chips}>
              <Chip
                label="Face Map"
                selected={!showPhotoLayer}
                onPress={() => setShowPhotoLayer(false)}
              />
              <Chip
                label="Full Photo"
                selected={showPhotoLayer}
                onPress={() => setShowPhotoLayer(true)}
              />
            </View>
          ) : null}

          <View
            style={[
              styles.heatmapBox,
              { width: heatmapWidth, height: heatmapHeight },
            ]}
          >
            {showPhotoLayer && hasRetainedPhoto ? (
              <Image
                source={{ uri: scan.photoDataUrl }}
                style={{ width: heatmapWidth, height: heatmapHeight }}
                resizeMode="cover"
                onLoad={(e) => {
                  const src = e.nativeEvent?.source;
                  if (src && src.width > 0 && src.height > 0) {
                    setPhotoAspectRatio(src.width / src.height);
                  }
                }}
              />
            ) : (
              <View style={[{ width: heatmapWidth, height: heatmapHeight }, styles.silhouetteFace]}>
                <Text style={styles.silhouetteText}>
                  {scan.faceOvalPolygon ? '' : 'Face Silhouette'}
                </Text>
              </View>
            )}
            <HeatmapOverlayGrid
              rows={scan.heatmapGrid.rows}
              cols={scan.heatmapGrid.cols}
              values={gridValues}
              mode={heatmapMode}
              size={heatmapWidth}
              height={heatmapHeight}
              heatmapFaceMask={scan.heatmapFaceMask}
              faceOvalPolygon={scan.faceOvalPolygon}
              cropToFace={useCroppedFace}
            />
          </View>

          <Text style={styles.legendText}>
            Legend: Light tint = low intensity • Deep tint = higher {heatmapMode} signal
          </Text>

          <Text style={styles.subHeading}>Inspect Facial Region</Text>
          <View style={styles.chips}>
            {availableRegionChips.map((r) => (
              <Chip
                key={r.key}
                label={r.label}
                selected={effectiveRegion === r.key}
                onPress={() => setSelectedRegion(r.key)}
              />
            ))}
          </View>

          {activeZone && (
            <View style={styles.zoneDetailBox}>
              <Text style={styles.zoneSummary}>{activeZone.summary}</Text>
              <Text style={styles.zoneNums}>
                Oiliness {activeZone.oilinessLevel}% • Redness {activeZone.rednessLevel}% • Texture{' '}
                {activeZone.textureLevel}% • Hydration {activeZone.hydrationLevel}%
              </Text>
            </View>
          )}
        </Card>
      )}

      {/* Detailed Metric Insights (INS-1) */}
      <Card style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Metric Insights</Text>
        {METRIC_DETAILS.map((item) => {
          const val = metrics[item.key];
          const isOpen = expandedMetric === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setExpandedMetric(isOpen ? null : item.key)}
              style={styles.metricRow}
            >
              <View style={styles.metricHead}>
                <Text style={styles.metricTitle}>{item.title}</Text>
                <Text style={styles.metricScore}>{val}/100</Text>
              </View>
              {isOpen && (
                <View style={styles.metricBody}>
                  <Text style={styles.metricText}>{item.meaning}</Text>
                  <Text style={styles.metricText}>
                    <Text style={{ fontFamily: FONTS.bodySemi }}>Key Ingredients: </Text>
                    {item.ingredients.join(', ')}
                  </Text>
                  <Text style={styles.metricText}>
                    <Text style={{ fontFamily: FONTS.bodySemi }}>Care Step: </Text>
                    {item.careStep}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
        <Text style={styles.disclaimer}>
          {scan.disclaimer ||
            'Disclaimer: Scores are cosmetic indicators from an RGB image and do not measure biological skin parameters or provide medical diagnosis.'}
        </Text>
      </Card>

      {pdfError ? (
        <Card style={styles.pdfErrorCard}>
          <Text style={styles.pdfErrorText}>{pdfError}</Text>
        </Card>
      ) : null}

      <PrimaryButton
        title="Generate Personalized AM/PM Routine"
        onPress={handleGenerateRoutine}
        loading={generatingRoutine}
      />
      <SecondaryButton
        title={sharingPdf ? 'Preparing PDF...' : 'Export & Share PDF Report'}
        onPress={handleSharePdf}
        disabled={sharingPdf}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 40, gap: 14 },
  heroCard: { backgroundColor: COLORS.blush, borderColor: '#E8C5CF', gap: 8, alignItems: 'center' },
  dateLabel: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
  overallScore: { fontFamily: FONTS.heading, fontSize: 40, color: COLORS.textPrimary },
  subSummary: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, textAlign: 'center' },
  obsText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, alignSelf: 'flex-start' },
  sectionCard: { gap: 12 },
  sectionTitle: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
  subHeading: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heatmapBox: {
    width: 220,
    height: 220,
    alignSelf: 'center',
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  heatmapFace: { width: 220, height: 220 },
  silhouetteFace: {
    backgroundColor: COLORS.beige,
    alignItems: 'center',
    justifyContent: 'center',
  },
  silhouetteText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  legendText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, textAlign: 'center' },
  zoneDetailBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADII.sm,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  zoneSummary: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.textPrimary },
  zoneNums: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  metricRow: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 10,
    gap: 6,
  },
  metricHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricTitle: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.textPrimary },
  metricScore: { fontFamily: FONTS.bodyBold, fontSize: 15, color: COLORS.deepAccent },
  metricBody: { gap: 4, paddingTop: 4 },
  metricText: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
  disclaimer: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary, lineHeight: 16 },
  confBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 3,
    alignItems: 'center',
  },
  confPillText: { fontFamily: FONTS.bodySemi, fontSize: 12 },
  confReasonText: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary, textAlign: 'center' },
  pdfErrorCard: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  pdfErrorText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.danger },
});
