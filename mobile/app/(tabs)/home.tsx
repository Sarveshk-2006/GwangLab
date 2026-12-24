import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../src/api/client';
import { WeeklyBarChart } from '../../src/components/Charts';
import { MotionCardReveal, MotionSkeletonCard } from '../../src/components/Motion';
import {
  Card,
  Chip,
  ErrorState,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';
import { getLocalDateKey } from '../../src/utils/dateKey';
import { triggerSuccessHaptic, triggerWarningHaptic } from '../../src/utils/haptics';

interface CheckInBanner {
  pendingCount: number;
  nextCheckInDate: string;
  dueNow: boolean;
  planSummary?: {
    pacing: string;
    checkInLabel: string;
  };
}

interface ScanSummary {
  _id: string;
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  observations: string[];
  createdAt: string;
}

interface RoutineItem {
  _id: string;
  period: 'AM' | 'PM';
  name: string;
  steps: Array<{ order: number; title: string }>;
  isActive: boolean;
}

interface ProgressSummary {
  streak: number;
  weekly: Array<{ dateKey: string; completionRate: number; amDone: boolean; pmDone: boolean }>;
}

const DAILY_TIPS = [
  'Apply hydrating toner to slightly damp skin to help humectants bind moisture.',
  'Always finish your morning Protect routine with broad-spectrum SPF 50+.',
  'Double cleansing in the evening gently removes sunscreen without stripping your barrier.',
  'Pat essences and serums in with warm palms instead of rubbing.',
];

export default function HomeScreen() {
  const router = useRouter();
  const { user, skinProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [latestScan, setLatestScan] = useState<ScanSummary | null>(null);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const [checkInInfo, setCheckInInfo] = useState<CheckInBanner | null>(null);
  const [quickFeelBusy, setQuickFeelBusy] = useState(false);
  const [quickFeelDone, setQuickFeelDone] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    const todayKey = getLocalDateKey();
    try {
      const [scansRes, routinesRes, progressRes, checkInRes] = await Promise.all([
        apiRequest<{ scans: ScanSummary[] }>('/scans?limit=1'),
        apiRequest<{ routines: RoutineItem[] }>('/routines'),
        apiRequest<ProgressSummary>(`/routine-logs/progress?todayDateKey=${todayKey}`),
        apiRequest<CheckInBanner>(`/check-ins?todayDateKey=${todayKey}`).catch(() => null),
      ]);
      setLatestScan(scansRes.scans[0] || null);
      setRoutines(routinesRes.routines.filter((r) => r.isActive));
      setProgress(progressRes);
      setCheckInInfo(checkInRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  async function handleQuickCheckIn(feel: 'great' | 'steady' | 'dry' | 'sensitive') {
    if (quickFeelBusy) return;
    setQuickFeelBusy(true);
    setQuickFeelDone('');
    try {
      const res = await apiRequest<{
        adjustment: { summary: string } | null;
        nextCheckInDate: string;
      }>('/check-ins', {
        method: 'POST',
        body: JSON.stringify({
          dateKey: getLocalDateKey(),
          skinFeel: feel,
          reactions: feel === 'dry' ? ['dryness'] : feel === 'sensitive' ? ['redness'] : [],
        }),
      });
      if (res.adjustment) {
        triggerWarningHaptic();
        setQuickFeelDone(`Saved "${feel}" — adjustment suggested below.`);
      } else {
        triggerSuccessHaptic();
        setQuickFeelDone(`Checked in as "${feel}". Next: ${res.nextCheckInDate}`);
      }
      await loadData();
    } catch {
      setQuickFeelDone('Could not save quick check-in right now.');
    } finally {
      setQuickFeelBusy(false);
    }
  }

  const todayStr = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const tipIndex = new Date().getDate() % DAILY_TIPS.length;
  const amRoutine = routines.find((r) => r.period === 'AM');
  const pmRoutine = routines.find((r) => r.period === 'PM');
  const todayWeekly = progress?.weekly[progress.weekly.length - 1];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
          }}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.dateText}>{todayStr}</Text>
        <Text style={styles.greeting}>Annyeong, {user?.name || 'Friend'}</Text>
        <View style={styles.profileChipRow}>
          <View style={styles.contextPill}>
            <Text style={styles.contextPillText}>
              {skinProfile?.skinType || 'Skin type unset'}
            </Text>
          </View>
          <View style={styles.contextPill}>
            <Text style={styles.contextPillText}>
              {(checkInInfo?.planSummary?.pacing || skinProfile?.planManagement?.pacing || 'balanced')} pacing
            </Text>
          </View>
          {checkInInfo ? (
            <View style={[styles.contextPill, checkInInfo.dueNow && styles.contextPillDue]}>
              <Text style={styles.contextPillText}>
                {checkInInfo.dueNow ? 'Check-in due' : `Next: ${checkInInfo.nextCheckInDate}`}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={{ gap: 12 }}>
          <MotionSkeletonCard lines={3} height={16} />
          <MotionSkeletonCard lines={2} />
          <MotionSkeletonCard lines={2} />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : (
        <>
          {/* HOME-2: First-use state vs HOME-1: Latest scan */}
          {!latestScan ? (
            <MotionCardReveal delay={0}>
            <Card style={styles.heroCard}>
              <Text style={styles.heroTitle}>Discover Your Glass Skin Baseline</Text>
              <Text style={styles.heroDesc}>
                Take a quick bare-face photo in even lighting to measure five cosmetic skin
                metrics across your T-zone, U-zone, and under-eye area.
              </Text>
              <PrimaryButton
                title="Start Your First Scan"
                onPress={() => router.push('/(tabs)/scan')}
              />
            </Card>
            </MotionCardReveal>
          ) : (
            <MotionCardReveal delay={0}>
            <Card style={styles.heroCard}>
              <View style={styles.scoreRow}>
                <View>
                  <Text style={styles.scoreLabel}>Latest Glass Skin Score</Text>
                  <Text style={styles.scoreValue}>{latestScan.overallScore}</Text>
                  <Text style={styles.scoreDate}>
                    Scanned {new Date(latestScan.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.metricPills}>
                  <View style={styles.pillGood}>
                    <Text style={styles.pillText}>Top: {latestScan.strongestMetric}</Text>
                  </View>
                  <View style={styles.pillFocus}>
                    <Text style={styles.pillText}>Focus: {latestScan.weakestMetric}</Text>
                  </View>
                </View>
              </View>
              <Text style={styles.insightText}>
                {latestScan.observations[0] || 'View your full zone breakdown and heatmaps.'}
              </Text>
              <View style={styles.rowBtns}>
                <SecondaryButton
                  title="View Results"
                  onPress={() => router.push(`/scan-results/${latestScan._id}`)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  title="New Scan"
                  onPress={() => router.push('/(tabs)/scan')}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
            </MotionCardReveal>
          )}

          {/* AM / PM Routine Summary & Completion */}
          <MotionCardReveal delay={70}>
          <Card style={styles.sectionCard}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Today&apos;s Routine</Text>
              <Text style={styles.streakBadge}>
                {progress?.streak || 0} day streak • {todayWeekly?.completionRate || 0}% today
              </Text>
            </View>
            <View style={styles.amPmRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Morning Routine"
                onPress={() => router.push('/(tabs)/routine?period=AM')}
                style={({ pressed }) => [styles.amPmBox, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.amPmTop}>
                  <Ionicons name="sunny-outline" size={18} color={COLORS.deepAccent} />
                  <Ionicons name="chevron-forward" size={14} color={COLORS.textSecondary} />
                </View>
                <Text style={styles.amPmTitle}>Morning (Protect)</Text>
                <Text style={styles.amPmSub}>
                  {amRoutine ? `${amRoutine.steps.length} steps • Tap to log` : 'Not set yet'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Evening Routine"
                onPress={() => router.push('/(tabs)/routine?period=PM')}
                style={({ pressed }) => [styles.amPmBox, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.amPmTop}>
                  <Ionicons name="moon-outline" size={18} color={COLORS.deepAccent} />
                  <Ionicons name="chevron-forward" size={14} color={COLORS.textSecondary} />
                </View>
                <Text style={styles.amPmTitle}>Evening (Repair)</Text>
                <Text style={styles.amPmSub}>
                  {pmRoutine ? `${pmRoutine.steps.length} steps • Tap to log` : 'Not set yet'}
                </Text>
              </Pressable>
            </View>
            <SecondaryButton
              title="Open Routine & Tracker"
              onPress={() => router.push('/(tabs)/routine')}
            />
          </Card>
          </MotionCardReveal>

          {/* Active Check-In & Adaptive Plan Review Hub */}
          {checkInInfo ? (
            <MotionCardReveal delay={130}>
            <Card style={[styles.sectionCard, checkInInfo.pendingCount > 0 && styles.pendingCard]}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>
                  {checkInInfo.pendingCount > 0
                    ? `${checkInInfo.pendingCount} Plan Adjustment${checkInInfo.pendingCount > 1 ? 's' : ''} Pending`
                    : checkInInfo.dueNow
                    ? 'Skin Check-In Ready'
                    : 'Next Check-In Scheduled'}
                </Text>
                <Text style={styles.streakBadge}>
                  {checkInInfo.dueNow ? 'Due now' : checkInInfo.nextCheckInDate}
                </Text>
              </View>
              <Text style={styles.insightText}>
                {checkInInfo.pendingCount > 0
                  ? 'Review a reaction or scan-based pacing suggestion tailored to your profile.'
                  : `${checkInInfo.planSummary?.pacing || 'balanced'} pacing • ${checkInInfo.planSummary?.checkInLabel || 'Daily check-in'}.`}
              </Text>
              {checkInInfo.dueNow && checkInInfo.pendingCount === 0 ? (
                <View style={styles.quickFeelWrap}>
                  <Text style={styles.quickFeelLabel}>1-tap check-in — how does your skin feel today?</Text>
                  <View style={styles.quickFeelRow}>
                    {(['great', 'steady', 'dry', 'sensitive'] as const).map((feel) => (
                      <Chip
                        key={feel}
                        label={feel.charAt(0).toUpperCase() + feel.slice(1)}
                        onPress={() => handleQuickCheckIn(feel)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {quickFeelDone ? <Text style={styles.quickFeelDone}>{quickFeelDone}</Text> : null}
              <SecondaryButton
                title={checkInInfo.pendingCount > 0 ? 'Review Adjustment' : 'Open Check-In Hub'}
                onPress={() => router.push('/check-in')}
              />
            </Card>
            </MotionCardReveal>
          ) : null}

          {/* Weekly Completion Chart */}
          {progress && (
            <Card style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Weekly Consistency</Text>
              <WeeklyBarChart data={progress.weekly} />
            </Card>
          )}

          {/* Daily Tip & Quick Shortcuts */}
          <Card style={styles.tipCard}>
            <Text style={styles.tipLabel}>DAILY K-BEAUTY TIP</Text>
            <Text style={styles.tipText}>{DAILY_TIPS[tipIndex]}</Text>
          </Card>

          <View style={styles.shortcutRow}>
            <SecondaryButton
              title="Ingredient Library"
              onPress={() => router.push('/ingredients')}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Curated Products"
              onPress={() => router.push('/products')}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}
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
  quickFeelWrap: { gap: 6 },
  quickFeelLabel: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.textPrimary },
  quickFeelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickFeelDone: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.successText },
  header: { gap: 4 },
  profileChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  contextPill: {
    backgroundColor: COLORS.beige,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  contextPillDue: {
    backgroundColor: COLORS.blush,
    borderColor: COLORS.deepAccent,
  },
  contextPillText: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.textPrimary, textTransform: 'capitalize' },
  dateText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  greeting: { fontFamily: FONTS.heading, fontSize: 25, color: COLORS.textPrimary },
  heroCard: { backgroundColor: COLORS.blush, borderColor: '#E8C5CF', gap: 12 },
  heroTitle: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.textPrimary },
  heroDesc: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.textPrimary },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreLabel: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  scoreValue: { fontFamily: FONTS.heading, fontSize: 42, color: COLORS.textPrimary },
  scoreDate: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  metricPills: { gap: 6, alignItems: 'flex-end' },
  pillGood: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  pillFocus: {
    backgroundColor: COLORS.beige,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  pillText: { fontFamily: FONTS.bodyMedium, fontSize: 11, color: COLORS.textPrimary },
  insightText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  rowBtns: { flexDirection: 'row', gap: 10 },
  sectionCard: { gap: 12 },
  pendingCard: { backgroundColor: COLORS.warningBg, borderColor: COLORS.warning },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  streakBadge: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  amPmRow: { flexDirection: 'row', gap: 10 },
  amPmBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: RADII.sm,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  amPmTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amPmTitle: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary },
  amPmSub: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  tipCard: { backgroundColor: COLORS.beige, gap: 4 },
  tipLabel: { fontFamily: FONTS.bodySemi, fontSize: 11, letterSpacing: 0.8, color: COLORS.deepAccent },
  tipText: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  shortcutRow: { flexDirection: 'row', gap: 8 },
});
