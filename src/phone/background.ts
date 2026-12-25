import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { engine } from './engine';

const NAME = 'superbot-tick';
/** Android lets it run this often at most, and later when the battery is low. */
const EVERY_MINUTES = 15;

// Defined before any screen exists: Android starts the app without one to run it.
if (Platform.OS !== 'web') {
  TaskManager.defineTask(NAME, async () => {
    try {
      const { bot } = (await engine()).now();
      await bot.tick();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function goOnInBackground(): Promise<void> {
  if (Platform.OS === 'web') return;
  await BackgroundTask.registerTaskAsync(NAME, { minimumInterval: EVERY_MINUTES });
}
