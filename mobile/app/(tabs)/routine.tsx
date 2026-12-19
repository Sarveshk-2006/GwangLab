import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, apiRequest } from '../../src/api/client';
import { CalendarRoutineLog, RoutineCalendar } from '../../src/components/RoutineCalendar';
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
}

interface RoutineLog {
  _id?: string;
  routineId: string;
  period?: 'AM' | 'PM';
  dateKey: string;
  completedSteps: number[];
  totalSteps?: number;
  completedAll?: boolean;
}

export default function RoutineScreen() {
  const [period, setPeriod] = useState<'AM' | 'PM' | 'TRACKER'>('AM');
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
            </Text>
          </Card>

          {activeRoutine.steps.map((step) => {
            const done = completedOrders.has(step.order);
            const isOpen = expandedStep === step.order;
            return (
              <Card key={step.order} style={[styles.stepCard, done && styles.stepCardDone]}>
                <View style={styles.stepHeader}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    onPress={() => handleToggleStep(step.order)}
                    style={styles.checkWrap}
                  >
                    <Ionicons
                      name={done ? 'checkmark-circle' : 'ellipse-outline'}
                      size={26}
                      color={done ? COLORS.successText : COLORS.deepAccent}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => setExpandedStep(isOpen ? null : step.order)}
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.stepCategory}>
                      STEP {step.order} • {step.category.toUpperCase()}
                    </Text>
                    <Text style={[styles.stepTitle, done && styles.stepTitleDone]}>
                      {step.title}
                    </Text>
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
            );
          })}
        </>
      )}

      {period !== 'TRACKER' ? (
        <SecondaryButton title="+ Add Custom Step" onPress={() => setModalOpen(true)} />
      ) : null}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add {period} Step</Text>
            <TextInput
              style={styles.input}
              placeholder="Step title (e.g., Centella Soothing Toner)"
              placeholderTextColor={COLORS.textSecondary}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Category (Cleanser, Toner, Serum, Moisturizer, Sunscreen)"
              placeholderTextColor={COLORS.textSecondary}
              value={newCategory}
              onChangeText={setNewCategory}
            />
            <TextInput
              style={styles.input}
              placeholder="Key ingredients (comma-separated)"
              placeholderTextColor={COLORS.textSecondary}
              value={newIngredients}
              onChangeText={setNewIngredients}
            />
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
              placeholder="How to apply"
              placeholderTextColor={COLORS.textSecondary}
              value={newInstructions}
              onChangeText={setNewInstructions}
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <SecondaryButton
                title="Cancel"
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton title="Save Step" onPress={handleAddStep} style={{ flex: 1 }} />
            </View>
          </Card>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 96, gap: 12 },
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
