/**
 * How a bot is proactive: it looks often and speaks rarely. A check is one reading tool with fixed arguments, run
 * without the model. The model is woken only when what it returns has changed, so looking costs no steps.
 * A result that carries the time of the call looks changed every time; give such a check other arguments.
 */
import { display, hashStr, type Json, saturatingSub } from './rust';

/** No check runs more often than this, whether or not the last one worked. */
export const SOONEST_MINUTES = 5;
/** How much of a result is kept to compare against, in bytes. */
const KEPT = 8 * 1024;

/** What to look at. Where it got to is kept in the `Ledger`, not here. */
export type Check = { tool: string; args: Json; every_minutes: number };

export const checkKey = (check: Check) => `${check.tool} ${display(check.args)}`;

/** What differs, both sides cut to the size kept. Both are outside text. */
export type Change = { before: string; after: string };

export class Last {
  /** `seen` is the hash of the whole result, and the start of it. `null` until a look has worked. */
  constructor(public tried_ms = 0, public seen: [bigint, string] | null = null) {}

  due(check: Check, nowMs: number): boolean {
    const every = Math.max(check.every_minutes, SOONEST_MINUTES) * 60_000;
    return saturatingSub(nowMs, this.tried_ms) >= every;
  }

  /** Records a look. `null` means the call failed: that is never news. The first look that works is the baseline. */
  saw(result: string | null, nowMs: number): Change | null {
    this.tried_ms = nowMs;
    if (result === null) return null;
    const bytes = new TextEncoder().encode(result);
    const hash = hashStr(bytes);
    let end = Math.min(bytes.length, KEPT);
    while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end -= 1;
    const kept = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(0, end));
    const had = this.seen;
    this.seen = [hash, kept];
    return had && had[0] !== hash ? { before: had[1], after: kept } : null;
  }
}
