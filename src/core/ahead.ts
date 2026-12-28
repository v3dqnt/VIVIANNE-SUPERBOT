/**
 * The night before: it guesses what they will ask tomorrow and looks it up. It only reads, and what it would have to
 * change waits on a card. Nothing is said or notified at night; the morning look tells them it is ready.
 */
import { type Bot, policy, problems } from '../bot/bot';
import { outside } from '../bot/prompt';
import type { Unattended } from '../bot/unattended';
import { QUIET_FROM, QUIET_TO } from '../bot/pacing';
import { clockOf, type Desk } from './desk';
import type { Sarvam } from './sarvam';
import { array, GUESS, isNothing, prepare, today } from './words';
import type { Prepared, World } from './world';

/** The most one night may spend, and never more than a quarter of a day's steps. */
const NIGHT_STEPS = 10;
const MOST_GUESSES = 3;
const ASK = 200;
const ANSWER = 1500;
/** How many of their latest lines the guesses are made from. */
const LINES = 10;
/** It does not start on a night while they are still talking. */
const SETTLED_MS = 20 * 60_000;

/** The answers still worth offering: those got ready for today or for tonight's morning. */
export const ready = (world: World, now: number) => (world.ahead && world.ahead.day >= clockOf(now).day ? world.ahead.answers : []);

/** One run under the bot's rules: what it said, and the call that now waits for them, if it came to one. */
export type Run = (thread: string, trigger: string, about: string, run: Unattended, night?: boolean) => Promise<{ text: string; done: boolean; why?: string }>;

export function ahead(desk: Desk, me: () => Bot, stopped: () => boolean, think: Run) {
  const { deps } = desk;

  /** The first tick of a night does it; a night that was missed is left to the morning look. */
  async function night(sarvam: Sarvam) {
    const { day: now, minute } = clockOf(deps.now());
    if (minute >= QUIET_TO && minute < QUIET_FROM) return;
    // Named by the morning it is for, so that midnight does not make it two nights.
    const day = minute >= QUIET_FROM ? now + 1 : now;
    const world = desk.world();
    if ((world.ahead?.day ?? 0) >= day || stopped() || problems(me()).length) return;
    const said = world.threads.flatMap((t) => t.messages).filter((m) => m.from === 'you' && m.text).sort((a, b) => a.at - b.at).slice(-LINES);
    if (!said.length || deps.now() - said.at(-1)!.at < SETTLED_MS) return;
    const bot = me();
    const most = Math.min(NIGHT_STEPS, Math.floor(bot.daily_steps / 4));
    let left = desk.limits((ledger, today_) => ledger.reserve(today_, Math.min(bot.daily_steps, ledger.used(today_) + most)));
    if (!left) return;
    const made: Prepared = { day, answers: [], cards: 0 };
    // Marked and spent before the first request, so that a run that dies is not made again.
    desk.set({ ahead: { ...made } });
    await desk.save();
    try {
      left -= 1;
      const guessed = await sarvam.think(bot.model, [
        { role: 'system', content: [GUESS, today(deps.now())].join('\n\n') },
        { role: 'user', content: said.map((m) => `- ${m.text.slice(0, ASK)}`).join('\n') },
      ], []);
      const asks = array(guessed.text).filter((a): a is string => typeof a === 'string' && !!a.trim()).slice(0, MOST_GUESSES);
      for (const ask of asks.map((a) => a.trim().slice(0, ASK))) {
        if (!left || stopped() || desk.closed()) break;
        const run = policy(bot, left, stopped);
        const thread = desk.here();
        const { text, done, why } = await think(thread, prepare(ask), ask, run, true);
        left = run.stepsLeft;
        if (!done) break;
        const halt = run.halted();
        if (halt?.verdict === 'NeedsYou') {
          desk.needs(halt.tool, halt.args, thread, why ?? `For what you may ask: ${ask}`, [], '', true);
          made.cards += 1;
        } else if (!halt && !isNothing(text)) made.answers = [...made.answers, { ask, text: text.trim().slice(0, ANSWER) }];
        desk.set({ ahead: { ...made } });
      }
    } finally {
      desk.limits((ledger) => ledger.refund(left as number));
      if (made.answers.length || made.cards) desk.log('Looked ahead for tomorrow', `${made.answers.length} ready, ${made.cards} waiting for your yes.`);
      await desk.save();
    }
  }

  /** What the morning look is told about the night, so that they hear of it once. */
  function told(day: number): string {
    const made = desk.world().ahead;
    if (made?.day !== day || (!made.answers.length && !made.cards)) return '';
    const asks = made.answers.map((a) => `- ${a.ask}`).join('\n');
    return `\nOvernight you got things ready; say in one line what is ready${made.cards ? `, and that ${made.cards} wait for their yes` : ''}.${asks ? `\n${outside('what you prepared', asks)}` : ''}`;
  }

  return { night, told };
}
