import type { Ask, World } from '../core/world';
import { clock } from './when';

/** How long it waits for an answer once the message went. */
export const ANSWER_MS = 7 * 24 * 60 * 60_000;
/** A card that waits longer than this is not answered any more (as `OPEN_MS` in `bot/needs_you`). */
const CARD_MS = 24 * 60 * 60_000;
/** Answered and ended ones kept to be seen. */
const MOST_KEPT = 20;
/** What it says of the answer, at most. */
const MOST_ANSWER = 400;

export const isOpen = (a: Ask) => !a.answered && !a.ended;

/** Answered, or ended without an answer: its watch goes, and it is kept a while to be seen. */
export function settled(world: Pick<World, 'asks' | 'watches'>, id: string, how: { answer: string; at: number } | { ended: string }): Pick<World, 'asks' | 'watches'> {
  const ask = world.asks.find((a) => a.id === id);
  if (!ask || !isOpen(ask)) return { asks: world.asks, watches: world.watches };
  const done: Ask = 'answer' in how ? { ...ask, answer: how.answer.slice(0, MOST_ANSWER), answered: how.at } : { ...ask, ended: how.ended };
  const asks = world.asks.map((a) => (a === ask ? done : a));
  const kept = asks.filter((a) => !isOpen(a)).slice(-MOST_KEPT);
  return { asks: asks.filter((a) => isOpen(a) || kept.includes(a)), watches: world.watches.filter((w) => w.id !== ask.watch) };
}

/** A card written again in place of the one its message waited on, after changes or a new draft. */
export function relinked(asks: Ask[], thread: string, tool: string, gone: number[], made: number): Ask[] {
  return asks.map((a) => (isOpen(a) && !a.sent && ((a.card !== undefined && gone.includes(a.card)) || (a.revised && a.thread === thread && a.tool === tool)) ? { ...a, card: made, revised: false } : a));
}

/** The open ask whose message waits on this card. */
export const onCard = (asks: Ask[], card: number) => asks.find((a) => isOpen(a) && !a.sent && a.card === card);

/** Those to end now, with why: a message never sent, or no answer in a week. */
export function overdue(asks: Ask[], cards: number[], now: number): { id: string; why: string }[] {
  return asks.filter(isOpen).flatMap((a) => {
    if (a.sent) return now - a.sent > ANSWER_MS ? [{ id: a.id, why: 'No answer in a week, so it stopped watching.' }] : [];
    const live = a.card !== undefined && cards.includes(a.card);
    if (live || (a.revised && now - a.at < CARD_MS)) return [];
    return [{ id: a.id, why: 'The message was never sent, so no answer is coming.' }];
  });
}

/** Where it stands, in a few words. */
export function spokenAsk(a: Ask): string {
  if (a.answered) return `Answered ${clock(a.answered)}: ${a.answer ?? ''}`;
  if (a.ended) return a.ended;
  if (a.sent) return `Sent ${clock(a.sent)}, waiting for the answer`;
  return a.revised ? 'Being written again' : 'Waits for your Send';
}
