import { useSyncExternalStore } from 'react';

import type { Choice } from '../logic/jobs';

/** The model picked on the picker's screen for one waiting task, for its card to read. Gone with the app: nothing starts from it alone. */
const picked = new Map<string, Choice>();
const listeners = new Set<() => void>();

export const picks = {
  set(id: string, choice: Choice) {
    picked.set(id, choice);
    for (const run of listeners) run();
  },
  forget: (id: string) => void picked.delete(id),
};

const subscribe = (run: () => void) => {
  listeners.add(run);
  return () => void listeners.delete(run);
};

export function usePicked(id: string): Choice | undefined {
  const read = () => picked.get(id);
  return useSyncExternalStore(subscribe, read, read);
}
