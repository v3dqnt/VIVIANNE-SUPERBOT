import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

/** How often a screen that is being looked at asks again. */
const EVERY_MS = 30_000;

/**
 * Runs `load` when the screen opens, when the app comes back to it, and now and then while it is being looked at. And
 * again whenever `load` is another function: keep it with `useCallback`, or it never stops.
 */
export function useWhileOpen(load: () => Promise<unknown>) {
  useFocusEffect(
    useCallback(() => {
      let busy = false;
      const run = () => {
        if (busy || AppState.currentState === 'background') return;
        busy = true;
        void load().finally(() => (busy = false));
      };
      run();
      const timer = setInterval(run, EVERY_MS);
      const back = AppState.addEventListener('change', (now) => now === 'active' && run());
      return () => {
        clearInterval(timer);
        back.remove();
      };
    }, [load]),
  );
}
