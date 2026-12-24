import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest, isNetworkUnavailableError } from '../../src/api/client';
import {
  Card,
  Chip,
  ErrorState,
  LoadingState,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/UI';
import { UserAvatar } from '../../src/components/UserAvatar';
import { SkinProfileInfo, UserInfo, useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';
import { MotionCardReveal } from '../../src/components/Motion';
import { triggerSelectionHaptic, triggerSuccessHaptic, triggerWarningHaptic } from '../../src/utils/haptics';
import { normalizePickerAvatarDataUrl } from '../../src/utils/avatar';
import { getLocalDateKey } from '../../src/utils/dateKey';
import {
  addShelfItem,
  formatShelfItems,
  getSkinTypeSafetyHint,
  parseShelfItems,
  removeShelfItem,
} from '../../src/utils/profileShelf';

const SKIN_TYPES = ['Dry', 'Oily', 'Combination', 'Normal', 'Sensitive', 'Not sure'];
const SENSITIVITIES = [
  'Fragrance',
  'Essential Oils',
  'Alcohol',
  'AHA/BHA',
  'Retinoids',
  'Vitamin C',
  'Snail Mucin',
  'None',
];

interface ProfileApiResponse {
  skinProfile: SkinProfileInfo | null;
  planSummary?: {
    pacing: 'gentle' | 'balanced' | 'progressive';
    checkInCadence: 'daily' | 'every_other_day' | 'weekly';
    maxAmSteps: number;
    maxPmSteps: number;
    introductionCadence: string;
    checkInLabel: string;
  };
  detectedCurrentActives?: string[];
  skinTypeNotes?: string[];
  activeConflicts?: string[];
  nextCheckInDate?: string;
}

interface ActiveRoutineLite {
  _id: string;
  period: 'AM' | 'PM';
  isActive: boolean;
  steps: Array<{ order: number; title: string; category: string }>;
}

interface CheckInItemLite {
  _id: string;
  dateKey: string;
  skinFeel: string;
  recommendation: string;
  explanation?: string;
}

interface AdjustmentItemLite {
  _id: string;
  summary: string;
  reason: string;
  status: 'pending' | 'accepted' | 'dismissed';
  trigger: string;
  createdAt?: string;
}

type ProfileTabKey = 'overview' | 'shelf' | 'plan' | 'activity';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, skinProfile, updateUser, setSkinProfile, signOut } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [connectionIssue, setConnectionIssue] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const hasLoadedOnceRef = useRef(Boolean(skinProfile));
  const skinProfileRef = useRef(skinProfile);
  skinProfileRef.current = skinProfile;
  const loadInFlightRef = useRef<Promise<void> | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTabKey>('overview');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [savingSection, setSavingSection] = useState<'safety' | 'shelf' | 'plan' | 'resync' | null>(
    null
  );
  const [toastMsg, setToastMsg] = useState('');
  const [saveError, setSaveError] = useState('');

  // Editable profile state
  const [skinType, setSkinType] = useState(skinProfile?.skinType || '');
  const [sensitivities, setSensitivities] = useState<string[]>(
    skinProfile?.sensitivities?.length ? skinProfile.sensitivities : []
  );
  const [shelfItems, setShelfItems] = useState<string[]>(
    parseShelfItems(skinProfile?.currentRoutine)
  );
  const [newShelfInput, setNewShelfInput] = useState('');
  const [pacing, setPacing] = useState<'gentle' | 'balanced' | 'progressive'>(
    skinProfile?.planManagement?.pacing || 'balanced'
  );
  const [checkInCadence, setCheckInCadence] = useState<'daily' | 'every_other_day' | 'weekly'>(
    skinProfile?.planManagement?.checkInCadence || 'daily'
  );
  const [maxAmSteps, setMaxAmSteps] = useState<number>(
    skinProfile?.planManagement?.maxAmSteps || 4
  );
  const [maxPmSteps, setMaxPmSteps] = useState<number>(
    skinProfile?.planManagement?.maxPmSteps || 4
  );

  // Synced server intelligence
  const [detectedActives, setDetectedActives] = useState<string[]>([]);
  const [activeConflicts, setActiveConflicts] = useState<string[]>([]);
  const [nextCheckInDate, setNextCheckInDate] = useState<string>('');
  const [dueNow, setDueNow] = useState(false);
  const [activeRoutines, setActiveRoutines] = useState<ActiveRoutineLite[]>([]);
  const [recentCheckIns, setRecentCheckIns] = useState<CheckInItemLite[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentItemLite[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [scanCount, setScanCount] = useState(0);

  const applyServerState = useCallback((res: ProfileApiResponse) => {
    if (res.skinProfile) {
      setSkinProfile(res.skinProfile);
      setSkinType(res.skinProfile.skinType || '');
      setSensitivities(
        res.skinProfile.sensitivities?.length
          ? res.skinProfile.sensitivities
          : res.skinProfile.onboardingCompleted
          ? ['None']
          : []
      );
      setShelfItems(parseShelfItems(res.skinProfile.currentRoutine));
      if (res.skinProfile.planManagement?.pacing) {
        setPacing(res.skinProfile.planManagement.pacing);
      } else if (res.planSummary?.pacing) {
        setPacing(res.planSummary.pacing);
      }
      if (res.skinProfile.planManagement?.checkInCadence) {
        setCheckInCadence(res.skinProfile.planManagement.checkInCadence);
      } else if (res.planSummary?.checkInCadence) {
        setCheckInCadence(res.planSummary.checkInCadence);
      }
      if (res.skinProfile.planManagement?.maxAmSteps) {
        setMaxAmSteps(res.skinProfile.planManagement.maxAmSteps);
      } else if (res.planSummary?.maxAmSteps) {
        setMaxAmSteps(res.planSummary.maxAmSteps);
      }
      if (res.skinProfile.planManagement?.maxPmSteps) {
        setMaxPmSteps(res.skinProfile.planManagement.maxPmSteps);
      } else if (res.planSummary?.maxPmSteps) {
        setMaxPmSteps(res.planSummary.maxPmSteps);
      }
    }
    setDetectedActives(res.detectedCurrentActives || []);
    setActiveConflicts(res.activeConflicts || []);
    if (res.nextCheckInDate) setNextCheckInDate(res.nextCheckInDate);
  }, [setSkinProfile]);

  const loadAll = useCallback(
    async (opts?: { manual?: boolean }) => {
      if (loadInFlightRef.current) {
        return loadInFlightRef.current;
      }
      if (opts?.manual) {
        setRetrying(true);
      }
      setLoadError('');

      const task = (async () => {
        try {
          const todayKey = getLocalDateKey();
          const [profRes, routRes, checkRes, scanRes] = await Promise.allSettled([
            apiRequest<ProfileApiResponse>('/skin-profile'),
            apiRequest<{ routines: ActiveRoutineLite[] }>('/routines'),
            apiRequest<{
              dueNow: boolean;
              nextCheckInDate: string;
              pendingCount?: number;
              checkIns?: CheckInItemLite[];
              adjustments?: AdjustmentItemLite[];
            }>(`/check-ins?todayDateKey=${todayKey}`),
            apiRequest<{ scans: Array<{ _id: string }> }>('/scans?limit=20'),
          ]);

          let anySuccess = false;
          let networkFailed = false;
          let firstFatalError: unknown = null;

          if (profRes.status === 'fulfilled') {
            applyServerState(profRes.value);
            anySuccess = true;
          } else {
            if (isNetworkUnavailableError(profRes.reason)) networkFailed = true;
            else firstFatalError = profRes.reason;
          }

          if (routRes.status === 'fulfilled') {
            setActiveRoutines((routRes.value.routines || []).filter((r) => r.isActive));
            anySuccess = true;
          } else if (isNetworkUnavailableError(routRes.reason)) {
            networkFailed = true;
          }

          if (checkRes.status === 'fulfilled') {
            setDueNow(checkRes.value.dueNow);
            setNextCheckInDate(checkRes.value.nextCheckInDate);
            setPendingCount(checkRes.value.pendingCount || 0);
            setRecentCheckIns(checkRes.value.checkIns || []);
            setAdjustments(checkRes.value.adjustments || []);
            anySuccess = true;
          } else if (isNetworkUnavailableError(checkRes.reason)) {
            networkFailed = true;
          }

          if (scanRes.status === 'fulfilled') {
            setScanCount((scanRes.value.scans || []).length);
            anySuccess = true;
          } else if (isNetworkUnavailableError(scanRes.reason)) {
            networkFailed = true;
          }

          if (anySuccess) {
            hasLoadedOnceRef.current = true;
            setConnectionIssue(
              networkFailed
                ? 'Some sections could not refresh right now. Showing your latest saved state.'
                : null
            );
          } else if (networkFailed) {
            const msg =
              'Cannot reach GwangLab backend on port 5000. Verify the server is running and tap Retry Connection.';
            if (hasLoadedOnceRef.current || skinProfileRef.current) {
              setConnectionIssue(msg);
            } else {
              setLoadError(msg);
            }
          } else if (firstFatalError) {
            const msg =
              firstFatalError instanceof Error
                ? firstFatalError.message
                : 'Could not load profile settings';
            if (hasLoadedOnceRef.current || skinProfileRef.current) {
              setConnectionIssue(msg);
            } else {
              setLoadError(msg);
            }
          }
        } finally {
          setLoading(false);
          setRetrying(false);
          loadInFlightRef.current = null;
        }
      })();

      loadInFlightRef.current = task;
      return task;
    },
    [applyServerState]
  );

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  function showToast(msg: string) {
    setSaveError('');
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }

  function toggleSensitivity(item: string) {
    if (item === 'None') {
      setSensitivities(['None']);
      return;
    }
    const filtered = sensitivities.filter((s) => s !== 'None');
    setSensitivities(
      filtered.includes(item) ? filtered.filter((s) => s !== item) : [...filtered, item]
    );
  }

  async function saveProfilePatch(
    section: 'safety' | 'shelf' | 'plan' | 'resync',
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setSavingSection(section);
    setSaveError('');
    try {
      const res = await apiRequest<ProfileApiResponse>('/skin-profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      applyServerState(res);
      triggerSuccessHaptic();
      showToast(successMsg);
    } catch (err) {
      triggerWarningHaptic();
      setSaveError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSavingSection(null);
    }
  }

  async function handleAddShelf() {
    if (!newShelfInput.trim()) return;
    const next = addShelfItem(shelfItems, newShelfInput);
    setShelfItems(next);
    setNewShelfInput('');
    await saveProfilePatch(
      'shelf',
      { currentRoutine: formatShelfItems(next) },
      'Shelf updated & active routine conflicts re-checked.'
    );
  }

  async function handleRemoveShelf(item: string) {
    const next = removeShelfItem(shelfItems, item);
    setShelfItems(next);
    await saveProfilePatch(
      'shelf',
      { currentRoutine: formatShelfItems(next) },
      'Removed from shelf & active plan synced.'
    );
  }

  async function handlePromoteStep(title: string) {
    const next = addShelfItem(shelfItems, title);
    if (next.length === shelfItems.length) return;
    setShelfItems(next);
    await saveProfilePatch(
      'shelf',
      { currentRoutine: formatShelfItems(next) },
      `"${title}" promoted to your Current Routine shelf.`
    );
  }

  function confirmResync() {
    Alert.alert(
      'Re-Sync Active Plan?',
      'This re-evaluates safety rules, active-ingredient conflicts, and your next check-in date using your saved profile. All past routine logs and scan history remain intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Re-Sync',
          onPress: () =>
            saveProfilePatch(
              'resync',
              {
                skinType: skinType || undefined,
                sensitivities: sensitivities.filter((s) => s !== 'None'),
                currentRoutine: formatShelfItems(shelfItems),
                planManagement: { pacing, checkInCadence, maxAmSteps, maxPmSteps },
              },
              'Active plan safety rules & schedule re-synced.'
            ),
        },
      ]
    );
  }

  async function handleLogout() {
    await signOut();
    router.replace('/welcome');
  }

  async function handlePickAvatar() {
    setSaveError('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setSaveError('Photo library permission is required to choose a profile picture.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      setAvatarBusy(true);

      let candidateBase64 = asset.base64 || null;
      let candidateMime = asset.mimeType || 'image/jpeg';

      // Resize/compress to crisp 256x256 JPEG so uploads stay lightweight and durable
      try {
        const manipulated = await ImageManipulator.manipulateAsync(
          asset.uri,
          [{ resize: { width: 256, height: 256 } }],
          {
            compress: 0.78,
            format: ImageManipulator.SaveFormat.JPEG,
            base64: true,
          }
        );
        if (manipulated.base64) {
          candidateBase64 = manipulated.base64;
          // Preserve real MIME via data URL / magic-byte sniffing inside normalizePickerAvatarDataUrl
          candidateMime = manipulated.base64.startsWith('data:')
            ? candidateMime
            : 'image/jpeg';
        }
      } catch {
        // Fall back to original picked base64 if platform manipulator is unavailable
      }

      // On Web, if asset.base64 wasn't returned for a blob:/data: URI, read bytes cleanly
      if (!candidateBase64 && Platform.OS === 'web' && asset.uri) {
        try {
          const blob = await (await fetch(asset.uri)).blob();
          candidateMime = blob.type || candidateMime;
          candidateBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(new Error('Could not read selected image file.'));
            reader.readAsDataURL(blob);
          });
        } catch {
          // Handled cleanly by normalizePickerAvatarDataUrl error message below
        }
      }

      const validated = normalizePickerAvatarDataUrl({
        base64: candidateBase64,
        mimeType: candidateMime,
      });
      if (!validated.ok || !validated.dataUrl) {
        triggerWarningHaptic();
        setSaveError(validated.error || 'Could not process the selected photo.');
        return;
      }

      const res = await apiRequest<{ user: UserInfo }>('/users/avatar', {
        method: 'PUT',
        body: JSON.stringify({ avatarDataUrl: validated.dataUrl }),
      });

      if (res.user) {
        updateUser(res.user);
      }
      triggerSuccessHaptic();
      showToast('Profile picture saved across all sessions.');
    } catch (err) {
      triggerWarningHaptic();
      setSaveError(
        err instanceof Error ? err.message : 'Could not upload profile photo. Please try again.'
      );
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setSaveError('');
    setAvatarBusy(true);
    try {
      const res = await apiRequest<{ user: UserInfo }>('/users/avatar', {
        method: 'DELETE',
      });
      if (res.user) {
        updateUser(res.user);
      }
      triggerSelectionHaptic();
      showToast('Profile picture removed.');
    } catch (err) {
      triggerWarningHaptic();
      setSaveError(
        err instanceof Error ? err.message : 'Could not remove profile photo right now.'
      );
    } finally {
      setAvatarBusy(false);
    }
  }

  const promotableSteps = activeRoutines
    .flatMap((r) => r.steps.map((s) => ({ period: r.period, title: s.title })))
    .filter((s) => !shelfItems.some((item) => item.toLowerCase() === s.title.toLowerCase()))
    .slice(0, 6);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.background }}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        {loading ? (
          <LoadingState message="Loading your skincare control center..." />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void loadAll({ manual: true })} />
        ) : (
          <>
            {connectionIssue ? (
              <MotionCardReveal distance={6} duration={180}>
                <View style={styles.offlineBanner}>
                  <Ionicons name="cloud-offline-outline" size={18} color={COLORS.warning} />
                  <Text style={styles.offlineText}>{connectionIssue}</Text>
                  <Pressable
                    onPress={() => {
                      triggerSelectionHaptic();
                      void loadAll({ manual: true });
                    }}
                    disabled={retrying}
                    style={styles.retryPill}
                    accessibilityRole="button"
                    accessibilityLabel="Retry backend connection"
                  >
                    <Text style={styles.retryPillText}>
                      {retrying ? 'Retrying...' : 'Retry'}
                    </Text>
                  </Pressable>
                </View>
              </MotionCardReveal>
            ) : null}

            {/* Saved / Error Feedback Banner */}
            {toastMsg ? (
              <MotionCardReveal distance={6} duration={180}>
                <View style={styles.toastBox}>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.successText} />
                  <Text style={styles.toastText}>{toastMsg}</Text>
                </View>
              </MotionCardReveal>
            ) : null}
            {saveError ? (
              <View style={styles.errBanner}>
                <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
                <Text style={styles.errBannerText}>{saveError}</Text>
              </View>
            ) : null}

            {/* 1. Header & Skin Summary Card */}
            <Card style={styles.profileCard}>
              <View style={styles.identityRow}>
                <Pressable
                  onPress={handlePickAvatar}
                  disabled={avatarBusy}
                  accessibilityRole="button"
                  accessibilityLabel={user?.avatarDataUrl ? 'Change profile photo' : 'Upload profile photo'}
                  style={styles.avatarPressable}
                >
                  <UserAvatar
                    uri={user?.avatarDataUrl}
                    name={user?.name}
                    size={72}
                    busy={avatarBusy}
                  />
                  <View style={styles.cameraBadge}>
                    <Ionicons name="camera" size={13} color="#FFFFFF" />
                  </View>
                </Pressable>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name}>{user?.name || 'GwangLab User'}</Text>
                  <Text style={styles.email}>{user?.email}</Text>
                  <View style={styles.avatarActionsRow}>
                    <Pressable
                      onPress={handlePickAvatar}
                      disabled={avatarBusy}
                      style={styles.avatarActionBtn}
                    >
                      <Text style={styles.avatarActionText}>
                        {avatarBusy
                          ? 'Saving...'
                          : user?.avatarDataUrl
                          ? 'Change Photo'
                          : 'Upload Photo'}
                      </Text>
                    </Pressable>
                    {user?.avatarDataUrl ? (
                      <Pressable
                        onPress={handleRemoveAvatar}
                        disabled={avatarBusy}
                        style={styles.avatarRemoveBtn}
                      >
                        <Text style={styles.avatarRemoveText}>Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>

              <View style={styles.badgeRow}>
                <View style={styles.summaryPill}>
                  <Text style={styles.summaryPillText}>{skinType || 'Skin type unset'}</Text>
                </View>
                <View style={styles.summaryPill}>
                  <Text style={styles.summaryPillText}>{pacing} pacing</Text>
                </View>
                <View style={[styles.summaryPill, dueNow && styles.summaryPillDue]}>
                  <Text style={styles.summaryPillText}>
                    {dueNow ? 'Check-in due' : `Next: ${nextCheckInDate || 'Scheduled'}`}
                  </Text>
                </View>
              </View>

              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Start Scan"
                  onPress={() => router.push('/(tabs)/scan')}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  title="Edit Basics"
                  onPress={() => router.push('/onboarding')}
                  style={{ flex: 1, backgroundColor: COLORS.ivory }}
                />
              </View>
            </Card>

            {/* Interactive Profile Sub-Tabs */}
            <View style={styles.tabBar} accessibilityRole="tablist">
              {(
                [
                  ['overview', 'Overview', 'person-outline'],
                  ['shelf', `Shelf (${shelfItems.length})`, 'layers-outline'],
                  ['plan', 'Plan', 'calendar-outline'],
                  [
                    'activity',
                    pendingCount > 0 ? `Activity (${pendingCount})` : 'Activity',
                    'pulse-outline',
                  ],
                ] as const
              ).map(([key, label, icon]) => {
                const selected = activeTab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setActiveTab(key);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    style={[styles.tabBtn, selected && styles.tabBtnActive]}
                  >
                    <Ionicons
                      name={icon}
                      size={14}
                      color={selected ? COLORS.deepAccent : COLORS.textSecondary}
                    />
                    <Text
                      style={[styles.tabBtnText, selected && styles.tabBtnTextActive]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' ? (
              <MotionCardReveal distance={8} duration={200} style={{ gap: 14 }}>
                <View style={styles.statsRow}>
                  <Pressable
                    onPress={() => router.push('/scan-history')}
                    style={styles.statTile}
                  >
                    <Text style={styles.statValue}>{scanCount}</Text>
                    <Text style={styles.statLabel}>Scans</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      triggerSelectionHaptic();
                      setActiveTab('shelf');
                    }}
                    style={styles.statTile}
                  >
                    <Text style={styles.statValue}>{shelfItems.length}</Text>
                    <Text style={styles.statLabel}>Shelf Items</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push('/check-in')}
                    style={[styles.statTile, pendingCount > 0 && styles.statTileAlert]}
                  >
                    <Text style={styles.statValue}>{pendingCount}</Text>
                    <Text style={styles.statLabel}>Updates</Text>
                  </Pressable>
                </View>

                <View style={styles.quickStrip}>
                  {(
                    [
                      ['Check-In', '/check-in', 'checkbox-outline'],
                      ['Routine', '/(tabs)/routine', 'sparkles-outline'],
                      ['Progress', '/(tabs)/progress', 'stats-chart-outline'],
                      ['Products', '/products', 'bag-outline'],
                    ] as const
                  ).map(([label, path, icon]) => (
                    <Pressable
                      key={label}
                      onPress={() => {
                        triggerSelectionHaptic();
                        router.push(path as never);
                      }}
                      style={styles.quickPill}
                    >
                      <Ionicons name={icon} size={14} color={COLORS.deepAccent} />
                      <Text style={styles.quickPillText}>{label}</Text>
                    </Pressable>
                  ))}
                </View>

                <Card style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Skin Type & Safety Rules</Text>
                  <Text style={styles.sectionSub}>
                    Changes automatically update routine filtering, ingredient fits, and sensitivity checks across the app.
                  </Text>
                  <Text style={styles.fieldLabel}>Skin Type</Text>
                  <View style={styles.chips}>
                    {SKIN_TYPES.map((t) => (
                      <Chip
                        key={t}
                        label={t}
                        selected={skinType === t}
                        onPress={() => setSkinType(t)}
                      />
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>Ingredients to Avoid</Text>
                  <View style={styles.chips}>
                    {SENSITIVITIES.map((s) => (
                      <Chip
                        key={s}
                        label={s}
                        selected={sensitivities.includes(s)}
                        onPress={() => toggleSensitivity(s)}
                      />
                    ))}
                  </View>

                  <View style={styles.hintBox}>
                    <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.successText} />
                    <Text style={styles.hintText}>{getSkinTypeSafetyHint(skinType)}</Text>
                  </View>

                  <SecondaryButton
                    title={savingSection === 'safety' ? 'Saving...' : 'Save Safety Rules'}
                    onPress={() =>
                      saveProfilePatch(
                        'safety',
                        {
                          skinType: skinType || undefined,
                          sensitivities: sensitivities.filter((s) => s !== 'None'),
                        },
                        'Skin type & safety rules updated across active routines.'
                      )
                    }
                    disabled={savingSection !== null}
                  />
                </Card>
              </MotionCardReveal>
            ) : null}

            {/* TAB 2: SHELF */}
            {activeTab === 'shelf' ? (
              <MotionCardReveal distance={8} duration={200} style={{ gap: 14 }}>
                <Card style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Current Routine Shelf</Text>
                  <Text style={styles.sectionSub}>
                    Track products and actives you already use so GwangLab prevents harsh stacking clashes across routines, Ingredients, and Curated Products.
                  </Text>

                  <View style={styles.addRow}>
                    <TextInput
                      style={styles.input}
                      value={newShelfInput}
                      onChangeText={setNewShelfInput}
                      placeholder="Add product or active (e.g., Retinol 0.3%)"
                      placeholderTextColor="#9D8D90"
                      returnKeyType="done"
                      onSubmitEditing={handleAddShelf}
                      cursorColor={COLORS.deepAccent}
                      selectionColor={COLORS.blush}
                    />
                    <SecondaryButton
                      title="Add"
                      onPress={handleAddShelf}
                      disabled={savingSection !== null || !newShelfInput.trim()}
                      style={{ paddingHorizontal: 16, minHeight: 46 }}
                    />
                  </View>

                  {shelfItems.length > 0 ? (
                    <View style={styles.shelfList}>
                      {shelfItems.map((item) => (
                        <Pressable
                          key={item}
                          onPress={() => handleRemoveShelf(item)}
                          accessibilityLabel={`Remove ${item} from shelf`}
                          style={styles.shelfChip}
                        >
                          <Text style={styles.shelfChipText}>{item}</Text>
                          <Ionicons name="close-circle" size={16} color={COLORS.deepAccent} />
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.emptyNote}>
                      No shelf products listed yet. Add items above or promote a tolerated step below.
                    </Text>
                  )}

                  {detectedActives.length > 0 ? (
                    <Text style={styles.detectedText}>
                      Detected active families: {detectedActives.map((a) => a.replace(/_/g, ' ')).join(', ')}
                    </Text>
                  ) : null}

                  {activeConflicts.length > 0 ? (
                    <View style={styles.conflictBox}>
                      <Text style={styles.conflictTitle}>Active Routine Conflict Alert</Text>
                      {activeConflicts.slice(0, 3).map((c, idx) => (
                        <Text key={idx} style={styles.conflictText}>
                          • {c}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {promotableSteps.length > 0 ? (
                    <View style={styles.promoteWrap}>
                      <Text style={styles.fieldLabel}>Promote tolerated step from active plan:</Text>
                      <View style={styles.chips}>
                        {promotableSteps.map((s) => (
                          <Chip
                            key={`${s.period}-${s.title}`}
                            label={`+ ${s.title}`}
                            onPress={() => handlePromoteStep(s.title)}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                </Card>

                <View style={styles.actionRow}>
                  <SecondaryButton
                    title="Browse Ingredients"
                    onPress={() => router.push('/ingredients')}
                    style={{ flex: 1, backgroundColor: COLORS.ivory }}
                  />
                  <SecondaryButton
                    title="Curated Products"
                    onPress={() => router.push('/products')}
                    style={{ flex: 1, backgroundColor: COLORS.blushSoft }}
                  />
                </View>
              </MotionCardReveal>
            ) : null}

            {/* TAB 3: PLAN */}
            {activeTab === 'plan' ? (
              <MotionCardReveal distance={8} duration={200} style={{ gap: 14 }}>
                <Card style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Plan Management & Cadence</Text>
                  <Text style={styles.sectionSub}>
                    Adjusting pacing or cadence reflows your next check-in ({nextCheckInDate || 'upcoming'}) without deleting past logs.
                  </Text>

                  <Text style={styles.fieldLabel}>Introduction Pacing</Text>
                  <View style={styles.chips}>
                    {(['gentle', 'balanced', 'progressive'] as const).map((opt) => (
                      <Chip
                        key={opt}
                        label={opt.charAt(0).toUpperCase() + opt.slice(1)}
                        selected={pacing === opt}
                        onPress={() => setPacing(opt)}
                      />
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>Check-In Cadence</Text>
                  <View style={styles.chips}>
                    {(
                      [
                        ['daily', 'Daily'],
                        ['every_other_day', 'Every 2 Days'],
                        ['weekly', 'Weekly'],
                      ] as const
                    ).map(([val, label]) => (
                      <Chip
                        key={val}
                        label={label}
                        selected={checkInCadence === val}
                        onPress={() => setCheckInCadence(val)}
                      />
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>Max Daily Steps (AM / PM)</Text>
                  <View style={styles.chips}>
                    {[3, 4, 5, 6].map((n) => (
                      <Chip
                        key={`am-${n}`}
                        label={`AM ${n}`}
                        selected={maxAmSteps === n}
                        onPress={() => setMaxAmSteps(n)}
                      />
                    ))}
                  </View>
                  <View style={styles.chips}>
                    {[3, 4, 5, 6].map((n) => (
                      <Chip
                        key={`pm-${n}`}
                        label={`PM ${n}`}
                        selected={maxPmSteps === n}
                        onPress={() => setMaxPmSteps(n)}
                      />
                    ))}
                  </View>

                  <PrimaryButton
                    title={savingSection === 'plan' ? 'Saving...' : 'Save Plan Preferences'}
                    onPress={() =>
                      saveProfilePatch(
                        'plan',
                        {
                          planManagement: { pacing, checkInCadence, maxAmSteps, maxPmSteps },
                        },
                        'Plan cadence saved & upcoming check-in reflowed.'
                      )
                    }
                    disabled={savingSection !== null}
                  />
                </Card>

                <View style={styles.actionRow}>
                  <SecondaryButton
                    title="Reminders & Alerts"
                    onPress={() => router.push('/settings')}
                    style={{ flex: 1, backgroundColor: COLORS.ivory }}
                  />
                  <SecondaryButton
                    title="Re-Sync Plan"
                    onPress={confirmResync}
                    disabled={savingSection !== null}
                    style={{ flex: 1 }}
                  />
                </View>
              </MotionCardReveal>
            ) : null}

            {/* TAB 4: ACTIVITY */}
            {activeTab === 'activity' ? (
              <MotionCardReveal distance={8} duration={200} style={{ gap: 14 }}>
                <Card style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Recent Check-Ins & Plan Adjustments</Text>
                  {adjustments.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {adjustments.slice(0, 5).map((adj) => (
                        <View key={adj._id} style={styles.activityItem}>
                          <View style={styles.activityTop}>
                            <Text style={styles.activityTitle}>{adj.summary}</Text>
                            <Text style={styles.activityBadge}>{adj.status}</Text>
                          </View>
                          <Text style={styles.activitySub}>{adj.reason}</Text>
                        </View>
                      ))}
                    </View>
                  ) : recentCheckIns.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {recentCheckIns.slice(0, 4).map((c) => (
                        <View key={c._id} style={styles.activityItem}>
                          <View style={styles.activityTop}>
                            <Text style={styles.activityTitle}>
                              {c.dateKey} · Feeling {c.skinFeel}
                            </Text>
                            <Text style={styles.activityBadge}>{c.recommendation.replace(/_/g, ' ')}</Text>
                          </View>
                          {c.explanation ? <Text style={styles.activitySub}>{c.explanation}</Text> : null}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.emptyNote}>
                      No check-ins or routine adjustments yet. Complete your first check-in to start tracking adaptations.
                    </Text>
                  )}

                  <PrimaryButton
                    title={dueNow ? 'Start Check-In Now' : 'Open Check-In & Review'}
                    onPress={() => router.push('/check-in')}
                  />
                </Card>

                <Card style={styles.menuCard}>
                  <MenuRow
                    icon="time-outline"
                    label="Scan History & Reports"
                    onPress={() => router.push('/scan-history')}
                  />
                  <MenuRow
                    icon="leaf-outline"
                    label="K-Beauty Ingredient Library"
                    onPress={() => router.push('/ingredients')}
                  />
                  <MenuRow
                    icon="bag-outline"
                    label="Curated Products & Wishlist"
                    onPress={() => router.push('/products')}
                  />
                  <MenuRow
                    icon="notifications-outline"
                    label="Reminders, Export & Privacy"
                    onPress={() => router.push('/settings')}
                  />
                  <MenuRow
                    icon="document-text-outline"
                    label="About, Terms & Privacy Policy"
                    onPress={() => router.push('/legal')}
                    isLast
                  />
                </Card>

                <View style={styles.actionRow}>
                  <SecondaryButton
                    title="Re-Sync Plan"
                    onPress={confirmResync}
                    disabled={savingSection !== null}
                    style={{ flex: 1 }}
                  />
                  <SecondaryButton
                    title="Log Out"
                    onPress={handleLogout}
                    style={{ flex: 1, backgroundColor: COLORS.beige }}
                  />
                </View>
              </MotionCardReveal>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  isLast,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        isLast && { borderBottomWidth: 0 },
        pressed && { opacity: 0.75 },
      ]}
    >
      <Ionicons name={icon} size={20} color={COLORS.deepAccent} />
      <Text style={styles.menuLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
    paddingBottom: 38,
    gap: 14,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF5ED',
    borderColor: COLORS.success,
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 10,
  },
  toastText: { flex: 1, fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.successText },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 10,
  },
  errBannerText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12.5, color: COLORS.danger },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warning,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offlineText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 12, lineHeight: 17, color: '#7C4D25' },
  retryPill: {
    backgroundColor: COLORS.ivory,
    borderColor: COLORS.warning,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  retryPillText: { fontFamily: FONTS.bodySemi, fontSize: 11.5, color: '#7C4D25' },
  profileCard: { backgroundColor: COLORS.blush, borderColor: '#E8C5CF', gap: 12 },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarPressable: { position: 'relative' },
  cameraBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.deepAccent,
    borderWidth: 2,
    borderColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  avatarActionBtn: {
    backgroundColor: COLORS.ivory,
    borderColor: COLORS.accent,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  avatarActionText: { fontFamily: FONTS.bodySemi, fontSize: 11.5, color: COLORS.deepAccent },
  avatarRemoveBtn: {
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  avatarRemoveText: { fontFamily: FONTS.bodyMedium, fontSize: 11.5, color: COLORS.textSecondary },
  name: { fontFamily: FONTS.heading, fontSize: 21, color: COLORS.textPrimary },
  email: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textSecondary },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryPill: {
    backgroundColor: COLORS.ivory,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#E8C5CF',
  },
  summaryPillDue: {
    borderColor: COLORS.deepAccent,
    backgroundColor: COLORS.blushSoft,
  },
  summaryPillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.textPrimary,
    textTransform: 'capitalize',
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: RADII.pill,
  },
  tabBtnActive: {
    backgroundColor: COLORS.blush,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  tabBtnText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  tabBtnTextActive: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.deepAccent,
  },
  statsRow: { flexDirection: 'row', gap: 10 },
  statTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  statTileAlert: {
    borderColor: COLORS.warning,
    backgroundColor: COLORS.warningBg,
  },
  statValue: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.deepAccent },
  statLabel: { fontFamily: FONTS.bodyMedium, fontSize: 11.5, color: COLORS.textSecondary },
  quickStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickPillText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.textPrimary },
  activityItem: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    padding: 10,
    gap: 3,
  },
  activityTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  activityTitle: {
    flex: 1,
    fontFamily: FONTS.bodySemi,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    textTransform: 'capitalize',
  },
  activityBadge: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.deepAccent,
    backgroundColor: COLORS.blushSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    textTransform: 'capitalize',
  },
  activitySub: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  sectionCard: { gap: 10 },
  sectionTitle: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  sectionSub: { fontFamily: FONTS.body, fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 },
  fieldLabel: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#EFF5ED',
    borderColor: COLORS.success,
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 10,
  },
  hintText: { flex: 1, fontFamily: FONTS.body, fontSize: 12, color: COLORS.successText, lineHeight: 17 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  shelfList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shelfChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.blushSoft,
    borderColor: '#E5B8C6',
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  shelfChipText: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.textPrimary },
  emptyNote: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  detectedText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
  conflictBox: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warning,
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 10,
    gap: 3,
  },
  conflictTitle: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: COLORS.warning },
  conflictText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textPrimary, lineHeight: 17 },
  promoteWrap: { gap: 6, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10 },
  menuCard: { paddingVertical: 4, paddingHorizontal: 14 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuLabel: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 14.5, color: COLORS.textPrimary },
});
