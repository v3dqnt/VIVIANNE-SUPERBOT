/**
 * Calls a bot wants to make and may not until the person says so. Approval is for that one stored call, once.
 * Nothing a bot reads is an approval: only `approve` with the owner's own account gives one.
 */
import { type Json, saturatingSub } from './rust';

/** How long a question stays open. */
export const OPEN_MS = 24 * 60 * 60 * 1000;
/** The most open questions; past it the oldest goes unanswered. */
const MOST = 50;

export type Needs = { id: number; bot: string; tool: string; args: Json; asked_ms: number };

export class Waiting {
  constructor(private next = 0, private items: Needs[] = []) {}

  ask(bot: string, tool: string, args: Json, nowMs: number): number {
    this.next += 1;
    this.items.push({ id: this.next, bot, tool, args, asked_ms: nowMs });
    if (this.items.length > MOST) this.items.shift();
    return this.next;
  }

  open(): readonly Needs[] {
    return this.items;
  }

  /**
   * The call to run, if `by` is the owner and the question is still open. It is gone afterwards.
   * `by` must come from the channel's own sign-in, never from text in a message.
   */
  approve(id: number, by: string, owner: string, nowMs: number): Needs | null {
    if (!owner || by !== owner) return null;
    const at = this.items.findIndex((n) => n.id === id);
    if (at < 0) return null;
    const [item] = this.items.splice(at, 1);
    return saturatingSub(nowMs, item!.asked_ms) <= OPEN_MS ? item! : null;
  }
}
