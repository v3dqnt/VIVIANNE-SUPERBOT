import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import type { Placed } from '../core/world';
import { regions } from '../logic/geofence';

const NAME = 'superbot-places';

type Crossing = { eventType: Location.GeofencingEventType; region: Location.LocationRegion };

/**
 * The phone watches the places reminders wait for, and wakes the app when they come in or go out, even while it is
 * closed. Only with "allow all the time"; without it, it looks when it ticks, as before.
 */
export function watchCrossings(run: (id: string, entered: boolean) => Promise<void>) {
  if (Platform.OS === 'web' || TaskManager.isTaskDefined(NAME)) return;
  // Defined before any screen exists: the phone starts the app without one to run it.
  TaskManager.defineTask<Crossing>(NAME, async ({ data, error }) => {
    if (error || !data?.region?.identifier) return;
    await run(data.region.identifier, data.eventType === Location.GeofencingEventType.Enter).catch(() => {});
  });
}

/** Whether the phone may watch places while the app is closed. */
export async function mayWatch(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await Location.getBackgroundPermissionsAsync().catch(() => null))?.granted ?? false;
}

/** Asks, once they press for it. Android asks for where they are first, then sends them to its settings for "all the time". */
export async function askToWatch(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return false;
    return (await Location.requestBackgroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** The places as they are now. Asks nothing: without the permission it does nothing. */
export async function fence(placed: Placed[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const started = await Location.hasStartedGeofencingAsync(NAME).catch(() => false);
  if (!placed.length || !(await mayWatch())) {
    if (started) await Location.stopGeofencingAsync(NAME);
    return;
  }
  await Location.startGeofencingAsync(NAME, regions(placed));
}
