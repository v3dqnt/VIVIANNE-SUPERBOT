import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Note } from '../core/desk';
import type { Reminder } from '../core/world';

const web = Platform.OS === 'web';
const MESSAGES = 'messages';
const CALLS = 'calls';
const PLANNED = 'reminder-';
/** What comes back when one is tapped. */
export type Carried = { thread: string; body: string; call: boolean };

if (!web) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

let channels: Promise<unknown> | null = null;
const ready = () =>
  (channels ??= Promise.all([
    Notifications.setNotificationChannelAsync(MESSAGES, { name: 'Messages', importance: AndroidImportance.DEFAULT }),
    Notifications.setNotificationChannelAsync(CALLS, { name: 'Calls from your bot', importance: AndroidImportance.MAX, vibrationPattern: [0, 900, 500, 900, 500, 900] }),
  ]));

/** Asks Android once; after that it only says what was answered. */
export async function askToNotify(): Promise<boolean> {
  if (web) return false;
  await ready();
  return (await Notifications.requestPermissionsAsync()).granted;
}

const content = ({ title, body, thread, call = false }: Note) => ({
  title: call ? 'Superbot is calling' : title,
  body,
  data: { thread, body, call } satisfies Carried,
  ...(call ? { priority: Notifications.AndroidNotificationPriority.MAX } : {}),
});

export async function notify(note: Note): Promise<void> {
  if (web) return;
  await ready();
  await Notifications.scheduleNotificationAsync({ content: content(note), trigger: { channelId: note.call ? CALLS : MESSAGES } });
}

let planning: Promise<void> = Promise.resolve();
/** The phone rings these at their time by itself, also when the app is closed. */
export function plan(reminders: Reminder[], rings: (at: Date) => boolean): Promise<void> {
  if (web) return Promise.resolve();
  planning = planning.catch(() => {}).then(async () => {
    await ready();
    const planned = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(planned.filter((n) => n.identifier.startsWith(PLANNED)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    for (const r of reminders) {
      if (r.at <= Date.now()) continue;
      const call = !!r.call && rings(new Date(r.at));
      await Notifications.scheduleNotificationAsync({
        identifier: PLANNED + r.id,
        content: content({ title: 'Reminder', body: r.text, thread: r.thread, call }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: call ? CALLS : MESSAGES },
      });
    }
  });
  return planning;
}

export async function forgetNotes(): Promise<void> {
  if (web) return;
  await plan([], () => false);
  await Notifications.dismissAllNotificationsAsync();
}

export function carried(data: Record<string, unknown> | undefined): Carried | null {
  return typeof data?.thread === 'string' && typeof data.body === 'string' ? { thread: data.thread, body: data.body, call: data.call === true } : null;
}
