/**
 * What the phone, the service and a computer say to each other about a job. The other side is `crates/projects/src/jobs.rs`
 * in the desktop's repository; the design is its `docs/plans/phone-jobs.md`.
 */

export const PART_BYTES = 1024 * 1024;
export const MOST_FILES = 10;
export const MOST_FILE_BYTES = 20 * 1024 * 1024;
/** How much of an earlier conversation a computer that does not have it is told. */
const MOST_EARLIER = 6000;

export type Mode = 'auto' | 'ask' | 'plan';
export type Thinking = 'off' | 'low' | 'medium' | 'high';
/** `thinking`: how hard it can be told to think. `modes`: those it can keep to, where they are not its seat's. */
export type Model = { id: string; name: string; children?: Model[]; thinking?: Thinking[]; modes?: Mode[] };
/** `modes`: those it can keep to, when that is not all of them. */
export type Seat = { id: string; name: string; kind: string; models: Model[]; modes?: Mode[] };
/** `supports`: the parts of an order it knows, besides the first ones. */
export type Machine = { id: string; name: string; cloud: boolean; live: boolean; seen_at: number; seats: Seat[]; supports?: string[]; projects?: { id: string; name: string }[] };
/** The model a message goes to. `sub` is one of a coding agent's own; `name` is what the person saw. */
export type Choice = { seat: string; model: string; sub?: string; name: string };

export type OrderFile = { name: string; size: number; sha256: string };
export type Order = {
  id: string;
  chat: string;
  text: string;
  seat: string;
  model: string;
  sub?: string;
  /** The conversation on a computer this goes on with, and that computer. */
  thread?: string;
  worker?: string;
  /** Code in one of their projects, or a task for the Superbot section of their computer. */
  kind?: 'code' | 'superbot';
  /** The computer finds the project and the conversation. */
  find?: boolean;
  project?: string;
  title?: string;
  mode?: Mode;
  thinking?: Thinking;
  /** The conversation is to go on with this model and not its own. */
  switch_model?: boolean;
  /** Where it must be done, when that was said. */
  place?: 'pc' | 'cloud';
  after?: string;
  earlier: string;
  files: OrderFile[];
  at: number;
};

export type Status = 'uploading' | 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export type Job = { id: string; chat: string; status: Status; error: string; worker: string; created_at: number; updated_at: number };
export type Ask = { ask: string; title: string; detail: string; always: string };
export type JobEvent = { seq: number; kind: string; body: unknown };
export type Say = 'allow' | 'always' | 'refuse';

export const isOver = (status: Status) => status === 'done' || status === 'failed' || status === 'cancelled';
export const partsOf = (size: number) => Math.max(1, Math.ceil(size / PART_BYTES));

export type Sha256 = (bytes: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>;

export const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
/** The text that is signed for an order, and for an answer. */
export const orderWords = (order: string) => `viv-job\n${order}`;
/** It covers what was shown, so a yes to one question is no yes to another. */
export const answerWords = (job: string, ask: Ask, say: Say) =>
  `viv-answer\n${job}\n${ask.ask}\n${say}\n${ask.title}\n${ask.detail}\n${ask.always}`;

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return btoa(text);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});
const words = (value: unknown) => (typeof value === 'string' ? value : '');

export type Sent = OrderFile & { index: number };
/** Where work could go: a project, and one of its conversations or a new one. */
export type Spot = { project: string; name: string; thread: string | null; title: string | null };
/** `spots`: the computer could not tell where it belongs. `coding`: it turned out to be work on a project, and why. */
export type Heard = { text: string; steps: { text: string; failed: boolean }[]; notes: string[]; files: Sent[]; asks: Ask[]; spots?: Spot[]; coding?: string };

const MOST_SPOTS = 3;
function spotsOf(value: unknown): Spot[] {
  return (Array.isArray(value) ? value : []).flatMap((one) => {
    const { project, name, thread, title } = record(one);
    return words(project) && words(name) ? [{ project: words(project), name: words(name), thread: words(thread) || null, title: words(title) || null }] : [];
  }).slice(0, MOST_SPOTS);
}

/** What a job has said so far. `asks` are the questions still open. */
export function hear(events: JobEvent[], over: boolean): Heard {
  const heard: Heard = { text: '', steps: [], notes: [], files: [], asks: [] };
  for (const { kind, body } of events) {
    const said = record(body);
    const text = words(said.text);
    if (kind === 'text' && text) heard.text += `${heard.text ? '\n\n' : ''}${text}`;
    else if (kind === 'step' && text) heard.steps.push({ text, failed: said.failed === true });
    else if (kind === 'ask') {
      heard.asks.push({ ask: words(said.ask), title: words(said.title), detail: words(said.detail), always: words(said.always) });
    } else if (kind === 'file' && typeof said.index === 'number' && typeof said.size === 'number') {
      heard.files.push({ index: said.index, name: words(said.name) || 'file', size: said.size, sha256: words(said.sha256) });
    }
    if (kind === 'note' && text) heard.notes.push(text);
    if (kind === 'place') heard.spots = spotsOf(said.spots);
    if (kind === 'coding') heard.coding = words(said.why).slice(0, 500);
    // Answered, or given up on.
    if (kind === 'answer' || kind === 'note') heard.asks = heard.asks.filter((a) => a.ask !== said.ask);
  }
  if (over) heard.asks = [];
  return heard;
}

const has = (seats: Seat[], choice: Pick<Choice, 'seat' | 'model'>) =>
  seats.some((s) => s.id === choice.seat && s.models.some((m) => m.id === choice.model));

export type Place = { at: 'computer'; name: string } | { at: 'cloud'; name: string } | { at: 'nobody'; why: string };

/** Who does a message sent now. The service decides by the same rule: a computer that is on comes before the cloud. */
export function whoRuns(machines: Machine[], choice: Pick<Choice, 'seat' | 'model'>): Place {
  const able = machines.filter((m) => m.live && has(m.seats, choice));
  const one = able.find((m) => !m.cloud) ?? able[0];
  if (one) return one.cloud ? { at: 'cloud', name: one.name } : { at: 'computer', name: one.name };
  const off = machines.find((m) => !m.live && !m.cloud && has(m.seats, choice));
  if (off) return { at: 'nobody', why: `Only ${off.name} has this model, and it is off.` };
  if (!machines.some((m) => m.live)) return { at: 'nobody', why: 'No computer or cloud machine is on.' };
  return { at: 'nobody', why: 'Nothing that is on has this model.' };
}

export type Rail = { key: string; seat: string; name: string; mark: string; agent: boolean; models: { choice: Choice; id: string; place: Place }[] };

/**
 * The picker's rail, as the desktop has it: one entry per provider with a key and one per coding agent, with the models of
 * every machine together. What only a computer that is off has is listed too, and says so.
 */
export function railOf(machines: Machine[]): Rail[] {
  const rail = new Map<string, Rail>();
  const add = (key: string, entry: Omit<Rail, 'key' | 'models'>, id: string, choice: Choice) => {
    const place = whoRuns(machines, choice);
    const to = rail.get(key) ?? { key, ...entry, models: [] };
    rail.set(key, to);
    if (!to.models.some((m) => m.choice.model === choice.model && m.choice.sub === choice.sub)) to.models.push({ choice, id, place });
  };
  // Machines that are on first, so their names and order win.
  for (const machine of [...machines].sort((a, b) => Number(b.live) - Number(a.live) || Number(a.cloud) - Number(b.cloud))) {
    for (const seat of machine.seats) {
      for (const model of seat.models) {
        if (seat.kind !== 'agent') {
          add(seat.id, { seat: seat.id, name: seat.name, mark: seat.id, agent: false }, model.id, { seat: seat.id, model: model.id, name: model.name });
          continue;
        }
        const entry = { seat: seat.id, name: model.name, mark: model.id, agent: true };
        const key = `${seat.id}/${model.id}`;
        add(key, entry, 'default', { seat: seat.id, model: model.id, name: model.name });
        for (const own of model.children ?? []) {
          add(key, entry, own.id, { seat: seat.id, model: model.id, sub: own.id, name: `${model.name}, ${own.name}` });
        }
      }
    }
  }
  return [...rail.values()].sort((a, b) => Number(a.agent) - Number(b.agent));
}

export const SARVAM = 'sarvam';

/**
 * The bot's own mind first: Sarvam's model and its Token Factory's. A computer with the same Sarvam key lists them too,
 * and those are left out: the phone asks Sarvam itself, whether that computer is on or not.
 */
export function pickerRails(brains: { id: string; name: string }[], machines: Machine[]): Rail[] {
  const own: Rail = {
    key: SARVAM, seat: SARVAM, name: 'Sarvam', mark: SARVAM, agent: false,
    models: brains.map((b) => ({ id: b.id, choice: { seat: SARVAM, model: b.id, name: b.name }, place: { at: 'cloud', name: 'Sarvam' } })),
  };
  return [own, ...railOf(machines).filter((r) => r.key !== SARVAM)];
}

/** What was said before, newest kept, for a computer that does not have the conversation. */
export function earlierOf(said: { from: 'you' | 'bot'; text: string }[]): string {
  const lines: string[] = [];
  let left = MOST_EARLIER;
  for (const { from, text } of [...said].reverse()) {
    if (!text.trim()) continue;
    const line = `${from === 'you' ? 'Me' : 'You'}: ${text.trim()}`.slice(0, left);
    lines.unshift(line);
    left -= line.length + 1;
    if (left <= 0) break;
  }
  return lines.join('\n');
}

/** `null` when they can go. */
export function tooMuch(files: { size: number }[]): string | null {
  if (files.length > MOST_FILES) return `At most ${MOST_FILES} files in one message.`;
  return files.reduce((sum, f) => sum + f.size, 0) > MOST_FILE_BYTES ? 'The files are more than 20 MB together.' : null;
}

export function readChoice(text: string | null): Choice | null {
  try {
    const { seat, model, sub, name } = record(JSON.parse(text ?? ''));
    if (typeof seat !== 'string' || typeof model !== 'string' || typeof name !== 'string') return null;
    return { seat, model, name, ...(typeof sub === 'string' ? { sub } : {}) };
  } catch {
    return null;
  }
}

export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
