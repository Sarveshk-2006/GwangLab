import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNotificationPlan,
  GWANGLAB_NOTIFICATION_CHANNEL,
  GWANGLAB_NOTIFICATION_SOURCE,
  parseTimeHHMM,
} from './notificationPlan';

test('parseTimeHHMM parses valid times and falls back on invalid inputs', () => {
  assert.deepEqual(parseTimeHHMM('07:30', { hour: 8, minute: 0 }), { hour: 7, minute: 30 });
  assert.deepEqual(parseTimeHHMM('21:05', { hour: 8, minute: 0 }), { hour: 21, minute: 5 });
  assert.deepEqual(parseTimeHHMM('00:00', { hour: 8, minute: 0 }), { hour: 0, minute: 0 });
  assert.deepEqual(parseTimeHHMM('23:59', { hour: 8, minute: 0 }), { hour: 23, minute: 59 });

  assert.deepEqual(parseTimeHHMM('25:99', { hour: 8, minute: 0 }), { hour: 8, minute: 0 });
  assert.deepEqual(parseTimeHHMM('abc', { hour: 8, minute: 0 }), { hour: 8, minute: 0 });
  assert.deepEqual(parseTimeHHMM('', { hour: 21, minute: 30 }), { hour: 21, minute: 30 });
  assert.deepEqual(parseTimeHHMM(undefined, { hour: 21, minute: 30 }), { hour: 21, minute: 30 });
});

test('buildNotificationPlan emits 0 items when all disabled and 4 tagged items when all enabled', () => {
  const empty = buildNotificationPlan({
    morningEnabled: false,
    morningTime: '08:00',
    eveningEnabled: false,
    eveningTime: '21:30',
    completionNudgeEnabled: false,
    weeklySummaryEnabled: false,
  });
  assert.equal(empty.length, 0);

  const full = buildNotificationPlan({
    morningEnabled: true,
    morningTime: '07:45',
    eveningEnabled: true,
    eveningTime: '21:15',
    completionNudgeEnabled: true,
    weeklySummaryEnabled: true,
    weeklySummaryDay: 'Sunday',
  });
  assert.equal(full.length, 4);
  assert.deepEqual(
    full.map((n) => n.kind),
    ['morning_routine', 'evening_routine', 'completion_nudge', 'weekly_summary']
  );

  for (const item of full) {
    assert.equal(item.data.source, GWANGLAB_NOTIFICATION_SOURCE);
    assert.equal(item.trigger.channelId, GWANGLAB_NOTIFICATION_CHANNEL);
  }

  const morning = full[0].trigger;
  assert.equal(morning.type, 'daily');
  assert.equal(morning.hour, 7);
  assert.equal(morning.minute, 45);

  const evening = full[1].trigger;
  const nudge = full[2].trigger;
  assert.equal(evening.type, 'daily');
  assert.equal(nudge.type, 'daily');
  assert.equal(nudge.hour, 22);
  assert.equal(nudge.minute, 15);

  const weekly = full[3].trigger;
  assert.equal(weekly.type, 'weekly');
  assert.equal(weekly.weekday, 1); // Sunday = 1 in expo-notifications SDK 52
  assert.equal(weekly.hour, 10);
  assert.equal(weekly.minute, 0);
});

test('buildNotificationPlan avoids collision between evening_routine and completion_nudge near midnight', () => {
  const planAt2330 = buildNotificationPlan({
    morningEnabled: false,
    morningTime: '08:00',
    eveningEnabled: true,
    eveningTime: '23:30',
    completionNudgeEnabled: true,
    weeklySummaryEnabled: false,
  });
  const ev = planAt2330[0].trigger;
  const nudge = planAt2330[1].trigger;
  assert.notEqual(`${ev.hour}:${ev.minute}`, `${nudge.hour}:${nudge.minute}`);
  assert.equal(nudge.hour, 23);
  assert.equal(nudge.minute, 55);

  const planAt2355 = buildNotificationPlan({
    morningEnabled: false,
    morningTime: '08:00',
    eveningEnabled: true,
    eveningTime: '23:55',
    completionNudgeEnabled: true,
    weeklySummaryEnabled: false,
  });
  const ev2 = planAt2355[0].trigger;
  const nudge2 = planAt2355[1].trigger;
  assert.notEqual(`${ev2.hour}:${ev2.minute}`, `${nudge2.hour}:${nudge2.minute}`);
  assert.equal(nudge2.hour, 23);
  assert.equal(nudge2.minute, 10);
});

