/** One bot's day, kept on disk so a restart does not start its limits over. */
import { maySpeak, type Say } from './pacing';
import { saturatingSub } from './rust';
import { type Change, type Check, checkKey, Last } from './watch';

/** How many of a day's messages are remembered, to not say one twice that day. */
const REMEMBERED = 100;

const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

export class Ledger {
  /** Days since the epoch where the person is. */
  private day = 0;
  private steps = 0;
  private spoken = 0;
  private said: string[] = [];
  /** Where each check got to. Kept here, apart from the settings, so saving it cannot undo a change to them. */
  private checks = new Map<string, Last>();

  /**
   * Nothing saved is a new ledger. What cannot be read is an error, and the bot must not run: its limits are unknown.
   */
  static load(text: string | null): Ledger {
    const ledger = new Ledger();
    if (text === null) return ledger;
    // The hash is a 64-bit number, more than JavaScript's hold, so it is read as text.
    const saved = JSON.parse(text.replace(/"seen":\[(\d+),/g, '"seen":["$1",')) as Record<string, unknown> | null;
    if (!saved || typeof saved !== 'object') throw new Error('not a ledger');
    const { day, steps, spoken, said, checks = {} } = saved;
    if (!whole(day) || !whole(steps) || !whole(spoken) || !Array.isArray(said) || !said.every((s) => typeof s === 'string')) throw new Error('not a ledger');
    if (!checks || typeof checks !== 'object') throw new Error('not a ledger');
    Object.assign(ledger, { day, steps, spoken, said });
    for (const [key, value] of Object.entries(checks as Record<string, { tried_ms?: unknown; seen?: unknown }>)) {
      const { tried_ms: tried, seen } = value;
      if (!whole(tried)) throw new Error('not a ledger');
      if (seen === null || seen === undefined) ledger.checks.set(key, new Last(tried));
      else if (Array.isArray(seen) && typeof seen[0] === 'string' && typeof seen[1] === 'string') ledger.checks.set(key, new Last(tried, [BigInt(seen[0]), seen[1]]));
      else throw new Error('not a ledger');
    }
    return ledger;
  }

  save(): string {
    const keys = [...this.checks.keys()].sort((a, b) => (Buffer8(a) < Buffer8(b) ? -1 : 1));
    const checks = keys.map((key) => {
      const { tried_ms: tried, seen } = this.checks.get(key)!;
      return `${JSON.stringify(key)}:{"tried_ms":${tried},"seen":${seen ? `[${seen[0]},${JSON.stringify(seen[1])}]` : 'null'}}`;
    });
    return `{"day":${this.day},"steps":${this.steps},"spoken":${this.spoken},"said":${JSON.stringify(this.said)},"checks":{${checks.join(',')}}}`;
  }

  /** A clock that goes backwards does not give the limits back. */
  private turnTo(day: number) {
    if (day > this.day) {
      this.day = day;
      this.steps = 0;
      this.spoken = 0;
      this.said = [];
    }
  }

  /**
   * Takes every step left today. Save before running, then `refund` what was not used: a run that dies has then spent
   * them all.
   */
  reserve(day: number, cap: number): number {
    this.turnTo(day);
    const left = saturatingSub(cap, this.steps);
    this.steps += left;
    return left;
  }

  refund(unused: number) {
    this.steps = saturatingSub(this.steps, unused);
  }

  /** Whether `message` may go out unasked now; if so it is counted. */
  speak(day: number, minute: number, message: string, perDay: number): Say {
    this.turnTo(day);
    const verdict = maySpeak(minute, this.spoken, perDay, this.said.includes(message));
    if (verdict === 'Now') {
      this.spoken += 1;
      this.said.push(message);
      if (this.said.length > REMEMBERED) this.said.shift();
    }
    return verdict;
  }

  due(check: Check, nowMs: number): boolean {
    return this.checks.get(checkKey(check))?.due(check, nowMs) ?? true;
  }

  /** Records what a check returned (`null` if it failed), and what changed, if anything did. */
  saw(check: Check, result: string | null, nowMs: number): Change | null {
    const key = checkKey(check);
    const last = this.checks.get(key) ?? new Last();
    this.checks.set(key, last);
    return last.saw(result, nowMs);
  }

  /** Only to show the day: how many steps are used. Not in the Rust crate. */
  used(day: number): number {
    return day > this.day ? 0 : this.steps;
  }
}

/** UTF-8 as text whose order is the order of its bytes, as Rust sorts keys. */
const Buffer8 = (text: string) => String.fromCharCode(...new TextEncoder().encode(text));
