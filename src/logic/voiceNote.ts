import type { VoiceNote } from '../client/types';

/** Shorter than this is a mis-tap. */
export const SHORTEST_MS = 700;
/** A recording stops here by itself, and is kept. */
export const LONGEST_MS = 5 * 60_000;

export type Recorder = {
  /** `false` when the microphone may not be used. */
  prepare(): Promise<boolean>;
  start(): void;
  /** Stops, or throws away what was prepared. Gives the file, if there is one. */
  stop(): Promise<string | null>;
};

export type VoiceState = 'idle' | 'starting' | 'recording' | 'stopping';

type Events = {
  state(state: VoiceState): void;
  note(note: VoiceNote): void;
  problem(text: string): void;
};

/** Hold to record. Preparing takes a moment, and the finger may be gone before it is done. */
export function voiceRecording(recorder: Recorder, on: Events, now: () => number = Date.now) {
  let state: VoiceState = 'idle';
  let held = false;
  let startedAt = 0;
  let limit: ReturnType<typeof setTimeout> | undefined;
  const set = (to: VoiceState) => on.state((state = to));

  async function finish(keep: boolean) {
    clearTimeout(limit);
    set('stopping');
    const ms = now() - startedAt;
    try {
      const uri = await recorder.stop();
      if (!keep) return;
      if (ms < SHORTEST_MS) on.problem('Too short. Hold to record.');
      else if (uri) on.note({ uri, ms });
      else on.problem('The recording was not saved.');
    } catch {
      on.problem('The recording failed.');
    } finally {
      set('idle');
    }
  }

  return {
    state: () => state,
    async press() {
      held = true;
      if (state !== 'idle') return;
      set('starting');
      try {
        if (!(await recorder.prepare())) {
          on.problem('The microphone is not allowed.');
        } else if (held) {
          recorder.start();
          startedAt = now();
          limit = setTimeout(() => void finish(true), LONGEST_MS);
          set('recording');
          return;
        } else {
          await recorder.stop().catch(() => null);
        }
      } catch {
        on.problem('The recording could not start.');
      }
      set('idle');
    },
    async release() {
      held = false;
      if (state === 'recording') await finish(true);
    },
    async cancel() {
      held = false;
      if (state === 'recording') await finish(false);
    },
  };
}
