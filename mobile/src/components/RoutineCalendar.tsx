import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import { getLocalDateKey } from '../utils/dateKey';
import { Card } from './UI';

export interface CalendarRoutineLog {
  _id?: string;
  routineId: string;
  period?: 'AM' | 'PM';
  dateKey: string;
  completedSteps: number[];
  totalSteps?: number;
  completedAll?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function RoutineCalendar({
  logs,
  streak,
}: {
  logs: CalendarRoutineLog[];
  streak: number;
}) {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [viewYear, setViewYear] = useState(currentYear);
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const [selectedKey, setSelectedKey] = useState(todayKey);

  const isCurrentOrFutureMonth =
    viewYear > currentYear || (viewYear === currentYear && viewMonth >= currentMonth);

  const byDate = useMemo(() => {
    const map = new Map<
      string,
      {
        am?: CalendarRoutineLog;
        pm?: CalendarRoutineLog;
        completedCount: number;
        totalCount: number;
        anyFull: boolean;
        allFull: boolean;
      }
    >();
    for (const log of logs) {
      const entry = map.get(log.dateKey) || {
        completedCount: 0,
        totalCount: 0,
        anyFull: false,
        allFull: false,
      };
      if (log.period === 'AM') entry.am = log;
      if (log.period === 'PM') entry.pm = log;
      entry.completedCount += log.completedSteps.length;
      entry.totalCount += log.totalSteps ?? Math.max(log.completedSteps.length, 0);
      if (log.completedAll) entry.anyFull = true;
      map.set(log.dateKey, entry);
    }
    for (const entry of map.values()) {
      const amDone = entry.am ? Boolean(entry.am.completedAll) : false;
      const pmDone = entry.pm ? Boolean(entry.pm.completedAll) : false;
      entry.allFull = (entry.am && entry.pm) ? amDone && pmDone : entry.anyFull;
    }
    return map;
  }, [logs]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: Array<{ key: string; day: number | null; dateKey?: string }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ key: `pad-${i}`, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      list.push({ key: dateKey, day: d, dateKey });
    }
    return list;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (isCurrentOrFutureMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const selectedEntry = byDate.get(selectedKey);

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>
            {MONTHS[viewMonth]} {viewYear}
          </Text>
          <Text style={styles.streakText}>{streak} day consistency streak</Text>
        </View>
        <View style={styles.navBtns}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={prevMonth}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={nextMonth}
            disabled={isCurrentOrFutureMonth}
            style={[styles.navBtn, isCurrentOrFutureMonth && { opacity: 0.35 }]}
          >
            <Ionicons name="chevron-forward" size={18} color={COLORS.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekdaysRow}>
        {WEEKDAYS.map((wd) => (
          <Text key={wd} style={styles.weekdayLabel}>
            {wd}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          if (!cell.day || !cell.dateKey) {
            return <View key={cell.key} style={styles.cellWrap} />;
          }
          const entry = byDate.get(cell.dateKey);
          const isToday = cell.dateKey === todayKey;
          const isSelected = cell.dateKey === selectedKey;
          const isFull = Boolean(entry?.allFull);
          const isPartial = Boolean(entry && entry.completedCount > 0 && !isFull);

          return (
            <View key={cell.key} style={styles.cellWrap}>
              <Pressable
                onPress={() => setSelectedKey(cell.dateKey!)}
                style={[
                  styles.dayCell,
                  isFull && styles.dayFull,
                  isPartial && styles.dayPartial,
                  !isFull && !isPartial && styles.dayEmpty,
                  isToday && styles.dayToday,
                  isSelected && styles.daySelected,
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    isFull && { color: COLORS.successText, fontFamily: FONTS.bodySemi },
                    isPartial && { color: COLORS.deepAccent, fontFamily: FONTS.bodySemi },
                  ]}
                >
                  {cell.day}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={styles.legendRow}>
        <LegendDot color={COLORS.success} label="Complete" />
        <LegendDot color={COLORS.blush} borderColor={COLORS.accent} label="Partial" />
        <LegendDot color={COLORS.beige} label="No logs" />
      </View>

      <View style={styles.summaryBox}>
        <Text style={styles.summaryDate}>Selected: {selectedKey}</Text>
        {selectedEntry ? (
          <View style={styles.summaryStats}>
            <Text style={styles.summaryLine}>
              AM:{' '}
              {selectedEntry.am
                ? `${selectedEntry.am.completedSteps.length}/${selectedEntry.am.totalSteps ?? selectedEntry.am.completedSteps.length} steps`
                : 'Not logged'}
            </Text>
            <Text style={styles.summaryLine}>
              PM:{' '}
              {selectedEntry.pm
                ? `${selectedEntry.pm.completedSteps.length}/${selectedEntry.pm.totalSteps ?? selectedEntry.pm.completedSteps.length} steps`
                : 'Not logged'}
            </Text>
          </View>
        ) : (
          <Text style={styles.summaryEmpty}>No routine steps logged on this day.</Text>
        )}
      </View>
    </Card>
  );
}

function LegendDot({
  color,
  borderColor,
  label,
}: {
  color: string;
  borderColor?: string;
  label: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.dot,
          { backgroundColor: color },
          borderColor ? { borderWidth: 1, borderColor } : undefined,
        ]}
      />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: FONTS.headingSemi, fontSize: 18, color: COLORS.textPrimary },
  streakText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
  navBtns: { flexDirection: 'row', gap: 6 },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdaysRow: { flexDirection: 'row' },
  weekdayLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellWrap: { width: '14.28%', alignItems: 'center', paddingVertical: 3 },
  dayCell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayEmpty: { backgroundColor: COLORS.ivory, borderWidth: 1, borderColor: COLORS.border },
  dayPartial: { backgroundColor: COLORS.blush, borderWidth: 1, borderColor: COLORS.accent },
  dayFull: { backgroundColor: COLORS.success },
  dayToday: { borderWidth: 2, borderColor: COLORS.deepAccent },
  daySelected: { transform: [{ scale: 1.06 }], borderWidth: 2, borderColor: COLORS.textPrimary },
  dayText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textPrimary },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary },
  summaryBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 4,
  },
  summaryDate: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.textPrimary },
  summaryStats: { flexDirection: 'row', gap: 16 },
  summaryLine: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.deepAccent },
  summaryEmpty: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
});

