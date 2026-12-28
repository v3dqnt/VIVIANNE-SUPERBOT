/**
 * A bot as one file that can be passed on: its name, how it speaks, its tools, its limits and what it watches. Nothing
 * of the person goes in it: no memory, no conversations, no ids and no keys. What comes in is outside text, so it is read
 * strictly, and nothing in it is used before the person presses a button.
 */
import { type Bot, DEFAULT, problems } from '../bot/bot';
import type { Json } from '../bot/rust';
import { Unattended } from '../bot/unattended';
import { checkKey, SOONEST_MINUTES } from '../bot/watch';
import { isSlug, slugOf, spoken } from '../core/apps';

export const VERSION = 1;
const MOST_TOOLS = 200;
const MOST_CHECKS = 20;
const MOST_ARGS = 2000;
const MOST_TEXT = 2000;
const MOST_LINE = 200;
/** A whole file, so that a paste of something else is not read for long. */
export const MOST_FILE = 200_000;
const LATEST_MINUTES = 7 * 24 * 60;
const TOOL = /^mcp__[a-z0-9_-]+__[A-Za-z0-9_]+$/;
/** No line breaks, control characters or marks that read as tags in a prompt. */
const LINE = /^[^\p{Cc}<>]+$/u;

/** One check, with what it is there for. */
export type Gene = { tool: string; args: Json; every_minutes: number; why: string };
export type Dna = {
  superbot_dna: typeof VERSION;
  name: string;
  persona: string;
  language: string;
  speaker: string;
  model: string;
  read_tools: string[];
  act_tools: string[];
  daily_steps: number;
  messages_per_day: number | null;
  vision: boolean;
  checks: Gene[];
};

const KEYS = ['superbot_dna', 'name', 'persona', 'language', 'speaker', 'model', 'read_tools', 'act_tools', 'daily_steps', 'messages_per_day', 'vision', 'checks'];
const GENE_KEYS = ['tool', 'args', 'every_minutes', 'why'];

/** The bot as a file. `watches` give each check its why; a check without one is called by its tool. */
export function toDna(bot: Bot, watches: { tool: string; args: Json; why: string }[] = []): Dna {
  const why = new Map(watches.map((w) => [checkKey({ ...w, every_minutes: 0 }), w.why]));
  return {
    superbot_dna: VERSION,
    name: bot.name,
    persona: bot.persona,
    language: bot.language,
    speaker: bot.speaker,
    model: bot.model,
    read_tools: [...new Set(bot.read_tools)],
    act_tools: [...new Set(bot.act_tools)],
    daily_steps: bot.daily_steps,
    messages_per_day: bot.messages_per_day,
    vision: bot.vision,
    checks: bot.checks.map(({ tool, args, every_minutes }) => ({ tool, args, every_minutes, why: why.get(checkKey({ tool, args, every_minutes })) ?? toolName(tool) })),
  };
}

export const dnaText = (dna: Dna) => JSON.stringify(dna, null, 2);

/** The bot it describes, ready for the bot's own rules. The id is not in the file, so a placeholder stands for it. */
export const botOf = (dna: Dna): Bot => ({
  ...DEFAULT, id: 'shared', name: dna.name, persona: dna.persona, language: dna.language, speaker: dna.speaker, model: dna.model, read_tools: dna.read_tools,
  act_tools: dna.act_tools, daily_steps: dna.daily_steps, messages_per_day: dna.messages_per_day, vision: dna.vision,
  checks: dna.checks.map(({ tool, args, every_minutes }) => ({ tool, args, every_minutes })),
});

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null);
const extra = (value: Fields, known: string[]) => Object.keys(value).filter((k) => !known.includes(k));
const int = (value: unknown, least: number, most: number) => Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
const line = (value: unknown, most: number, empty = false) => typeof value === 'string' && value.length <= most && (empty && !value ? true : LINE.test(value) && !!value.trim());

/** Only what JSON can say, and not much of it. */
function json(value: unknown, depth = 0): value is Json {
  if (depth > 6) return false;
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((v) => json(v, depth + 1));
  const f = fields(value);
  return !!f && Object.values(f).every((v) => json(v, depth + 1));
}

export type Parsed = { ok: true; dna: Dna } | { ok: false; why: string[] };

/** Reads a shared bot. Anything it does not know, or that the bot's rules would not run, is refused whole. */
export function parseDna(text: string): Parsed {
  if (text.length > MOST_FILE) return { ok: false, why: ['It is too long to be a bot.'] };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, why: ['It is not a bot file: it does not read as JSON.'] };
  }
  const f = fields(value);
  if (!f || !('superbot_dna' in f)) return { ok: false, why: ['It is not a bot file.'] };
  if (f.superbot_dna !== VERSION) return { ok: false, why: ['It was made by another version of Superbot.'] };
  const why: string[] = [];
  for (const k of extra(f, KEYS)) why.push(`\`${k}\` is not part of a bot`);
  if (!line(f.name, 64)) why.push('the name must be one short line');
  if (typeof f.persona !== 'string' || f.persona.length > MOST_TEXT) why.push('the persona must be text, at most 2000 characters');
  for (const k of ['language', 'speaker', 'model'] as const) if (!line(f[k], 64, true)) why.push(`the ${k} must be one short line`);
  const tools = (k: 'read_tools' | 'act_tools') => {
    const list = f[k];
    if (!Array.isArray(list) || list.length > MOST_TOOLS) return why.push(`\`${k}\` must be a list of tools`);
    for (const t of list) if (typeof t !== 'string' || !TOOL.test(t) || !Unattended.canUse(t)) why.push(`\`${String(t).slice(0, 80)}\` cannot be given to a bot`);
  };
  tools('read_tools');
  tools('act_tools');
  if (!int(f.daily_steps, 0, 1000)) why.push('the steps a day must be a whole number up to 1000');
  if (f.messages_per_day !== null && !int(f.messages_per_day, 0, 100)) why.push('the messages a day must be a whole number up to 100, or null');
  if (typeof f.vision !== 'boolean') why.push('`vision` must be true or false');
  const checks = f.checks;
  if (!Array.isArray(checks) || checks.length > MOST_CHECKS) why.push(`\`checks\` must be a list of at most ${MOST_CHECKS}`);
  else
    for (const c of checks) {
      const g = fields(c);
      if (!g) {
        why.push('a check is not readable');
        continue;
      }
      for (const k of extra(g, GENE_KEYS)) why.push(`\`${k}\` is not part of a check`);
      if (typeof g.tool !== 'string' || !TOOL.test(g.tool)) why.push('a check names no tool');
      if (!json(g.args) || JSON.stringify(g.args).length > MOST_ARGS) why.push(`the inputs of a check must be JSON, at most ${MOST_ARGS} characters`);
      if (!int(g.every_minutes, SOONEST_MINUTES, LATEST_MINUTES)) why.push(`a check must look every ${SOONEST_MINUTES} minutes or less often, at least once a week`);
      if (!line(g.why, MOST_LINE)) why.push('what a check is for must be one line, at most 200 characters');
    }
  if (why.length) return { ok: false, why };
  const dna = f as Dna;
  // The rules a bot is held to before it may run.
  const found = problems(botOf(dna));
  return found.length ? { ok: false, why: found } : { ok: true, dna };
}

/** `mcp__gmail__GMAIL_FETCH_EMAILS` as "Gmail: fetch emails". */
export function toolName(tool: string): string {
  const slug = slugOf(tool);
  return isSlug(slug) ? spoken(slug) : slugOf(tool).replaceAll('_', ' ');
}

const named = (list: string[]) => list.map(toolName).join(', ');
const spokenSteps = (n: number | null) => (n === null ? 'the usual' : String(n));

/** What is different in `b`, in plain words, gene by gene. Empty when they are the same bot. */
export function diffDna(a: Dna, b: Dna): string[] {
  const out: string[] = [];
  const changed = (what: string, x: string, y: string) => x !== y && out.push(`${what}: ${x || 'none'}, now ${y || 'none'}`);
  changed('Name', a.name, b.name);
  if (a.persona !== b.persona) out.push('It describes itself in other words.');
  changed('Language', a.language, b.language);
  changed('Voice', a.speaker, b.speaker);
  changed('Model', a.model, b.model);
  const gained = (x: string[], y: string[]) => y.filter((t) => !x.includes(t));
  if (gained(a.read_tools, b.read_tools).length) out.push(`Also reads: ${named(gained(a.read_tools, b.read_tools))}`);
  if (gained(b.read_tools, a.read_tools).length) out.push(`No longer reads: ${named(gained(b.read_tools, a.read_tools))}`);
  if (gained(a.act_tools, b.act_tools).length) out.push(`May also ask to: ${named(gained(a.act_tools, b.act_tools))}`);
  if (gained(b.act_tools, a.act_tools).length) out.push(`No longer asks to: ${named(gained(b.act_tools, a.act_tools))}`);
  if (a.daily_steps !== b.daily_steps) out.push(`Steps a day: ${a.daily_steps}, now ${b.daily_steps}`);
  if (a.messages_per_day !== b.messages_per_day) out.push(`Messages a day by itself: ${spokenSteps(a.messages_per_day)}, now ${spokenSteps(b.messages_per_day)}`);
  if (a.vision !== b.vision) out.push(b.vision ? 'May see pictures.' : 'No longer sees pictures.');
  const keyed = (d: Dna) => new Map(d.checks.map((c) => [checkKey(c), c]));
  const [was, now] = [keyed(a), keyed(b)];
  for (const [key, c] of now) {
    const had = was.get(key);
    if (!had) out.push(`Watches: ${c.why}, every ${c.every_minutes} minutes`);
    else if (had.every_minutes !== c.every_minutes || had.why !== c.why) out.push(`Watches ${c.why} every ${c.every_minutes} minutes, not ${had.every_minutes}`);
  }
  for (const [key, c] of was) if (!now.has(key)) out.push(`Stops watching: ${c.why}`);
  return out;
}

/** The same bot under another name: what is kept when a shared one is taken in. */
export const fork = (dna: Dna, name: string): Dna => ({ ...dna, name: name.replace(/[\p{Cc}<>]+/gu, ' ').trim().slice(0, 64) || `${dna.name} (copy)` });
