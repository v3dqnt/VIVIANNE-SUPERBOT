/**
 * What the phone, the service and a computer say to each other about a job. The other side is `crates/projects/src/jobs.rs`
 * in the desktop's repository; the design is its `docs/plans/phone-jobs.md`.
 */

export const PART_BYTES = 1024 * 1024;
export const MOST_FILES = 10;
export const MOST_FILE_BYTES = 20 * 1024 * 1024;
/** How much of an earlier conversation a computer that does not have it is told. */
const MOST_EARLIER = 6000;

export type Model = { id: string; name: string; children?: Model[] };
export type Seat = { id: string; name: string; kind: string; models: Model[] };
export type Machine = { id: string; name: string; cloud: boolean; live: boolean; seen_at: number; seats: Seat[] };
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

// The code a computer shows, in groups of five. The same alphabet and the same forgiveness as `work/secrets.rs`.
const CODE_LENGTH = 26;
const CODE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** The code as the computer keeps it, or `null` when it is not one. */
export function pairingCode(typed: string): string | null {
  const text = typed.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return text.length === CODE_LENGTH && CODE.test(text) ? text : null;
}

export type Sha256 = (bytes: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>;

export const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const utf8 = (text: string) => new TextEncoder().encode(text);

/** HMAC-SHA256, in hex. The phone has no such call of its own, only SHA-256. */
export async function hmac(sha256: Sha256, key: string, words: string): Promise<string> {
  const block = new Uint8Array(64);
  const raw = utf8(key);
  block.set(raw.length > 64 ? new Uint8Array(await sha256(raw)) : raw);
  const over = (pad: number, rest: Uint8Array) => {
    const all = new Uint8Array(64 + rest.length);
    block.forEach((b, i) => (all[i] = b ^ pad));
    all.set(rest, 64);
    return sha256(all);
  };
  return hex(await over(0x5c, new Uint8Array(await over(0x36, utf8(words)))));
}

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
export type Heard = { text: string; steps: { text: string; failed: boolean }[]; notes: string[]; files: Sent[]; asks: Ask[] };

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
