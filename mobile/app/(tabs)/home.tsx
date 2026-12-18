import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../src/api/client';
import { WeeklyBarChart } from '../../src/components/Charts';
import { GwangLabLogo } from '../../src/components/homepage/GwangLabLogo';
import {
  Card,
  ErrorState,
  LoadingState,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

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
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [latestScan, setLatestScan] = useState<ScanSummary | null>(null);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [progress, setProgress] = useState<ProgressSummary | null>(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [scansRes, routinesRes, progressRes] = await Promise.all([
        apiRequest<{ scans: ScanSummary[] }>('/scans?limit=1'),
        apiRequest<{ routines: RoutineItem[] }>('/routines'),
        apiRequest<ProgressSummary>('/routine-logs/progress'),
      ]);
      setLatestScan(scansRes.scans[0] || null);
      setRoutines(routinesRes.routines.filter((r) => r.isActive));
      setProgress(progressRes);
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
      <View style={styles.brandBar}>
        <GwangLabLogo compact />
        <SecondaryButton
          title="Showcase"
          onPress={() => router.push('/welcome')}
          style={{ paddingVertical: 8, paddingHorizontal: 14, minHeight: 36 }}
        />
      </View>

      <View style={styles.header}>
        <Text style={styles.dateText}>{todayStr}</Text>
        <Text style={styles.greeting}>Annyeong, {user?.name || 'Friend'}</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading your skincare dashboard..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : (
        <>
          {/* HOME-2: First-use state vs HOME-1: Latest scan */}
          {!latestScan ? (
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
          ) : (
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
          )}

          {/* AM / PM Routine Summary & Completion */}
          <Card style={styles.sectionCard}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Today&apos;s Routine</Text>
              <Text style={styles.streakBadge}>
                {progress?.streak || 0} day streak • {todayWeekly?.completionRate || 0}% today
              </Text>
            </View>
            <View style={styles.amPmRow}>
              <View style={styles.amPmBox}>
                <Ionicons name="sunny-outline" size={18} color={COLORS.deepAccent} />
                <Text style={styles.amPmTitle}>Morning (Protect)</Text>
                <Text style={styles.amPmSub}>
                  {amRoutine ? `${amRoutine.steps.length} steps` : 'Not set yet'}
                </Text>
              </View>
              <View style={styles.amPmBox}>
                <Ionicons name="moon-outline" size={18} color={COLORS.deepAccent} />
                <Text style={styles.amPmTitle}>Evening (Repair)</Text>
                <Text style={styles.amPmSub}>
                  {pmRoutine ? `${pmRoutine.steps.length} steps` : 'Not set yet'}
                </Text>
              </View>
            </View>
            <SecondaryButton
              title="Open Routine & Tracker"
              onPress={() => router.push('/(tabs)/routine')}
            />
          </Card>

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
              title="Ingredients"
              onPress={() => router.push('/ingredients')}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Products"
              onPress={() => router.push('/products')}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Ask AI"
              onPress={() => router.push('/chat')}
              style={{ flex: 1, backgroundColor: COLORS.aiAccent }}
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 96, gap: 14 },
  brandBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  header: { gap: 2 },
  dateText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textSecondary },
  greeting: { fontFamily: FONTS.heading, fontSize: 26, color: COLORS.textPrimary },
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
  amPmTitle: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary },
  amPmSub: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  tipCard: { backgroundColor: COLORS.beige, gap: 4 },
  tipLabel: { fontFamily: FONTS.bodySemi, fontSize: 11, letterSpacing: 0.8, color: COLORS.deepAccent },
  tipText: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  shortcutRow: { flexDirection: 'row', gap: 8 },
});
