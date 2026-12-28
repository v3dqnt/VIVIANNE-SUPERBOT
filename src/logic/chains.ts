import type { Chain, Reminder, Waits, World } from '../core/world';
import { clock } from './when';

/** A chain is something they can read at a glance, and it ends: at most this many steps, each this long. */
export const MOST_STEPS = 5;
export const MOST_STEP_LENGTH = 300;
/** At most this many at once. */
export const MOST_CHAINS = 10;

/** The steps as the model gave them, one text or a list. `null`: more than `MOST_STEPS`. */
export function stepsOf(value: unknown): string[] | null {
  const given = (Array.isArray(value) ? value : [value])
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.trim().slice(0, MOST_STEP_LENGTH))
    .filter(Boolean);
  return given.length > MOST_STEPS ? null : given;
}

/** Set off anew: from the first step, and what an earlier time left behind counts no more. */
export const begun = (chain: Chain, now: number): Chain => ({ ...chain, next: 0, run: chain.run + 1, waits: undefined, ran: now });

/**
 * After a step ran. `waits`: what the step left for the next one to wait for. `null`: the chain is over and goes; one
 * that is set off again waits for that, from its first step.
 */
export function stepped(chain: Chain, waits: Waits | undefined, now: number): Chain | null {
  const next = chain.next + 1;
  if (next < chain.steps.length) return { ...chain, next, waits, ran: now };
  return chain.again ? { ...chain, next: 0, waits: undefined, ran: now } : null;
}

/** Waits for what sets it off, and no step of this time is still to come. */
export const resting = (chain: Chain) => chain.next === 0 && !chain.waits;

/** The chain whose next step waits for a yes on this card, or on the one that came in its place. */
export function onCard(chains: Chain[], item: number, thread?: string, tool?: string): Chain | undefined {
  return chains.find((c) => c.waits?.kind === 'yes' && (c.waits.item === item || (c.waits.revised && c.waits.thread === thread && c.waits.tool === tool)));
}

/** The steps as one line: "1. remind me to pay rent; 2. tell Asha". */
export const spokenSteps = (steps: string[]) => steps.map((s, i) => `${i + 1}. ${s}`).join('; ');

/** What it waits for now, in a few words. */
export function waitsFor(chain: Chain, reminders: Reminder[], now: number): string {
  const step = `Step ${chain.next + 1} of ${chain.steps.length}`;
  const waits = chain.waits;
  if (!waits) return chain.next === 0 ? `Waits for: ${chain.when}` : `${step} is next`;
  if (waits.kind === 'yes') return `${step} waits for your yes`;
  if (waits.kind === 'work') return chain.next === 0 && chain.run === 0 ? 'Waits for the work on your computer to end' : `${step} waits for the work on your computer`;
  const r = reminders.find((x) => x.id === waits.id);
  const day = r && new Date(r.at).toDateString() !== new Date(now).toDateString() ? `${new Date(r.at).toDateString().slice(4, 10)}, ` : '';
  return r ? `${step} comes after the reminder at ${day}${clock(r.at)}` : `${step} is next`;
}

/**
 * What is kept once `id` is stopped. A chain goes with what sets it off and what it waits for, and stopping either of
 * those stops the chain: they were asked for as one thing.
 */
export function stopping(world: Pick<World, 'reminders' | 'watches' | 'chains'>, id: string): Pick<World, 'reminders' | 'watches' | 'chains'> {
  const sets = [...world.watches, ...world.reminders].find((x) => x.id === id)?.chain;
  const chains = new Set([id, ...(sets ? [sets] : [])]);
  return {
    chains: world.chains.filter((c) => !chains.has(c.id)),
    watches: world.watches.filter((w) => w.id !== id && !(w.chain && chains.has(w.chain))),
    reminders: world.reminders.filter((r) => r.id !== id && !(r.chain && chains.has(r.chain))),
  };
}
