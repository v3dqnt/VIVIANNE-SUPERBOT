import { type Choice, readChoice, SARVAM } from './jobs';

/** `brain` is the Sarvam model it answers with, always from the phone. `worker` does the coding work it hands to a computer; `null`: whatever is on. */
export type Models = { brain: string; worker: Choice | null };
/** Who is signed in, and how: only what Clerk gave can be renewed without them. */
export type Person = { user: string; name: string | null; token: string; by: 'clerk' | 'browser' };

const BRAIN = 'sarvam-105b';

function fields(text: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text ?? 'null');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function readModels(text: string | null): Models {
  const { brain, worker } = fields(text);
  const choice = worker ? readChoice(JSON.stringify(worker)) : null;
  // One of Sarvam's needs no computer: the phone thinks with it itself.
  return { brain: typeof brain === 'string' && brain ? brain : BRAIN, worker: choice?.seat === SARVAM ? null : choice };
}

export function readPerson(text: string | null): Person | null {
  const { user, name, token, by } = fields(text);
  if (typeof user !== 'string' || !user || typeof token !== 'string' || !token) return null;
  return { user, token, name: typeof name === 'string' ? name : null, by: by === 'clerk' ? 'clerk' : 'browser' };
}
