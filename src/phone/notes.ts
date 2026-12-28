import * as Notifications from 'expo-notifications';
import { AndroidAudioContentType, AndroidAudioUsage, AndroidImportance } from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import type { Note } from '../core/desk';
import type { Reminder } from '../core/world';

const web = Platform.OS === 'web';
const MESSAGES = 'messages';
/** Android never changes the sound of a channel it has: another sound needs another name. */
const CALLS = 'calls-ringing';
const RING = 'ring.wav';
const PLANNED = 'reminder-';
/** What comes back when one is tapped. */
export type Carried = { requested?: boolean; thread: string; body: string; call: boolean; /** The reminder it rings for. */ reminder?: string };

if (!web) {
  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => {
      // In the open app the call screen rings.
      const show = !(carried(request.content.data)?.call && AppState.currentState === 'active');
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
}

let channels: Promise<unknown> | null = null;
const ready = () =>
  (channels ??= Promise.all([
    Notifications.setNotificationChannelAsync(MESSAGES, { name: 'Messages', importance: AndroidImportance.DEFAULT }),
    Notifications.setNotificationChannelAsync(CALLS, {
      name: 'Calls from your bot', importance: AndroidImportance.MAX, sound: RING,
      audioAttributes: { usage: AndroidAudioUsage.NOTIFICATION_RINGTONE, contentType: AndroidAudioContentType.SONIFICATION },
      vibrationPattern: Array.from({ length: 16 }, (_, i) => (i ? (i % 2 ? 900 : 1100) : 0)),
    }),
    Notifications.deleteNotificationChannelAsync('calls'),
  ]));

/** Asks Android once; after that it only says what was answered. */
export async function askToNotify(): Promise<boolean> {
  if (web) return false;
  await ready();
  return (await Notifications.requestPermissionsAsync()).granted;
}

const content = ({ title, body, thread, call }: Note, reminder?: string) => ({
  title: call ? 'Superbot is calling' : title,
  body,
  data: { thread, body, call: !!call, ...(call === 'asked' ? { requested: true } : {}), ...(reminder ? { reminder } : {}) } satisfies Carried,
  ...(call ? { priority: Notifications.AndroidNotificationPriority.MAX, sound: RING } : {}),
});

export async function notify(note: Note): Promise<void> {
  if (web) return;
  await ready();
  await Notifications.scheduleNotificationAsync({ content: content(note), trigger: { channelId: note.call ? CALLS : MESSAGES } });
}

let planning: Promise<void> = Promise.resolve();
/** The phone rings these at their time by itself, also when the app is closed. */
export function plan(reminders: Reminder[], rings: boolean): Promise<void> {
  if (web) return Promise.resolve();
  planning = planning.catch(() => {}).then(async () => {
    await ready();
    const planned = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(planned.filter((n) => n.identifier.startsWith(PLANNED)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    for (const r of reminders) {
      if (r.at <= Date.now()) continue;
      const call = r.call && rings ? 'asked' : undefined;
      await Notifications.scheduleNotificationAsync({
        identifier: PLANNED + r.id,
        content: content({ title: 'Reminder', body: r.text, thread: r.thread, call }, r.id),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: call ? CALLS : MESSAGES },
      });
    }
  });
  return planning;
}

export async function forgetNotes(): Promise<void> {
  if (web) return;
  await plan([], false);
  await Notifications.dismissAllNotificationsAsync();
}

export function carried(data: Record<string, unknown> | undefined): Carried | null {
  return typeof data?.thread === 'string' && typeof data.body === 'string' ? { thread: data.thread, body: data.body, call: data.call === true, ...(data.requested === true && data.call === true ? { requested: true } : {}), ...(typeof data.reminder === 'string' ? { reminder: data.reminder } : {}) } : null;
}
