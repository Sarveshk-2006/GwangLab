import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  ApiError,
  apiRequest,
  CvConfidence,
  CvQualityReport,
  V2ValidateResponse,
} from '../../src/api/client';
import { Card, PrimaryButton, SecondaryButton } from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

type Stage = 'instructions' | 'camera' | 'validating' | 'review' | 'processing';

const MAX_RAW_ANALYSIS_BYTES = 2_600_000; // safely below 3 MB backend decoded cap
const ANALYSIS_TIMEOUT_MS = 30_000;

function estimateBase64Bytes(b64: string): number {
  const cleanLen = b64.replace(/\s+/g, '').length;
  return Math.ceil((cleanLen * 3) / 4);
}

function confidenceColors(level: CvConfidence['level']) {
  if (level === 'high') {
    return { bg: '#EFF5ED', border: COLORS.success, text: COLORS.successText };
  }
  if (level === 'medium') {
    return { bg: COLORS.warningBg, border: COLORS.beige, text: COLORS.textPrimary };
  }
  return { bg: COLORS.blushSoft, border: COLORS.accent, text: COLORS.deepAccent };
}

export default function ScanScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [stage, setStage] = useState<Stage>('instructions');
  const [captureSource, setCaptureSource] = useState<'camera' | 'upload'>('camera');
  const [sourceUri, setSourceUri] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [base64Image, setBase64Image] = useState<string | null>(null);
  const [retainPhoto, setRetainPhoto] = useState(false);
  const [validation, setValidation] = useState<V2ValidateResponse | null>(null);
  const [pipelineStepIndex, setPipelineStepIndex] = useState<0 | 1 | 2>(0);
  const [error, setError] = useState('');
  const [cvAvailable, setCvAvailable] = useState<boolean | null>(null);

  const checkCvStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{ available: boolean }>('/scans/cv-status', {
        timeoutMs: 6000,
      });
      setCvAvailable(status.available);
    } catch {
      setCvAvailable(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      checkCvStatus();
    }
  }, [user, checkCvStatus]);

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

  function resetDraft() {
    setSourceUri(null);
    setPreviewUri(null);
    setBase64Image(null);
    setValidation(null);
    setError('');
    setPipelineStepIndex(0);
  }

  async function compressForAnalysis(uri: string): Promise<{ uri: string; base64: string }> {
    const primary = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 960 } }],
      { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    if (!primary.base64) {
      throw new Error('Could not read image pixels.');
    }
    if (estimateBase64Bytes(primary.base64) <= MAX_RAW_ANALYSIS_BYTES) {
      return { uri: primary.uri, base64: primary.base64 };
    }

    const smaller = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 720 } }],
      { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    if (!smaller.base64 || estimateBase64Bytes(smaller.base64) > MAX_RAW_ANALYSIS_BYTES) {
      throw new Error('Image is still too large after compression. Please pick a smaller photo.');
    }
    return { uri: smaller.uri, base64: smaller.base64 };
  }

  async function runServerValidation(b64: string) {
    setStage('validating');
    setError('');
    try {
      const result = await apiRequest<V2ValidateResponse>('/scans/validate', {
        method: 'POST',
        body: JSON.stringify({ imageBase64: b64, mimeType: 'image/jpeg' }),
        timeoutMs: ANALYSIS_TIMEOUT_MS,
      });
      setCvAvailable(true);
      setValidation(result);
      setStage('review');
    } catch (err) {
      setValidation(null);
      if (err instanceof ApiError && err.status === 503) {
        setCvAvailable(false);
        setError('Skin analysis service is currently offline. Please try again in a moment.');
      } else if (err instanceof ApiError && err.status === 429) {
        setError('Too many scan attempts right now. Please wait a minute and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not validate photo right now.');
      }
      setStage('review');
    }
  }

  async function prepareAndValidateImage(uri: string, source: 'camera' | 'upload') {
    setError('');
    setCaptureSource(source);
    try {
      const compressed = await compressForAnalysis(uri);
      setSourceUri(uri);
      setPreviewUri(compressed.uri);
      setBase64Image(compressed.base64);
      await runServerValidation(compressed.base64);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process selected image.');
      setStage('instructions');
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
      setError(err instanceof Error ? err.message : 'Could not capture photo.');
    }
  }

  async function handlePickUpload() {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.9,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        await prepareAndValidateImage(result.assets[0].uri, 'upload');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open photo library.');
    }
  }

  async function handleAnalyzeSkin() {
    if (!base64Image || !validation?.quality.passed) return;
    setStage('processing');
    setError('');
    setPipelineStepIndex(0);

    try {
      // Step 1: Prepare optional retained copies ONLY when explicitly opted in + record consent
      let photoDataUrl: string | undefined;
      let thumbnailDataUrl: string | undefined;
      if (retainPhoto && sourceUri) {
        const [retained, thumb] = await Promise.all([
          ImageManipulator.manipulateAsync(
            sourceUri,
            [{ resize: { width: 320 } }],
            { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG, base64: true }
          ),
          ImageManipulator.manipulateAsync(
            sourceUri,
            [{ resize: { width: 120 } }],
            { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true }
          ),
        ]);
        if (retained.base64) {
          photoDataUrl = `data:image/jpeg;base64,${retained.base64}`;
        }
        if (thumb.base64) {
          thumbnailDataUrl = `data:image/jpeg;base64,${thumb.base64}`;
        }
      }

      // Step 2: Run server-authoritative 478-landmark detection & CIE L*a*b* zone scoring
      setPipelineStepIndex(1);
      const saved = await apiRequest<{ scan: { _id: string } }>('/scans/analyze', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64Image,
          mimeType: 'image/jpeg',
          captureSource,
          retainPhoto,
          photoDataUrl,
          thumbnailDataUrl,
        }),
        timeoutMs: ANALYSIS_TIMEOUT_MS,
      });

      // Step 3: Opening saved report
      setPipelineStepIndex(2);
      const scanId = saved.scan._id;
      resetDraft();
      setStage('instructions');
      router.replace(`/scan-results/${scanId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.code === 'QUALITY_CHECK_FAILED') {
        const quality = err.data?.quality as CvQualityReport | undefined;
        const confidence = err.data?.confidence as CvConfidence | undefined;
        const landmarkCount =
          typeof err.data?.landmarkCount === 'number'
            ? err.data.landmarkCount
            : validation?.landmarkCount ?? 0;
        if (quality && confidence) {
          setValidation((prev) => ({
            quality,
            confidence,
            landmarkCount,
            zones: prev?.zones || {},
            tZone: prev?.tZone || { members: [], totalPixelCount: 0 },
            uZone: prev?.uZone || { members: [], totalPixelCount: 0 },
            processingMs: prev?.processingMs || 0,
          }));
        }
        setError(err.message || 'Image did not pass quality validation. Please retake.');
      } else if (err instanceof ApiError && err.status === 503) {
        setCvAvailable(false);
        setError('Skin analysis service is temporarily unavailable. Please retry in a moment.');
      } else if (err instanceof ApiError && err.status === 429) {
        setError('Too many analysis requests right now. Please wait a minute and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not analyze photo right now.');
      }
      setStage('review');
    }
  }

  if (stage === 'camera') {
    return (
      <View style={styles.cameraWrap}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFillObject} facing="front" />
        <View style={[styles.guideOverlay, { pointerEvents: 'none' }]}>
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
              Center your bare face inside the oval • Even natural light • Landmark & quality checks
              run right after capture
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

  if (stage === 'validating') {
    return (
      <View style={styles.processingWrap}>
        <ActivityIndicator size="large" color={COLORS.deepAccent} />
        <Text style={styles.processingTitle}>Checking Photo Quality</Text>
        <Text style={styles.processingSub}>
          Detecting facial landmarks, lighting balance, sharpness, and head pose...
        </Text>
      </View>
    );
  }

  if (stage === 'processing') {
    const steps = [
      'Preparing & uploading image securely',
      'Running 478-landmark detection & CIE L*a*b* zone scoring',
      'Saving results & opening report',
    ];
    return (
      <View style={styles.processingWrap}>
        <ActivityIndicator size="large" color={COLORS.deepAccent} />
        <Text style={styles.processingTitle}>Analyzing Your Skin</Text>
        <Card style={styles.stepListCard}>
          {steps.map((label, idx) => {
            const isDone = idx < pipelineStepIndex;
            const isActive = idx === pipelineStepIndex;
            return (
              <View key={label} style={styles.pipelineRow}>
                <Ionicons
                  name={isDone ? 'checkmark-circle' : isActive ? 'ellipse' : 'ellipse-outline'}
                  size={18}
                  color={isDone ? COLORS.successText : isActive ? COLORS.deepAccent : COLORS.border}
                />
                <Text
                  style={[
                    styles.pipelineText,
                    isActive && { color: COLORS.textPrimary, fontFamily: FONTS.bodySemi },
                  ]}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </Card>
      </View>
    );
  }

  if (stage === 'review' && previewUri) {
    const passed = Boolean(validation?.quality.passed);
    const errorIssues = validation?.quality.issues.filter((i) => i.severity === 'error') || [];
    const warningIssues = validation?.quality.issues.filter((i) => i.severity === 'warning') || [];
    const conf = validation?.confidence;
    const confTheme = conf ? confidenceColors(conf.level) : null;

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

        {validation && conf && confTheme ? (
          <>
            <Card
              style={{
                backgroundColor: passed ? '#EFF5ED' : COLORS.warningBg,
                borderColor: passed ? COLORS.success : COLORS.warning,
                gap: 6,
              }}
            >
              <Text style={styles.qualityTitle}>
                {passed ? 'Quality Check Passed' : 'Quality Check Needs a Retake'}
              </Text>
              <Text style={styles.metaLine}>
                {validation.landmarkCount} facial landmarks detected
              </Text>
              {passed && warningIssues.length === 0 ? (
                <Text style={styles.qualityText}>
                  Lighting, sharpness, framing, and head pose look good for cosmetic zone analysis.
                </Text>
              ) : null}
              {errorIssues.map((issue, idx) => (
                <Text key={`${issue.code}-${idx}`} style={styles.qualityText}>
                  • {issue.message}
                </Text>
              ))}
              {warningIssues.map((issue, idx) => (
                <Text key={`${issue.code}-${idx}`} style={styles.warningText}>
                  • Note: {issue.message}
                </Text>
              ))}
            </Card>

            <Card
              style={[
                styles.confCard,
                { backgroundColor: confTheme.bg, borderColor: confTheme.border },
              ]}
            >
              <View style={styles.confHead}>
                <Text style={styles.consentTitle}>Capture Confidence</Text>
                <View style={[styles.confPill, { backgroundColor: COLORS.surface, borderColor: confTheme.border }]}>
                  <Text style={[styles.confPillText, { color: confTheme.text }]}>
                    {conf.level.toUpperCase()} • {conf.score}/100
                  </Text>
                </View>
              </View>
              {conf.reasons.length > 0 ? (
                conf.reasons.map((reason, idx) => (
                  <Text key={idx} style={styles.confReason}>
                    • {reason}
                  </Text>
                ))
              ) : (
                <Text style={styles.confReason}>
                  Strong clarity, lighting, pose, and cheek symmetry for repeatable tracking.
                </Text>
              )}
            </Card>
          </>
        ) : (
          <Card style={styles.warningCard}>
            <Text style={styles.qualityTitle}>Validation Pending</Text>
            <Text style={styles.qualityText}>
              We could not verify this photo yet. Retry validation once the analysis service is
              available, or choose another photo.
            </Text>
            {base64Image ? (
              <SecondaryButton
                title="Retry Validation"
                onPress={() => runServerValidation(base64Image)}
              />
            ) : null}
          </Card>
        )}

        <Card style={styles.consentRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.consentTitle}>Save photo in scan history?</Text>
            <Text style={styles.consentSub}>
              Off by default. When off, your image is discarded after analysis and only cosmetic
              scores and zone metrics are saved.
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
          <PrimaryButton
            title="Analyze My Skin"
            onPress={handleAnalyzeSkin}
            disabled={!passed}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SecondaryButton
              title="Retake"
              onPress={() => {
                resetDraft();
                setStage('camera');
              }}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Choose Another Photo"
              onPress={handlePickUpload}
              style={{ flex: 1 }}
            />
          </View>
          <SecondaryButton
            title="Cancel"
            onPress={() => {
              resetDraft();
              setStage('instructions');
            }}
          />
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
        Prepare for a repeatable cosmetic analysis across your T-zone, U-zone, and under-eye area.
      </Text>

      {cvAvailable === false ? (
        <Card style={styles.warningCard}>
          <View style={styles.offlineRow}>
            <Ionicons name="cloud-offline-outline" size={18} color={COLORS.warning} />
            <Text style={styles.offlineText}>
              Analysis service appears offline right now. You can still select a photo and retry.
            </Text>
          </View>
          <SecondaryButton title="Recheck Status" onPress={checkCvStatus} />
        </Card>
      ) : null}

      {error ? (
        <Card style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </Card>
      ) : null}

      <Card style={styles.prepCard}>
        <PrepRow icon="sunny-outline" text="Face a window or soft, even indoor light (avoid harsh shadows)." />
        <PrepRow icon="water-outline" text="Use bare, cleansed skin without makeup, tinted SPF, or beauty filters." />
        <PrepRow icon="happy-outline" text="Keep a neutral expression and align your face inside the oval guide." />
        <PrepRow
          icon="shield-checkmark-outline"
          text="Analysis runs securely on GwangLab's server. Photos are never saved without your opt-in."
        />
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
  warningCard: { backgroundColor: COLORS.warningBg, borderColor: COLORS.warning, gap: 8 },
  offlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textPrimary },
  cameraWrap: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between' },
  guideOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: SPACING.lg,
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
    gap: 14,
  },
  processingTitle: { fontFamily: FONTS.heading, fontSize: 24, color: COLORS.textPrimary },
  processingSub: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
  stepListCard: { width: '100%', maxWidth: 340, gap: 10 },
  pipelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pipelineText: { flex: 1, fontFamily: FONTS.body, fontSize: 13, color: COLORS.textSecondary },
  previewBox: { alignItems: 'center' },
  previewImg: { width: 220, height: 280, borderRadius: RADII.md, borderWidth: 2, borderColor: COLORS.accent },
  qualityTitle: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.textPrimary },
  metaLine: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  qualityText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  warningText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.deepAccent, lineHeight: 19 },
  confCard: { gap: 6 },
  confHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  confPill: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  confPillText: { fontFamily: FONTS.bodySemi, fontSize: 11 },
  confReason: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  consentTitle: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.textPrimary },
  consentSub: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  errorBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  errorText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
});
