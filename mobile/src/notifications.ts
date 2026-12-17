import { Platform } from 'react-native';
import * as ExpoConstants from 'expo-constants';
import type * as ExpoNotifications from 'expo-notifications';
import {
  elapsed,
  humanDay,
  secondsBetween,
  shortTime,
  statusLabels,
  type Entry,
  type Lang,
  type Profile,
  type Shift,
} from '../../shared/client';
import { getTranslations } from './i18n';

export type NotificationKind = 'shift' | 'break' | 'status' | 'test';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  timeLabel: string;
  unread: boolean;
}

const CHANNEL_ID = 'shiftline-reminders';
const REMINDER_IDS = ['shiftline-upcoming-shift', 'shiftline-break-due'] as const;
type NotificationsModule = typeof ExpoNotifications;
let reminderQueue: Promise<void> = Promise.resolve();
let cachedNotifications: NotificationsModule | null | undefined;

function isAndroidExpoGo(): boolean {
  if (Platform.OS !== 'android') return false;
  const constants = ((ExpoConstants as { default?: unknown }).default ?? ExpoConstants) as {
    appOwnership?: string | null;
    executionEnvironment?: string;
  };
  return constants.appOwnership === 'expo' || constants.executionEnvironment === 'storeClient';
}

function getNotifications(): NotificationsModule | null {
  if (Platform.OS === 'web' || isAndroidExpoGo()) {
    return null;
  }
  if (cachedNotifications !== undefined) {
    return cachedNotifications;
  }
  try {
    cachedNotifications = require('expo-notifications') as NotificationsModule;
  } catch {
    cachedNotifications = null;
  }
  return cachedNotifications;
}

function queueReminders(work: () => Promise<void>) {
  if (Platform.OS === 'web' || isAndroidExpoGo()) return Promise.resolve();
  reminderQueue = reminderQueue.then(work).catch(() => {});
  return reminderQueue;
}

async function cancelReminders() {
  const Notifications = getNotifications();
  if (!Notifications) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter(item => REMINDER_IDS.some(id => id === item.identifier) ||
      item.content.data?.kind === 'shift' || item.content.data?.kind === 'break')
    .map(item => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

export function clearScheduledReminders() {
  return queueReminders(cancelReminders);
}

export function configureNotifications(): void {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {}
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Shiftline Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 140, 200],
      lightColor: '#2353df',
    });
  } catch {}
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return false;
    }
    try {
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied') return false;
      if (typeof Notification.requestPermission === 'function') {
        const res = await Notification.requestPermission();
        return res === 'granted';
      }
    } catch {
      return false;
    }
    return false;
  }

  const Notifications = getNotifications();
  if (!Notifications) return false;
  try {
    await ensureAndroidChannel();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export function syncScheduledReminders(params: {
  shifts: Shift[];
  active: Entry | null;
  breakRule?: Profile['breakRule'];
  lang: Lang;
  nowMs: number;
}): Promise<void> {
  const { shifts, active, breakRule, lang, nowMs } = params;
  const t = getTranslations(lang);

  return queueReminders(async () => {
    const Notifications = getNotifications();
    if (!Notifications) return;
    await cancelReminders();
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;

    await ensureAndroidChannel();

    const channelId = Platform.OS === 'android' ? CHANNEL_ID : undefined;

    const nextShift = shifts
      .filter((s) => !s.cancelled && Date.parse(s.planned_start) > nowMs)
      .sort((a, b) => Date.parse(a.planned_start) - Date.parse(b.planned_start))[0];

    if (nextShift) {
      const reminderMs = Date.parse(nextShift.planned_start) - 15 * 60 * 1000;
      if (reminderMs > nowMs + 5000) {
        await Notifications.scheduleNotificationAsync({
          identifier: REMINDER_IDS[0],
          content: {
            title: t.notifications.shiftSoonTitle,
            body: t.notifications.shiftSoonBody(
              shortTime(nextShift.planned_start),
              nextShift.location,
            ),
            data: { kind: 'shift', shiftId: nextShift.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(reminderMs),
            ...(channelId ? { channelId } : {}),
          },
        });
      }
    }

    const onBreak = active?.breaks.some((b) => !b.end_at) ?? false;
    if (active && !active.clock_out && !onBreak && breakRule) {
      const workedSeconds = elapsed(active, nowMs);
      const breakSoFarSeconds = active.breaks.reduce(
        (sum, b) => sum + secondsBetween(b.start_at, b.end_at ? Date.parse(b.end_at) : nowMs),
        0,
      );
      const requiredBreakSeconds = breakRule.required_break_minutes * 60;
      const minWorkSeconds = breakRule.min_work_minutes * 60;

      if (breakSoFarSeconds < requiredBreakSeconds) {
        const remainingSeconds = minWorkSeconds - workedSeconds;
        if (remainingSeconds > 5) {
          await Notifications.scheduleNotificationAsync({
            identifier: REMINDER_IDS[1],
            content: {
              title: t.notifications.breakDueTitle,
              body: t.notifications.breakDueBody(
                breakRule.required_break_minutes,
                breakRule.min_work_minutes,
              ),
              data: { kind: 'break', entryId: active.id },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: new Date(nowMs + remainingSeconds * 1000),
              ...(channelId ? { channelId } : {}),
            },
          });
        }
      }
    }
  });
}

export async function sendTestNotification(
  lang: Lang,
  onInAppNotify?: (notification: AppNotification) => void,
): Promise<{ delivered: 'native' | 'web' | 'in-app'; title: string; body: string }> {
  const t = getTranslations(lang);
  const title = t.notifications.testTitle;
  const body = t.notifications.testBody;

  const item: AppNotification = {
    id: `test-${Date.now()}`,
    kind: 'test',
    title,
    body,
    timeLabel: shortTime(new Date().toISOString()),
    unread: true,
  };
  onInAppNotify?.(item);

  if (Platform.OS !== 'web') {
    const Notifications = getNotifications();
    if (Notifications) {
      try {
        const granted = await ensureNotificationPermissions();
        if (granted) {
          const channelId = Platform.OS === 'android' ? CHANNEL_ID : undefined;
          await Notifications.scheduleNotificationAsync({
            content: {
              title,
              body,
              data: { kind: 'test' },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 1,
              ...(channelId ? { channelId } : {}),
            },
          });
          return { delivered: 'native', title, body };
        }
      } catch {}
    }
    return { delivered: 'in-app', title, body };
  }

  if (typeof window !== 'undefined' && typeof Notification !== 'undefined') {
    try {
      const granted = await ensureNotificationPermissions();
      if (granted) {
        new Notification(title, { body });
        return { delivered: 'web', title, body };
      }
    } catch {}
  }

  return { delivered: 'in-app', title, body };
}

export function buildInAppNotifications(params: {
  shifts: Shift[];
  active: Entry | null;
  items: Entry[];
  breakRule?: Profile['breakRule'];
  lang: Lang;
  nowMs: number;
}): AppNotification[] {
  const { shifts, active, items, breakRule, lang, nowMs } = params;
  const t = getTranslations(lang);
  const list: AppNotification[] = [];

  if (active && !active.clock_out && breakRule) {
    const worked = elapsed(active, nowMs);
    const breakSoFar = active.breaks.reduce(
      (sum, b) => sum + secondsBetween(b.start_at, b.end_at ? Date.parse(b.end_at) : nowMs),
      0,
    );
    if (
      worked >= breakRule.min_work_minutes * 60 &&
      breakSoFar < breakRule.required_break_minutes * 60
    ) {
      list.push({
        id: `break-due-${active.id}`,
        kind: 'break',
        title: t.notifications.breakDueTitle,
        body: t.notifications.breakDueBody(
          breakRule.required_break_minutes,
          breakRule.min_work_minutes,
        ),
        timeLabel: shortTime(new Date(nowMs).toISOString()),
        unread: true,
      });
    }
  }

  const upcomingShift = shifts
    .filter((s) => {
      if (s.cancelled) return false;
      const startMs = Date.parse(s.planned_start);
      return startMs > nowMs && startMs <= nowMs + 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => Date.parse(a.planned_start) - Date.parse(b.planned_start))[0];

  if (upcomingShift) {
    list.push({
      id: `shift-${upcomingShift.id}`,
      kind: 'shift',
      title: t.notifications.shiftSoonTitle,
      body: t.notifications.shiftSoonBody(
        shortTime(upcomingShift.planned_start),
        upcomingShift.location,
      ),
      timeLabel: humanDay(upcomingShift.planned_start, lang),
      unread: true,
    });
  }

  const reviewedEntries = items
    .filter((e) => e.clock_out && (e.status === 'approved' || e.status === 'corrected'))
    .slice(0, 3);

  for (const entry of reviewedEntries) {
    const statusText = statusLabels[lang][entry.status];
    list.push({
      id: `entry-${entry.id}-${entry.status}`,
      kind: 'status',
      title: t.notifications.entryStatusTitle(statusText),
      body: t.notifications.entryStatusBody(
        humanDay(entry.clock_in, lang),
        entry.correction_note,
      ),
      timeLabel: shortTime(entry.clock_out),
      unread: false,
    });
  }

  return list;
}
