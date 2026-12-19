export const GWANGLAB_NOTIFICATION_SOURCE = 'gwanglab';
export const GWANGLAB_NOTIFICATION_CHANNEL = 'gwanglab-reminders';

export type NotificationKind =
  | 'morning_routine'
  | 'evening_routine'
  | 'completion_nudge'
  | 'weekly_summary';

export interface NotificationPrefsInput {
  morningEnabled: boolean;
  morningTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  completionNudgeEnabled: boolean;
  weeklySummaryEnabled: boolean;
  weeklySummaryDay?: string;
}

export interface ParsedTime {
  hour: number;
  minute: number;
}

export interface PlannedNotification {
  kind: NotificationKind;
  title: string;
  body: string;
  data: {
    source: typeof GWANGLAB_NOTIFICATION_SOURCE;
    kind: NotificationKind;
  };
  trigger:
    | {
        type: 'daily';
        channelId: string;
        hour: number;
        minute: number;
      }
    | {
        type: 'weekly';
        channelId: string;
        weekday: number; // expo-notifications SDK 52: 1 = Sunday .. 7 = Saturday
        hour: number;
        minute: number;
      };
}

const TIME_HHMM_RE = /^(\d{1,2}):(\d{2})$/;

// Confirmed from expo-notifications SDK 52 Notifications.types.d.ts:
// "Weekdays are specified with a number from 1 through 7, with 1 indicating Sunday."
const WEEKDAY_MAP: Record<string, number> = {
  sunday: 1,
  monday: 2,
  tuesday: 3,
  wednesday: 4,
  thursday: 5,
  friday: 6,
  saturday: 7,
};

export function parseTimeHHMM(raw: string | undefined | null, fallback: ParsedTime): ParsedTime {
  if (typeof raw !== 'string') return fallback;
  const match = TIME_HHMM_RE.exec(raw.trim());
  if (!match) return fallback;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return fallback;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return fallback;
  return { hour, minute };
}

export function resolveWeekday(dayName?: string): number {
  if (!dayName) return 1; // Sunday
  return WEEKDAY_MAP[dayName.trim().toLowerCase()] ?? 1;
}

function computeCompletionNudgeTime(evening: ParsedTime): ParsedTime {
  const evMins = evening.hour * 60 + evening.minute;
  // Default: 60 minutes after evening routine, capped at 23:55; if evening is already >= 23:55,
  // shift 45 minutes earlier so completion_nudge never collides with evening_routine.
  let targetMins = Math.min(23 * 60 + 55, evMins + 60);
  if (targetMins === evMins) {
    targetMins = Math.max(0, evMins - 45);
  }
  return {
    hour: Math.floor(targetMins / 60),
    minute: targetMins % 60,
  };
}

export function buildNotificationPlan(prefs: NotificationPrefsInput): PlannedNotification[] {
  const plan: PlannedNotification[] = [];
  const morning = parseTimeHHMM(prefs.morningTime, { hour: 8, minute: 0 });
  const evening = parseTimeHHMM(prefs.eveningTime, { hour: 21, minute: 30 });

  if (prefs.morningEnabled) {
    plan.push({
      kind: 'morning_routine',
      title: 'GwangLab Morning Routine',
      body: 'Start your morning Protect steps — finish with broad-spectrum SPF 50+.',
      data: { source: GWANGLAB_NOTIFICATION_SOURCE, kind: 'morning_routine' },
      trigger: {
        type: 'daily',
        channelId: GWANGLAB_NOTIFICATION_CHANNEL,
        hour: morning.hour,
        minute: morning.minute,
      },
    });
  }

  if (prefs.eveningEnabled) {
    plan.push({
      kind: 'evening_routine',
      title: 'GwangLab Evening Routine',
      body: 'Wind down with your evening Repair steps for calm overnight hydration.',
      data: { source: GWANGLAB_NOTIFICATION_SOURCE, kind: 'evening_routine' },
      trigger: {
        type: 'daily',
        channelId: GWANGLAB_NOTIFICATION_CHANNEL,
        hour: evening.hour,
        minute: evening.minute,
      },
    });
  }

  if (prefs.completionNudgeEnabled) {
    const nudge = computeCompletionNudgeTime(evening);
    plan.push({
      kind: 'completion_nudge',
      title: 'Daily Routine Check-In',
      body: 'Log any remaining steps today to keep your GwangLab consistency streak going.',
      data: { source: GWANGLAB_NOTIFICATION_SOURCE, kind: 'completion_nudge' },
      trigger: {
        type: 'daily',
        channelId: GWANGLAB_NOTIFICATION_CHANNEL,
        hour: nudge.hour,
        minute: nudge.minute,
      },
    });
  }

  if (prefs.weeklySummaryEnabled) {
    plan.push({
      kind: 'weekly_summary',
      title: 'Weekly Skin Progress Summary',
      body: 'Open GwangLab to review your weekly routine consistency and cosmetic scan trends.',
      data: { source: GWANGLAB_NOTIFICATION_SOURCE, kind: 'weekly_summary' },
      trigger: {
        type: 'weekly',
        channelId: GWANGLAB_NOTIFICATION_CHANNEL,
        weekday: resolveWeekday(prefs.weeklySummaryDay),
        hour: 10,
        minute: 0,
      },
    });
  }

  return plan;
}

