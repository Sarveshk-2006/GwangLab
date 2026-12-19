import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  buildNotificationPlan,
  GWANGLAB_NOTIFICATION_CHANNEL,
  GWANGLAB_NOTIFICATION_SOURCE,
  NotificationKind,
  NotificationPrefsInput,
} from './notificationPlan';

export type { NotificationKind, NotificationPrefsInput, PlannedNotification } from './notificationPlan';
export { buildNotificationPlan, parseTimeHHMM } from './notificationPlan';

let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch {
    // Ignore on unsupported environments
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(GWANGLAB_NOTIFICATION_CHANNEL, {
    name: 'GwangLab Reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#C47791',
  });
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return 'granted';
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function cancelGwangLabNotifications(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    let canceled = 0;
    for (const item of scheduled) {
      const data = item.content?.data as Record<string, unknown> | undefined;
      if (data?.source === GWANGLAB_NOTIFICATION_SOURCE) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
        canceled += 1;
      }
    }
    return canceled;
  } catch {
    return 0;
  }
}

export interface SyncNotificationsResult {
  scheduledCount: number;
  permission: 'granted' | 'denied' | 'unsupported' | 'not_needed';
  kinds: NotificationKind[];
}

export async function syncNotificationSchedules(
  prefs: NotificationPrefsInput
): Promise<SyncNotificationsResult> {
  if (Platform.OS === 'web') {
    return { scheduledCount: 0, permission: 'unsupported', kinds: [] };
  }

  const plan = buildNotificationPlan(prefs);
  if (plan.length === 0) {
    await cancelGwangLabNotifications();
    return { scheduledCount: 0, permission: 'not_needed', kinds: [] };
  }

  const permission = await requestNotificationPermission();
  if (permission !== 'granted') {
    await cancelGwangLabNotifications();
    return { scheduledCount: 0, permission, kinds: [] };
  }

  await ensureAndroidNotificationChannel();
  await cancelGwangLabNotifications();

  for (const item of plan) {
    const trigger: Notifications.NotificationTriggerInput =
      item.trigger.type === 'daily'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            channelId: item.trigger.channelId,
            hour: item.trigger.hour,
            minute: item.trigger.minute,
          }
        : {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            channelId: item.trigger.channelId,
            weekday: item.trigger.weekday,
            hour: item.trigger.hour,
            minute: item.trigger.minute,
          };

    await Notifications.scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        data: item.data,
      },
      trigger,
    });
  }

  return {
    scheduledCount: plan.length,
    permission: 'granted',
    kinds: plan.map((p) => p.kind),
  };
}

