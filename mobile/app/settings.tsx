import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../src/api/client';
import { Card, PrimaryButton, SecondaryButton } from '../src/components/UI';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

export default function SettingsScreen() {
  const router = useRouter();
  const { user, refreshSession, updateSessionToken, signOut } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Notification preferences (NOT-1)
  const [amEnabled, setAmEnabled] = useState(false);
  const [amTime, setAmTime] = useState('08:00');
  const [pmEnabled, setPmEnabled] = useState(false);
  const [pmTime, setPmTime] = useState('21:30');
  const [completionNudgeEnabled, setCompletionNudgeEnabled] = useState(false);
  const [weeklySummaryEnabled, setWeeklySummaryEnabled] = useState(false);

  useEffect(() => {
    apiRequest<{
      preferences: {
        amEnabled: boolean;
        amTime: string;
        pmEnabled: boolean;
        pmTime: string;
        completionNudgeEnabled: boolean;
        weeklySummaryEnabled: boolean;
      };
    }>('/notifications/preferences')
      .then((res) => {
        const p = res.preferences;
        setAmEnabled(p.amEnabled);
        setAmTime(p.amTime);
        setPmEnabled(p.pmEnabled);
        setPmTime(p.pmTime);
        setCompletionNudgeEnabled(p.completionNudgeEnabled);
        setWeeklySummaryEnabled(p.weeklySummaryEnabled);
      })
      .catch(() => {});
  }, []);

  async function handleSaveName() {
    if (name.trim().length < 2) {
      Alert.alert('Invalid name', 'Name must be at least 2 characters.');
      return;
    }
    setSavingName(true);
    try {
      await apiRequest('/users/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: name.trim() }),
      });
      await refreshSession();
      Alert.alert('Saved', 'Your account name has been updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update your name.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword() {
    if (!currentPassword || newPassword.length < 8) {
      Alert.alert('Invalid input', 'Enter your current password and a new password (8+ chars).');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await apiRequest<{ message: string; token?: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) {
        await updateSessionToken(res.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Updated', res.message || 'Your password has been changed.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSaveNotifications() {
    setSavingNotifications(true);
    try {
      if ((amEnabled || pmEnabled || completionNudgeEnabled || weeklySummaryEnabled) && Platform.OS !== 'web') {
        const { status } = await Notifications.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Needed', 'Enable notifications in device settings to receive reminders.');
        } else {
          await Notifications.cancelAllScheduledNotificationsAsync();
          const scheduleDaily = async (hhmm: string, title: string, body: string) => {
            const [h, m] = hhmm.split(':').map(Number);
            if (Number.isFinite(h) && Number.isFinite(m)) {
              await Notifications.scheduleNotificationAsync({
                content: { title, body },
                trigger: {
                  type: Notifications.SchedulableTriggerInputTypes.DAILY,
                  hour: h,
                  minute: m,
                },
              });
            }
          };
          if (amEnabled) await scheduleDaily(amTime, 'GwangLab Morning Routine', 'Time for your AM Protect steps!');
          if (pmEnabled) await scheduleDaily(pmTime, 'GwangLab Evening Routine', 'Time for your PM Repair steps!');
        }
      }

      await apiRequest('/notifications/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          amEnabled,
          amTime,
          pmEnabled,
          pmTime,
          completionNudgeEnabled,
          weeklySummaryEnabled,
        }),
      });
      Alert.alert('Saved', 'Notification preferences updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not save reminder preferences.');
    } finally {
      setSavingNotifications(false);
    }
  }

  async function handleExportData() {
    try {
      const data = await apiRequest('/users/export');
      await Share.share({
        title: 'GwangLab Data Export',
        message: JSON.stringify(data, null, 2),
      });
    } catch (err) {
      Alert.alert('Export Error', err instanceof Error ? err.message : 'Could not export data');
    }
  }

  function handleDeleteHistory() {
    Alert.alert(
      'Delete Scan History',
      'This permanently deletes all scan records, metrics, and retained photos.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All Scans',
          style: 'destructive',
          onPress: async () => {
            setDeletingHistory(true);
            try {
              await apiRequest('/scans', { method: 'DELETE' });
              Alert.alert('Deleted', 'All scan history and photos have been removed.');
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not delete scan history.');
            } finally {
              setDeletingHistory(false);
            }
          },
        },
      ]
    );
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete Account Permanently',
      'This permanently deletes your account, profile, scans, photos, routines, and chat history.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await apiRequest('/users/account', { method: 'DELETE' });
              await signOut();
              router.replace('/welcome');
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not delete account.');
            } finally {
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Card style={styles.card}>
        <Text style={styles.heading}>Account Details</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={COLORS.textSecondary}
        />
        <SecondaryButton
          title={savingName ? 'Saving...' : 'Save Name'}
          onPress={handleSaveName}
          disabled={savingName}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Change Password</Text>
        <TextInput
          style={styles.input}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Current password"
          placeholderTextColor={COLORS.textSecondary}
          secureTextEntry
        />
        <TextInput
          style={styles.input}
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="New password (8+ characters)"
          placeholderTextColor={COLORS.textSecondary}
          secureTextEntry
        />
        <SecondaryButton
          title={changingPassword ? 'Updating...' : 'Update Password'}
          onPress={handleChangePassword}
          disabled={changingPassword}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Reminders & Notifications</Text>
        <ToggleRow label="Morning Routine Reminder" value={amEnabled} onChange={setAmEnabled} />
        {amEnabled && (
          <TextInput
            style={styles.input}
            value={amTime}
            onChangeText={setAmTime}
            placeholder="HH:MM (e.g. 08:00)"
          />
        )}
        <ToggleRow label="Evening Routine Reminder" value={pmEnabled} onChange={setPmEnabled} />
        {pmEnabled && (
          <TextInput
            style={styles.input}
            value={pmTime}
            onChangeText={setPmTime}
            placeholder="HH:MM (e.g. 21:30)"
          />
        )}
        <ToggleRow
          label="Daily Completion Nudge"
          value={completionNudgeEnabled}
          onChange={setCompletionNudgeEnabled}
        />
        <ToggleRow
          label="Weekly Progress Summary"
          value={weeklySummaryEnabled}
          onChange={setWeeklySummaryEnabled}
        />
        <PrimaryButton
          title="Save Reminder Preferences"
          onPress={handleSaveNotifications}
          loading={savingNotifications}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Privacy & Data Controls</Text>
        <SecondaryButton title="Export My Data (JSON)" onPress={handleExportData} />
        <SecondaryButton
          title={deletingHistory ? 'Deleting...' : 'Delete All Scan History & Photos'}
          onPress={handleDeleteHistory}
          disabled={deletingHistory || deletingAccount}
          style={{ backgroundColor: COLORS.warningBg }}
        />
        <SecondaryButton
          title={deletingAccount ? 'Deleting...' : 'Delete My Account'}
          onPress={handleDeleteAccount}
          disabled={deletingHistory || deletingAccount}
          style={{ backgroundColor: COLORS.dangerBg }}
          textStyle={{ color: COLORS.danger }}
        />
      </Card>
    </ScrollView>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: COLORS.border, true: COLORS.accent }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 14 },
  card: { gap: 10 },
  heading: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  toggleLabel: { fontFamily: FONTS.bodyMedium, fontSize: 14, color: COLORS.textPrimary },
});
