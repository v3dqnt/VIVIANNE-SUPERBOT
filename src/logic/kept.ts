import { type Choice, readChoice, SARVAM } from './jobs';

/** `brain` is the Sarvam model it thinks with. `worker` is one on a computer, and `direct`: messages go straight there. */
export type Models = { brain: string; worker: Choice | null; direct: boolean };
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
  const { brain, worker, direct } = fields(text);
  const choice = worker ? readChoice(JSON.stringify(worker)) : null;
  // One of Sarvam's, picked from a computer's list: the phone thinks with it itself.
  if (choice?.seat === SARVAM) return { brain: direct === true ? choice.model : typeof brain === 'string' && brain ? brain : BRAIN, worker: null, direct: false };
  return { brain: typeof brain === 'string' && brain ? brain : BRAIN, worker: choice, direct: direct === true && !!choice };
}

export function readPerson(text: string | null): Person | null {
  const { user, name, token, by } = fields(text);
  if (typeof user !== 'string' || !user || typeof token !== 'string' || !token) return null;
  return { user, token, name: typeof name === 'string' ? name : null, by: by === 'clerk' ? 'clerk' : 'browser' };
}
