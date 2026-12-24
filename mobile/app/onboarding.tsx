import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../src/api/client';
import { Card, Chip, PrimaryButton, SecondaryButton } from '../src/components/UI';
import { SkinProfileInfo, useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

const AGE_RANGES = ['18–24', '25–34', '35–44', '45+', 'Prefer not to say'];
const SKIN_TYPES = ['Dry', 'Oily', 'Combination', 'Normal', 'Sensitive', 'Not sure'];
const CONCERNS = ['Dehydration', 'T-Zone Shine', 'Redness', 'Pore Texture', 'Dullness', 'Uneven Tone'];
const SENSITIVITIES = ['Fragrance', 'Essential Oils', 'Alcohol', 'AHA/BHA', 'Retinoids', 'Vitamin C', 'Snail Mucin', 'None'];
const GOALS = ['Glass Skin Glow', 'Calm Redness', 'Balance Oil & Hydration', 'Strengthen Barrier', 'Consistent Routine'];
const BUDGETS = ['Budget-friendly', 'Mid-range', 'Flexible'];
const COMPLEXITIES = ['Minimal (3–4 steps)', 'Balanced (4–5 steps)', 'Detailed (5–6 steps)'];

export default function OnboardingScreen() {
  const router = useRouter();
  const { user, skinProfile, setSkinProfile } = useAuth();
  const isEditing = Boolean(skinProfile?.onboardingCompleted);
  const prefilledRef = useRef(false);
  const [step, setStep] = useState(1);
  const totalSteps = 5;

  const [ageRange, setAgeRange] = useState('');
  const [skinType, setSkinType] = useState('');
  const [concerns, setConcerns] = useState<string[]>([]);
  const [sensitivities, setSensitivities] = useState<string[]>([]);
  const [currentRoutine, setCurrentRoutine] = useState('');
  const [goals, setGoals] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [routineComplexity, setRoutineComplexity] = useState('Balanced (4–5 steps)');
  const [cameraConsent, setCameraConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!skinProfile || prefilledRef.current) return;
    prefilledRef.current = true;
    if (skinProfile.ageRange) setAgeRange(skinProfile.ageRange);
    if (skinProfile.skinType) setSkinType(skinProfile.skinType);
    if (skinProfile.concerns?.length) setConcerns(skinProfile.concerns);
    if (skinProfile.sensitivities?.length) {
      setSensitivities(skinProfile.sensitivities);
    } else if (skinProfile.onboardingCompleted) {
      setSensitivities(['None']);
    }
    if (skinProfile.currentRoutine) setCurrentRoutine(skinProfile.currentRoutine);
    if (skinProfile.goals?.length) setGoals(skinProfile.goals);
    if (skinProfile.budget) setBudget(skinProfile.budget);
    if (skinProfile.routineComplexity) setRoutineComplexity(skinProfile.routineComplexity);
  }, [skinProfile]);

  function toggleItem(list: string[], setList: (v: string[]) => void, item: string) {
    if (item === 'None') {
      setList(['None']);
      return;
    }
    const filtered = list.filter((i) => i !== 'None');
    if (filtered.includes(item)) {
      setList(filtered.filter((i) => i !== item));
    } else {
      setList([...filtered, item]);
    }
  }

  async function handleComplete() {
    setError('');
    setLoading(true);
    try {
      const profileRes = await apiRequest<{ skinProfile: SkinProfileInfo }>('/skin-profile', {
        method: 'POST',
        body: JSON.stringify({
          ageRange: ageRange || undefined,
          skinType: skinType || undefined,
          concerns,
          sensitivities: sensitivities.filter((s) => s !== 'None'),
          currentRoutine: currentRoutine.trim() || undefined,
          goals,
          budget: budget || undefined,
          routineComplexity,
          onboardingCompleted: true,
        }),
      });

      await apiRequest('/users/consent', {
        method: 'POST',
        body: JSON.stringify({
          consentType: 'camera_processing',
          granted: cameraConsent,
          version: '1.0',
        }),
      });

      setSkinProfile(profileRes.skinProfile);
      if (isEditing) {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/profile');
        }
      } else {
        router.replace('/(tabs)/home');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setLoading(false);
    }
  }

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
      <View style={styles.progressWrap}>
        <Text style={styles.stepText}>
          Step {step} of {totalSteps}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(step / totalSteps) * 100}%` }]} />
        </View>
      </View>

      {error ? (
        <Card style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </Card>
      ) : null}

      {step === 1 && (
        <Card style={styles.card}>
          <Text style={styles.heading}>
            {isEditing ? 'Update Skin Profile' : `Hello ${user?.name || 'there'}`}
          </Text>
          <Text style={styles.desc}>
            {isEditing
              ? 'Adjust your preferences anytime — routines and product matches update right away.'
              : 'Tell us a little about your skin so we can tailor your insights and routines. Optional questions can be skipped.'}
          </Text>
          <Text style={styles.label}>Age Range (Optional)</Text>
          <View style={styles.chips}>
            {AGE_RANGES.map((a) => (
              <Chip key={a} label={a} selected={ageRange === a} onPress={() => setAgeRange(a)} />
            ))}
          </View>
          <Text style={styles.label}>Skin Type</Text>
          <View style={styles.chips}>
            {SKIN_TYPES.map((t) => (
              <Chip key={t} label={t} selected={skinType === t} onPress={() => setSkinType(t)} />
            ))}
          </View>
        </Card>
      )}

      {step === 2 && (
        <Card style={styles.card}>
          <Text style={styles.heading}>Concerns & Sensitivities</Text>
          <Text style={styles.desc}>
            We strictly exclude any listed sensitivities from generated routines.
          </Text>
          <Text style={styles.label}>Primary Concerns</Text>
          <View style={styles.chips}>
            {CONCERNS.map((c) => (
              <Chip
                key={c}
                label={c}
                selected={concerns.includes(c)}
                onPress={() => toggleItem(concerns, setConcerns, c)}
              />
            ))}
          </View>
          <Text style={styles.label}>Ingredients to Avoid</Text>
          <View style={styles.chips}>
            {SENSITIVITIES.map((s) => (
              <Chip
                key={s}
                label={s}
                selected={sensitivities.includes(s)}
                onPress={() => toggleItem(sensitivities, setSensitivities, s)}
              />
            ))}
          </View>
        </Card>
      )}

      {step === 3 && (
        <Card style={styles.card}>
          <Text style={styles.heading}>Current Routine & Goals</Text>
          <Text style={styles.label}>What do you currently use? (Optional)</Text>
          <TextInput
            style={styles.textarea}
            value={currentRoutine}
            onChangeText={setCurrentRoutine}
            placeholder="e.g., Gentle cleanser, moisturizer, sunscreen"
            placeholderTextColor="#9D8D90"
            editable
            multiline
            cursorColor={COLORS.deepAccent}
            selectionColor={COLORS.blush}
          />
          <Text style={styles.label}>Your K-Beauty Goals</Text>
          <View style={styles.chips}>
            {GOALS.map((g) => (
              <Chip
                key={g}
                label={g}
                selected={goals.includes(g)}
                onPress={() => toggleItem(goals, setGoals, g)}
              />
            ))}
          </View>
        </Card>
      )}

      {step === 4 && (
        <Card style={styles.card}>
          <Text style={styles.heading}>Preferences</Text>
          <Text style={styles.label}>Routine Complexity</Text>
          <View style={styles.chips}>
            {COMPLEXITIES.map((c) => (
              <Chip
                key={c}
                label={c}
                selected={routineComplexity === c}
                onPress={() => setRoutineComplexity(c)}
              />
            ))}
          </View>
          <Text style={styles.label}>Budget Preference (Optional)</Text>
          <View style={styles.chips}>
            {BUDGETS.map((b) => (
              <Chip key={b} label={b} selected={budget === b} onPress={() => setBudget(b)} />
            ))}
          </View>
        </Card>
      )}

      {step === 5 && (
        <Card style={styles.card}>
          <Text style={styles.heading}>Camera & Privacy Consent</Text>
          <Text style={styles.desc}>
            • Skin analysis runs securely on GwangLab&apos;s server.{'\n'}
            • Photos are NOT saved unless you explicitly opt in after each scan.{'\n'}
            • Only your skin profile, scores, and questions (never raw photos) are sent to Google
            Gemini when you use AI features.{'\n'}
            • You can export or delete your data at any time.
          </Text>
          <View style={styles.chips}>
            <Chip
              label="I consent to facial image analysis"
              selected={cameraConsent}
              onPress={() => setCameraConsent(true)}
            />
            <Chip
              label="Skip camera for now"
              selected={!cameraConsent}
              onPress={() => setCameraConsent(false)}
            />
          </View>
        </Card>
      )}

      <View style={styles.navRow}>
        {step > 1 && (
          <SecondaryButton
            title="Back"
            onPress={() => setStep((s) => s - 1)}
            style={{ flex: 1 }}
          />
        )}
        {step < totalSteps ? (
          <>
            {step < 5 && (
              <SecondaryButton
                title="Skip"
                onPress={() => setStep((s) => s + 1)}
                style={{ flex: 1 }}
              />
            )}
            <PrimaryButton
              title="Continue"
              onPress={() => setStep((s) => s + 1)}
              style={{ flex: 1.4 }}
            />
          </>
        ) : (
          <PrimaryButton
            title={isEditing ? 'Save Changes' : 'Finish & Go Home'}
            onPress={handleComplete}
            loading={loading}
            style={{ flex: 1.5 }}
          />
        )}
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 16 },
  progressWrap: { gap: 6 },
  stepText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  track: { height: 6, borderRadius: 3, backgroundColor: COLORS.beige, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: COLORS.deepAccent },
  card: { gap: 12 },
  heading: { fontFamily: FONTS.heading, fontSize: 24, color: COLORS.textPrimary },
  desc: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
  label: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textarea: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    padding: 12,
    minHeight: 80,
    fontFamily: FONTS.body,
    color: COLORS.textPrimary,
    textAlignVertical: 'top',
  },
  navRow: { flexDirection: 'row', gap: 10 },
  errorBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  errorText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
});
