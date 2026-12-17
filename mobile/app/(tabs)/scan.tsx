import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Svg, { Ellipse, Line } from 'react-native-svg';
import { apiRequest } from '../../src/api/client';
import { Card, PrimaryButton, SecondaryButton } from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { analyzeJpegBase64, SkinAnalysisOutput } from '../../src/engine/skinAnalysis';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

type Stage = 'instructions' | 'camera' | 'review' | 'processing';

export default function ScanScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [stage, setStage] = useState<Stage>('instructions');
  const [captureSource, setCaptureSource] = useState<'camera' | 'upload'>('camera');
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [base64Image, setBase64Image] = useState<string | null>(null);
  const [thumbDataUrl, setThumbDataUrl] = useState<string | null>(null);
  const [retainPhoto, setRetainPhoto] = useState(false);
  const [analysisPreview, setAnalysisPreview] = useState<SkinAnalysisOutput | null>(null);
  const [pipelineStep, setPipelineStep] = useState('Preparing...');
  const [error, setError] = useState('');

  if (authLoading) {
    return (
      <View style={styles.processingWrap}>
        <ActivityIndicator size="large" color={COLORS.deepAccent} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/auth/login?redirect=/(tabs)/scan" />;
  }

  async function prepareAndValidateImage(uri: string, source: 'camera' | 'upload') {
    setError('');
    setCaptureSource(source);
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 320 } }],
        { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (!manipulated.base64) {
        throw new Error('Could not read image pixels.');
      }

      const thumb = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 120 } }],
        { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );

      setPreviewUri(manipulated.uri);
      setBase64Image(manipulated.base64);
      setThumbDataUrl(thumb.base64 ? `data:image/jpeg;base64,${thumb.base64}` : null);

      const result = analyzeJpegBase64(manipulated.base64);
      setAnalysisPreview(result);
      setStage('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process selected image');
    }
  }

  async function handleStartCamera() {
    setError('');
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setError('Camera permission is required to take a scan photo. You can also upload one.');
        return;
      }
    }
    setStage('camera');
  }

  async function handleCapturePhoto() {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) {
        await prepareAndValidateImage(photo.uri, 'camera');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture photo');
    }
  }

  async function handlePickUpload() {
    setError('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      await prepareAndValidateImage(result.assets[0].uri, 'upload');
    }
  }

  async function handleConfirmAndAnalyze(bypassQuality = false) {
    if (!base64Image) return;
    setStage('processing');
    setError('');
    try {
      setPipelineStep('Running quality & landmark zone mapping...');
      const finalAnalysis =
        bypassQuality || !analysisPreview
          ? analyzeJpegBase64(base64Image, { bypassQualityGate: bypassQuality })
          : analysisPreview;

      setPipelineStep('Computing CIE L*a*b* scores & heatmaps...');
      const photoDataUrl = retainPhoto ? `data:image/jpeg;base64,${base64Image}` : undefined;

      setPipelineStep('Saving scan results...');
      await apiRequest('/users/consent', {
        method: 'POST',
        body: JSON.stringify({
          consentType: 'photo_retention',
          granted: retainPhoto,
          version: '1.0',
        }),
      });

      const saved = await apiRequest<{ scan: { _id: string } }>('/scans', {
        method: 'POST',
        body: JSON.stringify({
          algorithmVersion: finalAnalysis.algorithmVersion,
          captureSource,
          lightingNote: `Mean L* ${finalAnalysis.quality.metrics.meanLightness}`,
          photoRetained: retainPhoto,
          photoDataUrl,
          thumbnailDataUrl: retainPhoto ? thumbDataUrl || undefined : undefined,
          overallScore: finalAnalysis.overallScore,
          strongestMetric: finalAnalysis.strongestMetric,
          weakestMetric: finalAnalysis.weakestMetric,
          observations: finalAnalysis.observations,
          metrics: finalAnalysis.metrics,
          zones: finalAnalysis.zones,
          heatmapGrid: finalAnalysis.heatmapGrid,
          landmarksSummary: finalAnalysis.landmarksSummary,
        }),
      });

      setStage('instructions');
      setPreviewUri(null);
      setBase64Image(null);
      router.push(`/scan-results/${saved.scan._id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save scan');
      setStage('review');
    }
  }

  if (stage === 'camera') {
    return (
      <View style={styles.cameraWrap}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFillObject} facing="front" />
        {/* Alignment guide & mesh overlay (SCAN-2) */}
        <View style={styles.guideOverlay} pointerEvents="none">
          <Svg width={280} height={360} viewBox="0 0 280 360">
            <Ellipse
              cx={140}
              cy={175}
              rx={105}
              ry={140}
              stroke="#FFF9F5"
              strokeWidth={2.5}
              strokeDasharray="8 6"
              fill="none"
            />
            <Line x1={140} y1={55} x2={140} y2={295} stroke="rgba(255,249,245,0.45)" strokeWidth={1} />
            <Line x1={55} y1={165} x2={225} y2={165} stroke="rgba(255,249,245,0.45)" strokeWidth={1} />
          </Svg>
          <View style={styles.guidePill}>
            <Text style={styles.guideText}>
              Center your bare face inside the oval • Even natural light • No filters
            </Text>
          </View>
        </View>
        <View style={styles.cameraControls}>
          <SecondaryButton
            title="Cancel"
            onPress={() => setStage('instructions')}
            style={{ minWidth: 96 }}
          />
          <PrimaryButton
            title="Capture"
            onPress={handleCapturePhoto}
            style={{ minWidth: 130 }}
          />
        </View>
      </View>
    );
  }

  if (stage === 'processing') {
    return (
      <View style={styles.processingWrap}>
        <ActivityIndicator size="large" color={COLORS.deepAccent} />
        <Text style={styles.processingTitle}>Analysing Your Skin</Text>
        <Text style={styles.processingSub}>{pipelineStep}</Text>
      </View>
    );
  }

  if (stage === 'review' && previewUri && analysisPreview) {
    const passed = analysisPreview.quality.passed;
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.background }}
        contentContainerStyle={styles.container}
      >
        <Text style={styles.title}>Review Your Photo</Text>

        {error ? (
          <Card style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        ) : null}

        <View style={styles.previewBox}>
          <Image source={{ uri: previewUri }} style={styles.previewImg} />
        </View>

        {/* SCAN-3: Quality validation feedback */}
        <Card
          style={{
            backgroundColor: passed ? '#EFF5ED' : COLORS.warningBg,
            borderColor: passed ? COLORS.success : COLORS.warning,
            gap: 6,
          }}
        >
          <Text style={styles.qualityTitle}>
            {passed ? 'Quality Check Passed' : 'Quality Check Flagged Issues'}
          </Text>
          {passed ? (
            <Text style={styles.qualityText}>
              Lighting (L* {analysisPreview.quality.metrics.meanLightness}), sharpness, and face
              coverage look good for analysis.
            </Text>
          ) : (
            analysisPreview.quality.issues.map((issue) => (
              <Text key={issue.code} style={styles.qualityText}>
                • {issue.message}
              </Text>
            ))
          )}
        </Card>

        {/* SCAN-4: Separate consent for retaining photo */}
        <Card style={styles.consentRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.consentTitle}>Save photo in scan history?</Text>
            <Text style={styles.consentSub}>
              Off by default. When off, only your scores and zone metrics are stored.
            </Text>
          </View>
          <Switch
            value={retainPhoto}
            onValueChange={setRetainPhoto}
            trackColor={{ false: COLORS.border, true: COLORS.accent }}
            thumbColor="#FFFFFF"
          />
        </Card>

        <View style={{ gap: 10 }}>
          {passed ? (
            <PrimaryButton
              title="Confirm & Analyse"
              onPress={() => handleConfirmAndAnalyze(false)}
            />
          ) : (
            <PrimaryButton
              title="Analyse Anyway"
              onPress={() => handleConfirmAndAnalyze(true)}
            />
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SecondaryButton
              title="Retake"
              onPress={() => {
                setPreviewUri(null);
                setStage(captureSource === 'camera' ? 'camera' : 'instructions');
              }}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Cancel"
              onPress={() => {
                setPreviewUri(null);
                setStage('instructions');
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Skin Scanner</Text>
      <Text style={styles.subtitle}>
        Prepare for a repeatable, accurate cosmetic analysis across your T-zone, U-zone, and
        under-eye area.
      </Text>

      {error ? (
        <Card style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </Card>
      ) : null}

      <Card style={styles.prepCard}>
        <PrepRow icon="sunny-outline" text="Face a window or soft, even indoor light (avoid harsh shadows)." />
        <PrepRow icon="water-outline" text="Use bare, cleansed skin without makeup, tinted SPF, or beauty filters." />
        <PrepRow icon="happy-outline" text="Keep a neutral expression and align your face inside the oval guide." />
        <PrepRow icon="shield-checkmark-outline" text="Analysis runs on-device. Photos are never saved without your opt-in." />
      </Card>

      <PrimaryButton title="Open Camera" onPress={handleStartCamera} />
      <SecondaryButton title="Upload Photo from Library" onPress={handlePickUpload} />
    </ScrollView>
  );
}

function PrepRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.prepRow}>
      <Ionicons name={icon} size={20} color={COLORS.deepAccent} />
      <Text style={styles.prepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 96, gap: 14 },
  title: { fontFamily: FONTS.heading, fontSize: 28, color: COLORS.textPrimary },
  subtitle: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
  prepCard: { gap: 14 },
  prepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  prepText: { flex: 1, fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.textPrimary },
  cameraWrap: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between' },
  guideOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  guidePill: {
    backgroundColor: 'rgba(73, 59, 61, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  guideText: { color: '#FFF9F5', fontFamily: FONTS.bodyMedium, fontSize: 12, textAlign: 'center' },
  cameraControls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: SPACING.lg,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  processingWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
    gap: 12,
  },
  processingTitle: { fontFamily: FONTS.heading, fontSize: 24, color: COLORS.textPrimary },
  processingSub: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
  previewBox: { alignItems: 'center' },
  previewImg: { width: 220, height: 280, borderRadius: RADII.md, borderWidth: 2, borderColor: COLORS.accent },
  qualityTitle: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.textPrimary },
  qualityText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  consentTitle: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.textPrimary },
  consentSub: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  errorBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  errorText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
});
