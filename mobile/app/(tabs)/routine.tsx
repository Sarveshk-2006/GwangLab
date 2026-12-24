import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, apiRequest } from '../../src/api/client';
import { CalendarRoutineLog, RoutineCalendar } from '../../src/components/RoutineCalendar';
import { MotionCardReveal, MotionCheckBounce } from '../../src/components/Motion';
import { triggerLightImpact, triggerSelectionHaptic, triggerSuccessHaptic, triggerWarningHaptic } from '../../src/utils/haptics';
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
import { getLocalDateKey } from '../../src/utils/dateKey';

interface RoutineStep {
  order: number;
  category: string;
  title: string;
  productSuggestion?: string;
  keyIngredients: string[];
  instructions: string;
  explanation?: string;
  status?: 'active' | 'paused' | 'completed' | 'swapped';
  introductionDay?: number;
}

interface Routine {
  _id: string;
  period: 'AM' | 'PM';
  name: string;
  rationale?: string;
  steps: RoutineStep[];
  isActive: boolean;
  aiSource?: 'gemini' | 'fallback' | 'custom';
  fallbackUsed?: boolean;
  safetyNotes?: string[];
  planSummary?: {
    pacing: string;
    checkInLabel: string;
    introductionCadence: string;
  };
}

interface RoutineLog {
  _id?: string;
  routineId: string;
  period?: 'AM' | 'PM';
  dateKey: string;
  completedSteps: number[];
  skippedSteps?: number[];
  totalSteps?: number;
  completedAll?: boolean;
}

export default function RoutineScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ period?: string }>();
  const [period, setPeriod] = useState<'AM' | 'PM' | 'TRACKER'>(
    params.period === 'PM' ? 'PM' : 'AM'
  );

  useEffect(() => {
    if (params.period === 'AM' || params.period === 'PM') {
      setPeriod(params.period);
    }
  }, [params.period]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [logs, setLogs] = useState<RoutineLog[]>([]);
  const [allLogs, setAllLogs] = useState<CalendarRoutineLog[]>([]);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [expandedStep, setExpandedStep] = useState<number | null>(null);

  // Add step modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Serum');
  const [newIngredients, setNewIngredients] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [feedbackStep, setFeedbackStep] = useState<RoutineStep | null>(null);
  const [savingFeedback, setSavingFeedback] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    const currentKey = getLocalDateKey();
    try {
      const [rRes, lRes, allLogsRes, pRes] = await Promise.all([
        apiRequest<{ routines: Routine[] }>('/routines'),
        apiRequest<{ logs: RoutineLog[] }>(`/routine-logs?from=${currentKey}&to=${currentKey}`),
        apiRequest<{ logs: CalendarRoutineLog[] }>('/routine-logs'),
        apiRequest<{ streak: number }>(`/routine-logs/progress?todayDateKey=${currentKey}`),
      ]);
      setRoutines(rRes.routines.filter((r) => r.isActive));
      setLogs(lRes.logs);
      setAllLogs(allLogsRes.logs);
      setStreak(pRes.streak);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load routines');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeRoutine = routines.find((r) => r.period === period);
  const activeLog = logs.find((l) => l.routineId === activeRoutine?._id);
  const completedOrders = new Set(activeLog?.completedSteps || []);
  const skippedOrders = new Set(activeLog?.skippedSteps || []);

  async function handleStepFeedback(
    reaction: 'skipped' | 'dryness' | 'stinging' | 'redness' | 'breakout'
  ) {
    if (!activeRoutine || !feedbackStep) return;
    setSavingFeedback(true);
    try {
      const res = await apiRequest<{ adjustment?: { summary: string } | null }>(
        '/routine-logs/feedback',
        {
          method: 'POST',
          body: JSON.stringify({
            routineId: activeRoutine._id,
            dateKey: getLocalDateKey(),
            stepOrder: feedbackStep.order,
            reaction,
          }),
        }
      );
      setFeedbackStep(null);
      await loadData();
      if (res.adjustment) {
        triggerWarningHaptic();
        Alert.alert(
          'Adjustment Suggested',
          `${res.adjustment.summary}. Open Check-In & Plan Review to accept or dismiss.`
        );
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not log step feedback.');
    } finally {
      setSavingFeedback(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setError('');
    try {
      await apiRequest('/routines/generate', {
        method: 'POST',
        body: JSON.stringify({ save: true }),
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate routine');
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleStep(stepOrder: number) {
    if (!activeRoutine) return;
    const isDone = completedOrders.has(stepOrder);
    if (isDone) {
      triggerSelectionHaptic();
    } else {
      triggerSuccessHaptic();
    }
    try {
      await apiRequest(isDone ? '/routine-logs/undo' : '/routine-logs', {
        method: 'POST',
        body: JSON.stringify({
          routineId: activeRoutine._id,
          dateKey: getLocalDateKey(),
          stepOrder,
        }),
      });
      await loadData();
    } catch (err) {
      Alert.alert('Tracker Error', err instanceof Error ? err.message : 'Could not update step');
    }
  }

  async function handleSwapStep() {
    if (!activeRoutine || !feedbackStep) return;
    const swappedSteps = activeRoutine.steps.map((s) =>
      s.order === feedbackStep.order ? { ...s, status: 'swapped' as const } : s
    );
    setSavingFeedback(true);
    try {
      await apiRequest(`/routines/${activeRoutine._id}`, {
        method: 'PUT',
        body: JSON.stringify({ steps: swappedSteps }),
      });
      setNewCategory(feedbackStep.category);
      setNewTitle('');
      setNewIngredients('');
      setNewInstructions('');
      setFeedbackStep(null);
      setModalOpen(true);
      triggerLightImpact();
      await loadData();
    } catch (err) {
      Alert.alert('Swap Error', err instanceof Error ? err.message : 'Could not mark step swapped.');
    } finally {
      setSavingFeedback(false);
    }
  }

  async function handleRemoveStep(stepOrder: number) {
    if (!activeRoutine) return;
    const updated = activeRoutine.steps
      .filter((s) => s.order !== stepOrder)
      .map((s, idx) => ({ ...s, order: idx + 1 }));
    if (updated.length === 0) {
      Alert.alert('Cannot remove', 'A routine needs at least one step.');
      return;
    }
    try {
      await apiRequest(`/routines/${activeRoutine._id}`, {
        method: 'PUT',
        body: JSON.stringify({ steps: updated }),
      });
      await loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update routine');
    }
  }

  async function handleAddStep() {
    if (!newTitle.trim() || !newInstructions.trim()) {
      Alert.alert('Missing fields', 'Please enter a step title and instructions.');
      return;
    }
    const ingredientsArr = newIngredients
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (activeRoutine) {
        const nextSteps = [
          ...activeRoutine.steps,
          {
            order: activeRoutine.steps.length + 1,
            category: newCategory.trim() || 'Treatment',
            title: newTitle.trim(),
            keyIngredients: ingredientsArr,
            instructions: newInstructions.trim(),
          },
        ];
        await apiRequest(`/routines/${activeRoutine._id}`, {
          method: 'PUT',
          body: JSON.stringify({ steps: nextSteps }),
        });
      } else {
        await apiRequest('/routines', {
          method: 'POST',
          body: JSON.stringify({
            period,
            name: period === 'AM' ? 'Morning Protect Routine' : 'Evening Repair Routine',
            steps: [
              {
                order: 1,
                category: newCategory.trim() || 'Cleanser',
                title: newTitle.trim(),
                keyIngredients: ingredientsArr,
                instructions: newInstructions.trim(),
              },
            ],
          }),
        });
      }
      setModalOpen(false);
      setNewTitle('');
      setNewIngredients('');
      setNewInstructions('');
      await loadData();
    } catch (err) {
      Alert.alert('Sensitivity / Validation Check', err instanceof Error ? err.message : 'Failed to save step');
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <View style={styles.topRow}>
        <View>
          <Text style={styles.title}>Daily Routine</Text>
          <Text style={styles.sub}>{streak} day consistency streak</Text>
        </View>
        <SecondaryButton
          title={generating ? 'Building...' : 'AI Generate'}
          onPress={handleGenerate}
          disabled={generating}
        />
      </View>

      <View style={styles.periodRow}>
        <Chip
          label="Morning (Protect)"
          selected={period === 'AM'}
          onPress={() => setPeriod('AM')}
        />
        <Chip
          label="Evening (Repair)"
          selected={period === 'PM'}
          onPress={() => setPeriod('PM')}
        />
        <Chip
          label="Tracker"
          selected={period === 'TRACKER'}
          onPress={() => setPeriod('TRACKER')}
        />
      </View>

      {loading ? (
        <LoadingState message="Loading routines..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : period === 'TRACKER' ? (
        <RoutineCalendar logs={allLogs} streak={streak} />
      ) : !activeRoutine ? (
        <EmptyState
          title={`No ${period} Routine Yet`}
          description="Generate a personalized K-beauty routine from your skin profile and latest scan, or add your own steps."
          actionLabel="Generate AI Routine"
          onAction={handleGenerate}
        />
      ) : (
        <>
          <Card style={styles.rationaleCard}>
            <View style={styles.rationaleHead}>
              <Text style={styles.routineName}>{activeRoutine.name}</Text>
              {(activeRoutine.aiSource === 'fallback' || activeRoutine.fallbackUsed) ? (
                <View style={styles.fallbackPill}>
                  <Text style={styles.fallbackPillText}>Standard K-Beauty guide (AI busy)</Text>
                </View>
              ) : null}
            </View>
            {activeRoutine.rationale ? (
              <Text style={styles.rationaleText}>{activeRoutine.rationale}</Text>
            ) : null}
            <Text style={styles.progressText}>
              {completedOrders.size} of {activeRoutine.steps.length} steps completed today
              {activeRoutine.planSummary
                ? ` • ${activeRoutine.planSummary.pacing} pacing (${activeRoutine.planSummary.checkInLabel})`
                : ''}
            </Text>
          </Card>

          {activeRoutine.safetyNotes && activeRoutine.safetyNotes.length > 0 ? (
            <Card style={styles.safetyCard}>
              <Text style={styles.safetyLabel}>PROFILE SAFETY & PACING NOTES</Text>
              {activeRoutine.safetyNotes.slice(0, 3).map((note, idx) => (
                <Text key={idx} style={styles.safetyText}>
                  • {note}
                </Text>
              ))}
            </Card>
          ) : null}

          {activeRoutine.steps.map((step, idx) => {
            const done = completedOrders.has(step.order);
            const skipped = skippedOrders.has(step.order);
            const isPaused = step.status === 'paused';
            const isOpen = expandedStep === step.order;
            return (
              <MotionCardReveal key={step.order} delay={Math.min(idx * 45, 220)}>
              <Card style={[styles.stepCard, done && styles.stepCardDone]}>
                <View style={styles.stepHeader}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    onPress={() => handleToggleStep(step.order)}
                    style={styles.checkWrap}
                  >
                    <MotionCheckBounce active={done}>
                      <Ionicons
                        name={done ? 'checkmark-circle' : 'ellipse-outline'}
                        size={26}
                        color={done ? COLORS.successText : COLORS.deepAccent}
                      />
                    </MotionCheckBounce>
                  </Pressable>
                  <Pressable
                    onPress={() => setExpandedStep(isOpen ? null : step.order)}
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.stepCategory}>
                      STEP {step.order} • {step.category.toUpperCase()}
                      {step.introductionDay ? ` • INTRO DAY ${step.introductionDay}` : ''}
                      {isPaused
                        ? ' • PAUSED'
                        : step.status === 'swapped'
                        ? ' • SWAPPED'
                        : skipped
                        ? ' • SKIPPED'
                        : ''}
                    </Text>
                    <Text style={[styles.stepTitle, done && styles.stepTitleDone]}>
                      {step.title}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Log reaction or skip ${step.title}`}
                    onPress={() => setFeedbackStep(step)}
                    hitSlop={8}
                    style={{ marginRight: 6 }}
                  >
                    <Ionicons name="alert-circle-outline" size={19} color={COLORS.deepAccent} />
                  </Pressable>
                  <Pressable onPress={() => handleRemoveStep(step.order)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={COLORS.textSecondary} />
                  </Pressable>
                </View>

                <Text style={styles.stepInstr}>{step.instructions}</Text>
                {step.keyIngredients.length > 0 && (
                  <Text style={styles.ingText}>
                    Key ingredients: {step.keyIngredients.join(', ')}
                  </Text>
                )}
                {isOpen && step.explanation ? (
                  <View style={styles.explainBox}>
                    <Text style={styles.explainText}>{step.explanation}</Text>
                  </View>
                ) : null}
              </Card>
              </MotionCardReveal>
            );
          })}
        </>
      )}

      {period !== 'TRACKER' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton
            title="+ Add Step"
            onPress={() => setModalOpen(true)}
            style={{ flex: 1 }}
          />
          <SecondaryButton
            title="Check-In & Adjust"
            onPress={() => router.push('/check-in')}
            style={{ flex: 1, backgroundColor: COLORS.aiAccent }}
          />
        </View>
      ) : (
        <SecondaryButton
          title="Open Check-In & Plan Review"
          onPress={() => router.push('/check-in')}
          style={{ backgroundColor: COLORS.aiAccent }}
        />
      )}

      <Modal
        visible={Boolean(feedbackStep)}
        animationType="fade"
        transparent
        onRequestClose={() => setFeedbackStep(null)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Log Skip or Reaction</Text>
            <Text style={styles.stepInstr}>{feedbackStep?.title}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Skip Today" onPress={() => !savingFeedback && handleStepFeedback('skipped')} />
              <Chip label="Swap Step" onPress={() => !savingFeedback && handleSwapStep()} />
              <Chip label="Dryness" onPress={() => !savingFeedback && handleStepFeedback('dryness')} />
              <Chip label="Stinging" onPress={() => !savingFeedback && handleStepFeedback('stinging')} />
              <Chip label="Redness" onPress={() => !savingFeedback && handleStepFeedback('redness')} />
              <Chip label="Breakout" onPress={() => !savingFeedback && handleStepFeedback('breakout')} />
            </View>
            <SecondaryButton title="Close" onPress={() => setFeedbackStep(null)} />
          </Card>
        </View>
      </Modal>

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add {period} Step</Text>
            <ScrollView
              style={{ maxHeight: 360 }}
              contentContainerStyle={{ gap: 10 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TextInput
                style={styles.input}
                placeholder="Step title (e.g., Centella Soothing Toner)"
                placeholderTextColor="#9D8D90"
                value={newTitle}
                onChangeText={setNewTitle}
                cursorColor={COLORS.deepAccent}
                selectionColor={COLORS.blush}
              />
              <TextInput
                style={styles.input}
                placeholder="Category (Cleanser, Toner, Serum, Moisturizer, Sunscreen)"
                placeholderTextColor="#9D8D90"
                value={newCategory}
                onChangeText={setNewCategory}
                cursorColor={COLORS.deepAccent}
                selectionColor={COLORS.blush}
              />
              <TextInput
                style={styles.input}
                placeholder="Key ingredients (comma-separated)"
                placeholderTextColor="#9D8D90"
                value={newIngredients}
                onChangeText={setNewIngredients}
                cursorColor={COLORS.deepAccent}
                selectionColor={COLORS.blush}
              />
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                placeholder="How to apply"
                placeholderTextColor="#9D8D90"
                value={newInstructions}
                onChangeText={setNewInstructions}
                multiline
                cursorColor={COLORS.deepAccent}
                selectionColor={COLORS.blush}
              />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <SecondaryButton
                title="Cancel"
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton title="Save Step" onPress={handleAddStep} style={{ flex: 1 }} />
            </View>
          </Card>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
    paddingBottom: 36,
    gap: 12,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  safetyCard: { backgroundColor: '#EFF5ED', borderColor: COLORS.success, gap: 4 },
  safetyLabel: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 0.7, color: COLORS.successText },
  safetyText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textPrimary, lineHeight: 17 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: FONTS.heading, fontSize: 28, color: COLORS.textPrimary },
  sub: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.deepAccent },
  periodRow: { flexDirection: 'row', gap: 8 },
  rationaleCard: { backgroundColor: COLORS.blush, borderColor: '#E8C5CF', gap: 6 },
  rationaleHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  fallbackPill: {
    backgroundColor: COLORS.aiAccent,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  fallbackPillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.aiText,
  },
  routineName: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
  rationaleText: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.textPrimary },
  progressText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  stepCard: { gap: 6 },
  stepCardDone: { backgroundColor: '#F3F7F2', borderColor: COLORS.success },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkWrap: { padding: 2 },
  stepCategory: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.deepAccent, letterSpacing: 0.7 },
  stepTitle: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.textPrimary },
  stepTitleDone: { textDecorationLine: 'line-through', color: COLORS.textSecondary },
  stepInstr: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
  ingText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.textPrimary },
  explainBox: {
    backgroundColor: COLORS.beige,
    borderRadius: RADII.sm,
    padding: 10,
    marginTop: 4,
  },
  explainText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textPrimary, lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: { gap: 12 },
  modalTitle: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.textPrimary },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.body,
    color: COLORS.textPrimary,
  },
});
