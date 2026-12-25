import { PER_DAY } from './pacing';
import { Unattended } from './unattended';
import type { Check } from './watch';

export type Bot = {
  id: string;
  name: string;
  persona: string;
  /** BCP-47, for example `hi-IN`. */
  language: string;
  /** The voice it speaks with. */
  speaker: string;
  model: string;
  /** Tools that run unasked. */
  read_tools: string[];
  /** Tools it may propose; each use waits for the person. */
  act_tools: string[];
  daily_steps: number;
  /** What it keeps an eye on without being asked. */
  checks: Check[];
  /** Unprompted messages a day; `PER_DAY` if not set. */
  messages_per_day: number | null;
  /** Whether it may see pictures. Off unless the person turns it on. */
  vision: boolean;
};

export const DEFAULT: Bot = {
  id: '', name: '', persona: '', language: '', speaker: '', model: '', read_tools: [], act_tools: [], daily_steps: 0, checks: [], messages_per_day: null, vision: false,
};

/** Everything wrong with this definition. A bot with a problem must not run. */
export function problems(bot: Bot): string[] {
  const found: string[] = [];
  const read = sorted(bot.read_tools);
  const act = sorted(bot.act_tools);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(bot.id)) found.push('the id must be letters, digits, - or _');
  if (!bot.model) found.push('no model is chosen');
  for (const tool of [...read, ...act]) if (!Unattended.canUse(tool)) found.push(`\`${tool}\` cannot be given to a bot`);
  for (const tool of read) if (act.includes(tool)) found.push(`\`${tool}\` is marked both as reading and as acting`);
  // A check runs with nobody deciding, so only a reading tool of this bot's.
  for (const check of bot.checks) if (!read.includes(check.tool)) found.push(`\`${check.tool}\` is checked but not marked as reading`);
  return found;
}

/** A set in Rust's order. */
const sorted = (names: string[]) => {
  const bytes = (s: string) => String.fromCharCode(...new TextEncoder().encode(s));
  return [...new Set(names)].sort((a, b) => (bytes(a) < bytes(b) ? -1 : 1));
};

export const perDay = (bot: Bot) => bot.messages_per_day ?? PER_DAY;

/**
 * The limits for one run with `stepsLeft` of today's steps. `pause` is asked as the run goes, so give it `paused` rather
 * than an answer taken earlier.
 */
export function policy(bot: Bot, stepsLeft: number, pause: () => boolean): Unattended {
  const made = new Unattended(new Set(bot.read_tools), new Set(bot.act_tools), stepsLeft);
  made.pause = pause;
  made.vision = bot.vision;
  return made;
}

/** Whether bot `id` is stopped: by the mark for every bot, or its own. Not being able to tell counts as paused. */
export function paused(there: (name: string) => boolean, id: string): boolean {
  const marked = (name: string) => {
    try {
      return there(name);
    } catch {
      return true;
    }
  };
  return marked('paused') || marked(`paused-${id}`);
}
