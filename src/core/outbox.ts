import { SarvamError } from './sarvam';
import type { Outgoing } from './world';

/** What the reply says while it waits. */
export const WAITS = 'Will send when you’re back online.';
const MOST = 50;
/** What is kept of one, before it knows which reply and conversation it is in. */
export type Kept = Omit<Outgoing, 'id' | 'thread'>;

/** No answer came at all: the phone has no connection, or none that reached Sarvam in time. Not a refusal. */
export const offline = (error: unknown) => error instanceof SarvamError && error.status === 0;

/** Kept once, where it was first kept, so the order they said things in stays. */
export function keep(outbox: Outgoing[], one: Outgoing): Outgoing[] {
  return outbox.some((o) => o.id === one.id) ? outbox : [...outbox, one].slice(-MOST);
}

export const without = (outbox: Outgoing[], id: string) => outbox.filter((o) => o.id !== id);
