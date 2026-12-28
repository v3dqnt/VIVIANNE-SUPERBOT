import { type Choice, type Machine, type Mode, type Rail, railOf, type Thinking } from './jobs';

/** Coding work Superbot wants to hand over. How it is done is the person's to pick; where, the computer finds out, unless they said. */
export type Handover = {
  id: string;
  title: string;
  task: string;
  /** The computer it goes to; `null`: any that is on. */
  worker: string | null;
  /** By name, when the person said or was asked. `null`: the computer finds it. */
  project: string | null;
  thread: string | null;
  /** What else the computer must know for it. */
  needs?: string[];
};
export type Picks = { choice: Choice; mode: Mode; thinking?: Thinking };

/** What `start_work` was asked to do that waits on the start card: all but a plain task for the Superbot section. */
export const isCode = (args: Record<string, unknown>) => args.kind !== 'superbot' || !!args.thread || !!args.project;

/** From the freest to the most careful. */
export const MODES: { id: Mode; label: string; says: string }[] = [
  { id: 'auto', label: 'Auto', says: 'Edits the project by itself. Anything riskier, like a build or a test run, still asks you.' },
  { id: 'ask', label: 'Ask', says: 'Asks you before every change and command.' },
  { id: 'plan', label: 'Plan', says: 'Only looks around, then sends you a plan.' },
];
export const THINKING: { id: Thinking; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

/** What a computer must know before it is given such work. An older one would ignore the mode and just begin. */
const NEEDS = ['kind', 'mode'];
const knows = (m: Machine, more: string[]) => [...NEEDS, ...more].every((part) => m.supports?.includes(part));

/**
 * A conversation whose computer is no longer on the account (set up again, or removed): the computers that are on, one
 * of which the person may pick to start it anew. Empty while the old one is still listed. Nothing is picked for them.
 */
export function movedTo(machines: Machine[], worker: string | null): Machine[] {
  return !worker || machines.some((m) => m.id === worker) ? [] : machines.filter((m) => !m.cloud && m.live);
}

/** Where a new conversation in that project goes on the computer they picked: its own project of that name, else found there. */
export function spotOn(machine: Machine, folder: string) {
  const found = machine.projects?.find((p) => p.name === folder);
  return found ? { project: found.id, name: found.name, thread: null, title: null } : undefined;
}

/** The computers that can take it now, or why there are none. */
export function takers(machines: Machine[], worker: string | null, more: string[] = []): { able: Machine[]; why: string | null } {
  const meant = machines.filter((m) => !m.cloud && (!worker || m.id === worker));
  if (!meant.length) return { able: [], why: worker ? 'The computer this is for is no longer on your account.' : 'No computer is on your account yet. Open Vivianne on one and sign in.' };
  const on = meant.filter((m) => m.live);
  if (!on.length) return { able: [], why: meant.length === 1 ? `${meant[0]!.name} is off. Open Vivianne there to start this.` : 'None of your computers is on. Open Vivianne on one to start this.' };
  const able = on.filter((m) => knows(m, more));
  return able.length ? { able, why: null } : { able, why: `Update Vivianne on ${on[0]!.name} to start this from here.` };
}

const modelOf = (m: Machine, { seat, model, sub }: Choice) => {
  const found = m.seats.find((s) => s.id === seat)?.models.find((one) => one.id === model);
  return sub === undefined ? found : found?.children?.find((one) => one.id === sub);
};

/** A coding agent also goes by what the person allowed in its own settings, which nothing here can take back. */
export const saysOf = (mode: Mode, choice: Choice) =>
  mode === 'ask' && choice.seat === 'harness' ? `Asks you first, except for what you already allowed in ${choice.name.split(', ')[0]} on that computer.` : MODES.find((m) => m.id === mode)!.says;

/** The one that would do it with this model. */
export const doer = (able: Machine[], choice: Choice) => able.find((m) => modelOf(m, choice));

const modesOf = (on: Machine, choice: Choice): Mode[] => {
  const seat = on.seats.find((s) => s.id === choice.seat);
  // One of an agent's own models keeps to what the agent does.
  const only = seat?.models.find((m) => m.id === choice.model)?.modes ?? seat?.modes;
  return MODES.map((m) => m.id).filter((id) => !only || only.includes(id));
};

/** Every model of their computers. What cannot take this work now is there too, and says why. */
export function modelsFor(machines: Machine[], worker: string | null, more: string[] = []): Rail[] {
  const own = machines.filter((m) => !m.cloud);
  const { able } = takers(own, worker, more);
  return railOf(own).map((rail) => ({
    ...rail,
    models: rail.models.map((m) => {
      const on = doer(able, m.choice);
      if (on && modesOf(on, m.choice).length) return { ...m, place: { at: 'computer' as const, name: on.name } };
      if (m.place.at === 'nobody') return m;
      const why = on ? 'It does not ask before it changes files, so it cannot be started from the phone.' : worker && !own.some((one) => one.id === worker && modelOf(one, m.choice)) ? 'Not on the computer this is for.' : `Update Vivianne on ${m.place.name} to use it here.`;
      return { ...m, place: { at: 'nobody' as const, why } };
    }),
  }));
}

/** What can be picked with this model: only what the computer said it will keep to. */
export function optionsOf(able: Machine[], choice: Choice): { modes: Mode[]; thinking: Thinking[] } {
  const on = doer(able, choice);
  const listed = on && modelOf(on, choice)?.thinking;
  return { modes: on ? modesOf(on, choice) : [], thinking: THINKING.map((t) => t.id).filter((id) => listed?.includes(id)) };
}

/** Picks made fit for what is there now. `null`: the model is not, so the person picks again. Nothing is swapped for another unsaid. */
export function fit(able: Machine[], picks: Picks | null): Picks | null {
  if (!picks || !doer(able, picks.choice)) return null;
  const { modes, thinking } = optionsOf(able, picks.choice);
  // What it cannot keep to gives way to the next more careful one, never to a freer one.
  const mode = MODES.map((m) => m.id).slice(MODES.findIndex((m) => m.id === picks.mode)).find((m) => modes.includes(m));
  if (!mode) return null;
  const level = picks.thinking && thinking.includes(picks.thinking) ? picks.thinking : thinking.includes('medium') ? 'medium' : thinking[0];
  return { choice: picks.choice, mode, ...(level ? { thinking: level } : {}) };
}

/** The model they named in words: the one with exactly that name, else the only one whose name holds them all. */
export function named(machines: Machine[], words: string): { choice: Choice } | { close: string[] } {
  const all = railOf(machines).flatMap((r) => r.models.map((m) => m.choice));
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Two places may offer a model of one name; which is meant is then asked.
  const where = (c: Choice) => machines.flatMap((m) => m.seats).find((s) => s.id === c.seat)?.name ?? c.seat;
  const want = plain(words);
  const exact = all.filter((c) => plain(c.name) === want || plain(c.sub ?? c.model) === want);
  const found = exact.length ? exact : all.filter((c) => want.split(' ').every((w) => plain(`${c.name} ${c.model} ${c.sub ?? ''} ${where(c)}`).includes(w)));
  if (want && new Set(found.map((c) => `${c.seat}/${c.model}/${c.sub ?? ''}`)).size === 1) return { choice: found[0]! };
  const list = found.length ? found : all;
  const twice = (c: Choice) => list.filter((o) => o.name === c.name).length > 1;
  return { close: [...new Set(list.map((c) => (twice(c) ? `${c.name} (${where(c)})` : c.name)))].slice(0, 8) };
}
