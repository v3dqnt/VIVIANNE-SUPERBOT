/**
 * How a bot gets to know its person: one question at a time, each subject once, and only the owner answers.
 * Asking is speaking unasked, so it is paced like any other message.
 */
import type { Ledger } from './ledger';
import { trim } from './rust';

export class Curious {
  constructor(
    /** The subject now waiting for an answer. */
    public open: string | null = null,
    /** Every subject asked about, with the answer once there is one. */
    public known: Record<string, string | null> = {},
  ) {
    this.known = Object.assign(Object.create(null) as Record<string, string | null>, known);
  }

  /** Whether to put `question` about `subject` to the person now. */
  ask(subject: string, question: string, ledger: Ledger, day: number, minute: number, perDay: number): boolean {
    const about = trim(subject).toLowerCase();
    if (this.open !== null || about in this.known || ledger.speak(day, minute, question, perDay) !== 'Now') return false;
    this.known[about] = null;
    this.open = about;
    return true;
  }

  /** Takes the answer to the open question, if `by` is the owner. `by` must come from the channel's sign-in. */
  answer(by: string, owner: string, text: string): boolean {
    if (!owner || by !== owner || this.open === null) return false;
    this.known[this.open] = text;
    this.open = null;
    return true;
  }

  /** What the person has said, by subject. */
  answers(): [string, string][] {
    const order = (a: string, b: string) => (String.fromCharCode(...new TextEncoder().encode(a)) < String.fromCharCode(...new TextEncoder().encode(b)) ? -1 : 1);
    return Object.keys(this.known).sort(order).flatMap((k): [string, string][] => (this.known[k] === null ? [] : [[k, this.known[k]!]]));
  }
}
