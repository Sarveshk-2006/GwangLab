import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../src/api/client';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  PrimaryButton,
  SecondaryButton,
} from '../src/components/UI';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';
import { MotionCardReveal } from '../src/components/Motion';
import { triggerSuccessHaptic, triggerWarningHaptic } from '../src/utils/haptics';
import { getLocalDateKey } from '../src/utils/dateKey';

type SkinFeel = 'great' | 'steady' | 'dry' | 'sensitive' | 'oily' | 'breakout';

interface ScanDelta {
  overallScore: number;
  luminosity?: number;
  hydrationSebumBalance?: number;
  poreTexture?: number;
  toneEvenness?: number;
  barrierRedness?: number;
}

interface CheckInItem {
  _id: string;
  dateKey: string;
  skinFeel: SkinFeel;
  reactions: string[];
  notes?: string;
  delta?: ScanDelta;
  recommendation: 'hold' | 'advance' | 'adjust_gentle' | 'pause_active';
  explanation: string;
  createdAt: string;
}

interface AdjustmentItem {
  _id: string;
  trigger: string;
  status: 'pending' | 'accepted' | 'dismissed';
  summary: string;
  reason: string;
  changes: Array<{ field: string; from?: string; to?: string }>;
  currentRoutineUpdated: boolean;
  createdAt: string;
}

interface PlanSummary {
  pacing: 'gentle' | 'balanced' | 'progressive';
  checkInCadence: 'daily' | 'every_other_day' | 'weekly';
  maxAmSteps: number;
  maxPmSteps: number;
  introductionCadence: string;
  checkInLabel: string;
}

interface CheckInsResponse {
  checkIns: CheckInItem[];
  adjustments: AdjustmentItem[];
  pendingCount: number;
  nextCheckInDate: string;
  dueNow: boolean;
  planSummary: PlanSummary;
  profileSnapshot?: {
    skinType?: string;
    currentRoutine?: string;
    detectedCurrentActives?: string[];
  };
}

const FEEL_OPTIONS: Array<{ key: SkinFeel; label: string }> = [
  { key: 'great', label: 'Great' },
  { key: 'steady', label: 'Steady' },
  { key: 'dry', label: 'Dry' },
  { key: 'sensitive', label: 'Sensitive' },
  { key: 'oily', label: 'Oily' },
  { key: 'breakout', label: 'Breakout' },
];

const REACTION_OPTIONS = ['Dryness', 'Stinging', 'Redness', 'Irritation', 'Breakout'];

function formatDelta(val?: number): string {
  if (typeof val !== 'number') return '—';
  return `${val > 0 ? '+' : ''}${val}`;
}

export default function CheckInScreen() {
  const router = useRouter();
  const { refreshSession } = useAuth();

  const [data, setData] = useState<CheckInsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const [skinFeel, setSkinFeel] = useState<SkinFeel>('steady');
  const [reactions, setReactions] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<CheckInsResponse>(
        `/check-ins?todayDateKey=${getLocalDateKey()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load check-ins');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function toggleReaction(item: string) {
    setReactions((prev) =>
      prev.includes(item) ? prev.filter((r) => r !== item) : [...prev, item]
    );
  }

  async function handleSubmitCheckIn() {
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        checkIn: CheckInItem;
        adjustment: AdjustmentItem | null;
        decision: { summary: string; recommendation: string };
        nextCheckInDate: string;
      }>('/check-ins', {
        method: 'POST',
        body: JSON.stringify({
          dateKey: getLocalDateKey(),
          skinFeel,
          reactions: reactions.map((r) => r.toLowerCase()),
          notes: notes.trim() || undefined,
        }),
      });
      setNotes('');
      setReactions([]);
      await load();
      if (res.adjustment) {
        triggerWarningHaptic();
      } else {
        triggerSuccessHaptic();
      }
      Alert.alert(
        res.adjustment ? 'Review Suggested Adjustment' : 'Check-In Saved',
        res.decision.summary
      );
    } catch (err) {
      Alert.alert('Check-In Error', err instanceof Error ? err.message : 'Could not save check-in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdjustment(id: string, decision: 'accept' | 'dismiss') {
    setApplyingId(id);
    try {
      await apiRequest(`/check-ins/adjustments/${id}/apply`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await Promise.all([load(), refreshSession()]);
      triggerSuccessHaptic();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update adjustment.');
    } finally {
      setApplyingId(null);
    }
  }

  const pendingAdjustments = data?.adjustments.filter((a) => a.status === 'pending') || [];
  const pastAdjustments = data?.adjustments.filter((a) => a.status !== 'pending') || [];
  const latestCheckIn = data?.checkIns[0];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        {loading ? (
          <LoadingState message="Loading check-in & plan schedule..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : data ? (
          <>
            {/* Plan Summary Banner */}
            <Card style={styles.planCard}>
              <View style={styles.planHead}>
                <Text style={styles.planTitle}>Active Plan Cadence</Text>
                <View style={[styles.badge, data.dueNow && styles.badgeDue]}>
                  <Text style={styles.badgeText}>
                    {data.dueNow ? 'Check-in due' : `Next: ${data.nextCheckInDate}`}
                  </Text>
                </View>
              </View>
              <Text style={styles.planMeta}>
                {data.planSummary.pacing.toUpperCase()} pacing • {data.planSummary.checkInLabel} •
                Max {data.planSummary.maxAmSteps} AM / {data.planSummary.maxPmSteps} PM steps
              </Text>
              <Text style={styles.planSub}>{data.planSummary.introductionCadence}</Text>
              {data.profileSnapshot?.detectedCurrentActives?.length ? (
                <Text style={styles.activesNote}>
                  Tracked actives in current routine:{' '}
                  {data.profileSnapshot.detectedCurrentActives.join(', ')}
                </Text>
              ) : null}
              <View style={styles.rowBtns}>
                <SecondaryButton
                  title="Re-Scan Now"
                  onPress={() => router.push('/(tabs)/scan')}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  title="Edit Plan Cadence"
                  onPress={() => router.push('/settings')}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            {/* Pending Adaptive Adjustments */}
            {pendingAdjustments.map((adj, idx) => (
              <MotionCardReveal key={adj._id} delay={idx * 60}>
              <Card style={styles.adjCard}>
                <View style={styles.planHead}>
                  <Text style={styles.adjLabel}>SUGGESTED ADJUSTMENT</Text>
                  <Text style={styles.triggerText}>{adj.trigger.replace(/_/g, ' ')}</Text>
                </View>
                <Text style={styles.adjTitle}>{adj.summary}</Text>
                <Text style={styles.adjReason}>{adj.reason}</Text>
                {adj.changes.map((c, idx) => (
                  <Text key={idx} style={styles.changeLine}>
                    • {c.field}: {c.from || 'current'} → {c.to || 'updated'}
                  </Text>
                ))}
                <View style={styles.rowBtns}>
                  <SecondaryButton
                    title="Dismiss"
                    onPress={() => handleAdjustment(adj._id, 'dismiss')}
                    disabled={applyingId === adj._id}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Accept & Sync"
                    onPress={() => handleAdjustment(adj._id, 'accept')}
                    loading={applyingId === adj._id}
                    style={{ flex: 1.3 }}
                  />
                </View>
              </Card>
              </MotionCardReveal>
            ))}

            {/* Quick Check-In Form */}
            <Card style={styles.card}>
              <Text style={styles.heading}>Log Skin Check-In</Text>
              <Text style={styles.label}>How does your skin feel today?</Text>
              <View style={styles.chips}>
                {FEEL_OPTIONS.map((f) => (
                  <Chip
                    key={f.key}
                    label={f.label}
                    selected={skinFeel === f.key}
                    onPress={() => setSkinFeel(f.key)}
                  />
                ))}
              </View>

              <Text style={styles.label}>Any reactions? (Optional)</Text>
              <View style={styles.chips}>
                {REACTION_OPTIONS.map((r) => (
                  <Chip
                    key={r}
                    label={r}
                    selected={reactions.includes(r)}
                    onPress={() => toggleReaction(r)}
                  />
                ))}
              </View>

              <TextInput
                style={styles.input}
                value={notes}
                onChangeText={setNotes}
                placeholder="Optional note (weather, sleep, new product...)"
                placeholderTextColor="#9D8D90"
                multiline
                cursorColor={COLORS.deepAccent}
                selectionColor={COLORS.blush}
              />
              <PrimaryButton
                title="Save Check-In & Evaluate Plan"
                onPress={handleSubmitCheckIn}
                loading={submitting}
              />
            </Card>

            {/* Latest Check-In & Scan Delta */}
            {latestCheckIn ? (
              <Card style={styles.card}>
                <Text style={styles.heading}>Latest Check-In ({latestCheckIn.dateKey})</Text>
                <Text style={styles.body}>
                  Status: <Text style={styles.bold}>{latestCheckIn.recommendation.replace(/_/g, ' ')}</Text>
                </Text>
                <Text style={styles.body}>{latestCheckIn.explanation}</Text>
                {latestCheckIn.delta ? (
                  <View style={styles.deltaRow}>
                    <View style={styles.deltaPill}>
                      <Text style={styles.deltaText}>
                        Overall {formatDelta(latestCheckIn.delta.overallScore)}
                      </Text>
                    </View>
                    <View style={styles.deltaPill}>
                      <Text style={styles.deltaText}>
                        Calmness {formatDelta(latestCheckIn.delta.barrierRedness)}
                      </Text>
                    </View>
                    <View style={styles.deltaPill}>
                      <Text style={styles.deltaText}>
                        Hydration {formatDelta(latestCheckIn.delta.hydrationSebumBalance)}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.hint}>
                    Complete a follow-up scan to view before/after metric deltas here.
                  </Text>
                )}
              </Card>
            ) : (
              <EmptyState
                title="No Check-Ins Yet"
                description="Log how your skin feels above to unlock adaptive pacing and transparent plan reviews."
              />
            )}

            {/* Adjustment History */}
            {pastAdjustments.length > 0 ? (
              <Card style={styles.card}>
                <Text style={styles.heading}>Adjustment History</Text>
                {pastAdjustments.slice(0, 8).map((item) => (
                  <View key={item._id} style={styles.historyRow}>
                    <View style={styles.planHead}>
                      <Text style={styles.historyTitle}>{item.summary}</Text>
                      <Text style={styles.historyStatus}>{item.status}</Text>
                    </View>
                    <Text style={styles.hint}>
                      {item.trigger.replace(/_/g, ' ')} •{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                      {item.currentRoutineUpdated ? ' • currentRoutine synced' : ''}
                    </Text>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
    paddingBottom: 48,
    gap: 14,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  planCard: { backgroundColor: COLORS.blushSoft, borderColor: '#E8C5CF', gap: 8 },
  planHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  planTitle: { fontFamily: FONTS.headingSemi, fontSize: 17, color: COLORS.textPrimary },
  badge: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeDue: {
    backgroundColor: COLORS.blush,
    borderColor: COLORS.deepAccent,
  },
  badgeText: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.deepAccent },
  planMeta: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  planSub: { fontFamily: FONTS.body, fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 },
  activesNote: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  adjCard: { backgroundColor: COLORS.warningBg, borderColor: COLORS.warning, gap: 8 },
  adjLabel: { fontFamily: FONTS.bodySemi, fontSize: 10.5, letterSpacing: 0.8, color: COLORS.warning },
  triggerText: { fontFamily: FONTS.bodyMedium, fontSize: 11, color: COLORS.textSecondary },
  adjTitle: { fontFamily: FONTS.headingSemi, fontSize: 16.5, color: COLORS.textPrimary },
  adjReason: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  changeLine: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  card: { gap: 10 },
  heading: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  label: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    padding: 12,
    minHeight: 68,
    textAlignVertical: 'top',
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  body: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  bold: { fontFamily: FONTS.bodySemi, color: COLORS.deepAccent },
  deltaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  deltaPill: {
    backgroundColor: COLORS.beige,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  deltaText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.textPrimary },
  hint: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  historyRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    gap: 2,
  },
  historyTitle: { flex: 1, fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary },
  historyStatus: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.deepAccent,
    textTransform: 'capitalize',
  },
});

