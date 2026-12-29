import type { Needs } from '../bot/needs_you';
import type { Check } from '../bot/watch';
import type { KeptFile, Message, Outside, VoiceNote } from '../client/types';
import type { Spot } from '../logic/jobs';
import type { Picks } from '../logic/start';
import { type Card, cards } from '../logic/cards/card';
import type { Mapping } from '../logic/cards/view';
import type { Disk } from './disk';
import type { Every } from '../logic/repeat';
import { type Commit, commits, type WhatIf, whatIfs } from '../logic/history';
import { type Owed, owedList } from '../logic/owes';
import { type Pal, palList } from '../logic/pals';

export type Thread = {
  id: string;
  title: string;
  at: number;
  /** The account's version this phone last saw; 0 until it was sent once. */
  rev: number;
  /** Why it is not sent any more: deleted on another device, or longer than the service takes. */
  apart?: 'deleted' | 'full';
  /** Set when it lives on a computer: there it goes on, not here. */
  desktop?: Desktop;
  /** The versions the person last opened, and last said needs nothing more. */
  opened?: number;
  closed?: number;
  /** Ids of the questions memory asked here, for when they are answered. */
  asked?: string[];
  messages: Message[];
};

/** `worker` is the computer it lives on, `name` and `folder` only what to call that. `over`: the agent has finished its turn. */
export type Desktop = { worker: string; name: string; folder: string; seat: string; model: string; over: boolean };

/** A conversation in the account. Its words are fetched when it is opened, or kept here when it is recent. */
export type Listed = { id: string; title: string; at: number; rev: number };

/** Something a computer or cloud machine does. `message` is where it shows in its thread. */
export type Work = {
  id: string;
  thread: string;
  message: string;
  title: string;
  at: number;
  state: 'running' | 'done' | 'failed';
  job?: string;
  /** The conversation of a computer's in which it goes on. */
  into?: string;
  /** The machine that does it, by name. */
  on?: string;
  /** They asked to be called when it is done. */
  call?: boolean;
  /** What was sent, kept for when the computer asks where it belongs, or says it is code after all. */
  sent?: Sent;
  /** Begun on the phone, which handed the rest on: why it could not finish it there. */
  handed?: string;
  /** Whether the person has looked at how it ended. */
  seen: boolean;
  /** They answered, or said it needs nothing more. */
  closed?: boolean;
};

/** `picks` and `worker` are set for code only; `earlier` is what had been said when it was asked for. */
export type Sent = { title: string; task: string; earlier: string; files: KeptFile[]; picks?: Picks; worker?: string; model?: string; call?: boolean; spot?: Spot };

/** A question for the person. What waits for a yes is a `Needs` of the bot instead. */
export type Question = { id: string; thread: string; at: number; text: string } & (
  | { kind: 'asked' }
  | { kind: 'curious'; subject: string }
  | { kind: 'connect'; app: string; url: string }
  /** The computer could not tell where work belongs. Its id is the work's. */
  | { kind: 'place'; spots: Spot[] }
);
export type Reminder = { id: string; thread: string; at: number; text: string; /** Ring instead of a quiet note. */ call?: boolean; /** The chain it sets off when it comes; with `run`, a step of that chain waits for it. */ chain?: string; run?: number; /** Something is to be found out or done then, so there is something to say. */ first?: boolean; /** It comes again at the same time. */ every?: Every };
/** A reminder for when they reach a place. `inside`: where they were at the last look; not known at first. */
export type Placed = { id: string; thread: string; text: string; place: string; lat: number; lon: number; radius: number; call?: boolean; first?: boolean; inside?: boolean };
/** A place they gave a name to, such as home or work, to be used again by that name. `label`: what it is, in words. */
export type NamedPlace = { name: string; label: string; lat: number; lon: number };
/** A check, with why it is there and the thread its news goes to. */
/** `call`: they asked to be called about it. */
export type Watch = Check & {
  id: string;
  why: string;
  thread: string;
  call?: boolean;
  /** What it sets off when it finds something. */
  chain?: string;
  seen?: Seen;
  /** When it was last looked at, whether or not that worked. */
  checkedAt?: number;
  /** `live` is for a service that pushes; a phone that looks is `polling`. */
  state?: 'live' | 'polling' | 'failing';
  /** Why the last look failed: words of this app's own, never the watched one's. */
  error?: string;
  /** Looks in a row that failed, and that found nothing new. */
  fails?: number;
  quiet?: number;
  /** The last look came back full. */
  cut?: boolean;
  /** What it found lately, oldest first. These are the watched app's words. */
  found?: { at: number; text: string }[];
  /** How the last look went, with nothing of what was in it. */
  last?: { at: number; ok: boolean; changed: boolean; woke: boolean; delivered: boolean };
};
/** What it got ready the night before `day`: its guesses and what it found, in the model's and the apps' words. */
export type Prepared = { day: number; answers: { ask: string; text: string }[]; cards: number };
export type Seen = { ids: string[]; hash: string; text: string };
/** What the next step of a chain waits for: a reminder a step set, a yes on a card, or work on a computer. */
export type Waits = { kind: 'reminder'; id: string } | { kind: 'work'; id: string } | { kind: 'yes'; item: number; thread: string; tool: string; /** They asked for changes: the card that comes next in its place counts. */ revised?: boolean };
/**
 * What they asked to happen one step after another once something comes, each step in their words. `next` is the step
 * that runs next. `run` counts the times it was set off, so what an earlier time left behind does nothing.
 */
export type Chain = {
  id: string; thread: string; at: number; /** What sets it off, as they care about it. */ when: string; steps: string[]; next: number; run: number;
  /** Set off again each time: by a watch, or a reminder that comes again. */ again: boolean; waits?: Waits; /** When a step last ran. */ ran?: number;
};
/**
 * Something it asked someone for them: the message waits for their Send, and `watch` looks for the answer once it went.
 * Once answered or ended it is kept a while to be seen, and its watch is gone.
 */
export type Ask = {
  id: string; who: string; question: string; watch: string; at: number;
  /** Where it was asked, and the tool that sends its message. */ thread?: string; tool?: string;
  /** The card its message waits on. */ card?: number;
  /** They asked for changes: the card written again in its place takes over. */ revised?: boolean;
  /** When their Send went. */ sent?: number;
  /** What they were told when the answer came, and when. */ answer?: string; answered?: number;
  /** Why it stopped without an answer. */ ended?: string;
};
export type Entry = { id: string; at: number; title: string; detail: string; state: 'done' | 'failed'; thread?: string };
/** `before` and `after` are what a watched app said; `key` keeps one of a kind. */
/** `ask`: what it says is a question for the person, kept as one once it is said. */
export type News = { key: string; at: number; thread: string; about: string; title: string; ask?: boolean; call?: boolean; /** A step of a chain is to run: run 0 sets it off anew. */ chain?: { id: string; run: number } } & ({ before: string; after: string } | { trigger: string });
export type Held = { thread: string; text: string; at?: number; how?: 'call' | 'ping'; ask?: boolean; /** News of a watch: not counted among what it says unasked. */ watched?: boolean };
/** How often it has called them on a day: `times` without being asked to, `asked` about what they told it to watch. */
export type Rang = { day: number; times: number; asked?: number };
/**
 * Something that could not reach the model for want of a connection, kept until it can. `id` is the reply that waits for
 * it, `mine` the person's message. A voice note is heard and files are read when it goes, unless that was done already.
 * `hidden`: not something they said, but what came of something they did, such as a yes on a card, to be told.
 */
export type Outgoing = {
  id: string; thread: string; text: string; at: number; mine?: string; voice?: VoiceNote; files?: KeptFile[];
  /** They are on a call, or sent their voice. */ spoken?: boolean; /** The language it answers aloud in, once known. */ aloud?: string;
  hidden?: { text: string; outside: 0 | Outside; cards?: Card[] };
};
/** A shared bot the person took in, as its file, under the name they gave it. */
export type BotFact = { id: string; owner: string; part: 'life' | 'code'; text: string; about: string };
export type BotStyle = { hue?: 'work' | 'watch' | 'time' | 'warning' | 'success'; place?: 'pc' | 'cloud' | 'auto'; behavior?: 'concise' | 'thorough' | 'adaptive' | 'playful' | 'natural'; voice?: 'default' | 'male' | 'female' };
export type KeptBot = BotStyle & { apps?: string[]; id?: string; mother?: string; thread?: string; name: string; at: number; dna: string };
/** A kept bot it speaks as now: its name and persona, and the model and language it had before, to go back to. */
export type Wearing = { name: string; persona: string; at: number; before: { model: string; language: string } };

export type World = {
  /** Whose this is. `null` while nobody has signed in. */
  owner: string | null;
  threads: Thread[];
  listed: Listed[];
  current: string | null;
  works: Work[];
  rang?: Rang;
  /** How they last started coding work, offered first the next time. */
  picks?: Picks;
  questions: Question[];
  waiting: { next: number; items: (Needs & { thread?: string; why?: string; files?: KeptFile[]; earlier?: string })[] };
  curious: { open: string | null; known: Record<string, string | null> };
  reminders: Reminder[];
  /** Reminders that wait for a place instead of a time. */
  placed: Placed[];
  /** Places they named, such as home and work. Where they are stays on the phone; only the names go to the model. */
  named: NamedPlace[];
  watches: Watch[];
  /** What they said should or should not ring them, in their words. */
  reach: string[];
  /** What it last told them about, in the words they asked with. */
  told?: string;
  /** What they asked to happen one after another. */
  chains: Chain[];
  /** What it asked others for them, and watches for the answer to. */
  asks: Ask[];
  log: Entry[];
  held: Held[];
  /** What the person said that could not reach the model for want of a connection, oldest first. */
  outbox: Outgoing[];
  /** What happened that it has not thought about yet: it waits for a connection, or for tomorrow. */
  news: News[];
  /** Lines of the person's that no facts were drawn from yet. */
  unread: string[];
  /** Their own names and words, which hearing may spell wrong: their dictionary. */
  words: string[];
  /** Every change to memory made from this phone, with why: its history. */
  history: Commit[];
  /** Conversations where something is tried out: what is said there holds only there, until it is kept. */
  whatIfs: WhatIf[];
  /** Who owes whom, from what they told it: open, and lately paid back. */
  owes: Owed[];
  /** Other people's bots met so far: who, how to reach them, and what was said. */
  bots: Pal[];
  /** App tools met so far, sorted by whether they only read. */
  tools: { read: string[]; act: string[] };
  /** App tools the person took away, as the bot's rules name them. Nothing runs or watches them until they allow it again. */
  revoked: string[];
  /** Watches stopped when their tool was taken away, offered back once it is allowed. */
  parked: Watch[];
  paused: boolean;
  /** How to show what a tool gives, where its shape did not say: paths into its result, by tool. */
  views: Record<string, Mapping>;
  /** As `Ledger.save` wrote it. What cannot be read stops everything unasked until the person starts it over. */
  ledger: string | null;
  /** What it got ready overnight, for the latest morning. */
  ahead?: Prepared;
  /** The day of the last morning look. */
  morning: number;
  /** The day it last looked back at how it did, in the evening. */
  review: number;
  /** When this phone first saw the account: what ended before is not news. */
  since: number;
  /** Copies of bots shared with them. They do not run; what the person chose of one runs as this bot. */
  management?: { actor: string; thread: string; action: string; target: string; name: string; value: string };
  retiredThreads?: string[];
  promptDrafts?: { thread: string; actor: string; target: string; instructions: string }[];
  botFacts?: BotFact[];
  primeStyle?: BotStyle;
  primeThread?: string;
  primeInstructions?: string;
  keptBots: KeptBot[];
  /** The kept bot it speaks as, chosen by the person. `null`: itself. */
  wearing: Wearing | null;
};

/** What is kept once `id` is stopped: a reminder, a watch, or something asked for them with the watch for its answer. */
export function stopped(world: World, id: string): Pick<World, 'reminders' | 'watches' | 'asks'> {
  const asks = world.asks.filter((a) => a.id !== id && a.watch !== id);
  const gone = new Set([id, ...world.asks.filter((a) => !asks.includes(a)).map((a) => a.watch)]);
  return { reminders: world.reminders.filter((r) => r.id !== id), watches: world.watches.filter((w) => !gone.has(w.id)), asks };
}

export const empty = (): World => ({
  owner: null, threads: [], listed: [], current: null, works: [], questions: [], waiting: { next: 0, items: [] }, curious: { open: null, known: {} },
  reminders: [], placed: [], named: [], watches: [], chains: [], asks: [], reach: [], log: [], held: [], outbox: [], news: [], unread: [], words: [], tools: { read: [], act: [] }, views: {}, bots: [], keptBots: [], wearing: null, owes: [], history: [], whatIfs: [], revoked: [], parked: [], paused: false, ledger: null, morning: 0, review: 0, since: 0,
});

/** This many conversations are kept on the phone, readable without a connection. */
export const MOST_THREADS = 30;
export const MOST_MESSAGES = 300;
const FILE = 'world.json';
const fileOf = (id: string) => `thread-${id}.json`;

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null);
const parse = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
};
const texts = (value: unknown) => (Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []);

function thread(text: string | null): Thread | null {
  const saved = fields(parse(text));
  if (!saved || typeof saved.id !== 'string' || !Array.isArray(saved.messages)) return null;
  const messages = (saved.messages as Message[]).filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string');
  return {
    ...(saved as Thread),
    title: typeof saved.title === 'string' ? saved.title : '',
    at: Number(saved.at) || 0,
    rev: Number(saved.rev) || 0,
    // A turn that was under way when the app closed did not finish. A job goes on without the phone.
    messages: messages.map(({ cards: had, ...m }): Message => (had ? { ...m, cards: cards(had) } : m)).map((m) => (m.streaming && !m.job ? { ...m, streaming: false, doing: undefined, failed: true, text: m.text || 'The app closed before I finished.' } : m)),
  };
}

/** What was saved. A part that is missing or damaged starts empty and the rest is kept, except the ledger. */
export async function load(disk: Disk): Promise<World> {
  const world = empty();
  const saved = fields(parse(await disk.read(FILE)));
  if (!saved) return world;
  for (const key of ['listed', 'works', 'questions', 'reminders', 'watches', 'asks', 'log', 'held', 'news', 'parked', 'keptBots'] as const) {
    if (Array.isArray(saved[key])) (world[key] as unknown[]) = (saved[key] as unknown[]).filter((x) => fields(x));
  }
  if (Array.isArray(saved.chains)) world.chains = (saved.chains as unknown[]).filter((c): c is Chain => !!fields(c) && typeof (c as Chain).id === 'string' && Array.isArray((c as Chain).steps)).map((c) => ({ ...c, steps: texts(c.steps), next: Number(c.next) || 0, run: Number(c.run) || 0 }));
  if (Array.isArray(saved.placed)) world.placed = (saved.placed as Placed[]).filter((p) => fields(p) && typeof p.id === 'string' && typeof p.text === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.radius));
  if (Array.isArray(saved.named)) world.named = (saved.named as NamedPlace[]).filter((p) => fields(p) && typeof p.name === 'string' && !!p.name && typeof p.label === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (Array.isArray(saved.outbox)) world.outbox = (saved.outbox as Outgoing[]).filter((o) => fields(o) && typeof o.id === 'string' && typeof o.thread === 'string' && typeof o.text === 'string').map(({ hidden, ...o }) => (fields(hidden) && typeof hidden!.text === 'string' ? { ...o, hidden: { text: hidden!.text, outside: hidden!.outside === 1 || hidden!.outside === 2 ? hidden!.outside : 0, ...(hidden!.cards ? { cards: cards(hidden!.cards) } : {}) } } : o));
  world.unread = texts(saved.unread);
  world.views = (fields(saved.views) ?? {}) as World['views'];
  world.reach = texts(saved.reach);
  if (typeof saved.told === 'string') world.told = saved.told;
  world.words = texts(saved.words);
  world.history = commits(saved.history);
  world.whatIfs = whatIfs(saved.whatIfs);
  world.owes = owedList(saved.owes);
  world.bots = palList(saved.bots);
  const tools = fields(saved.tools);
  world.tools = { read: texts(tools?.read), act: texts(tools?.act) };
  world.revoked = texts(saved.revoked);
  const waiting = fields(saved.waiting);
  if (waiting && typeof waiting.next === 'number' && Array.isArray(waiting.items)) world.waiting = waiting as World['waiting'];
  const curious = fields(saved.curious);
  if (curious && fields(curious.known)) world.curious = { open: typeof curious.open === 'string' ? curious.open : null, known: curious.known as Record<string, string | null> };
  const picks = fields(saved.picks);
  if (picks && typeof fields(picks.choice)?.model === 'string' && typeof picks.mode === 'string') world.picks = picks as Picks;
  world.owner = typeof saved.owner === 'string' ? saved.owner : null;
  world.paused = saved.paused === true;
  const rang = fields(saved.rang);
  if (rang) world.rang = { day: Number(rang.day) || 0, times: Number(rang.times) || 0, asked: Number(rang.asked) || 0 };
  world.morning = Number(saved.morning) || 0;
  const made = fields(saved.ahead);
  if (made && typeof made.day === 'number' && Array.isArray(made.answers)) {
    const answers = made.answers.filter((a) => typeof fields(a)?.ask === 'string' && typeof fields(a)?.text === 'string') as Prepared['answers'];
    world.ahead = { day: made.day, answers, cards: Number(made.cards) || 0 };
  }
  world.review = Number(saved.review) || 0;
  world.since = Number(saved.since) || 0;
  if (Array.isArray(saved.promptDrafts)) world.promptDrafts = saved.promptDrafts.filter((d) =>
    d && typeof d.thread === 'string' && typeof d.actor === 'string' && typeof d.target === 'string' &&
    typeof d.instructions === 'string' && d.instructions.length <= 2000);
  world.retiredThreads = texts(saved.retiredThreads);
  if (Array.isArray(saved.botFacts)) world.botFacts = saved.botFacts.filter((f) =>
    f && typeof f.id === 'string' && typeof f.owner === 'string' && typeof f.about === 'string' &&
    typeof f.text === 'string' && (f.part === 'life' || f.part === 'code'));
  if (fields(saved.primeStyle)) world.primeStyle = saved.primeStyle as BotStyle;
  if (typeof saved.primeThread === 'string' && saved.primeThread) world.primeThread = saved.primeThread;
  if (typeof saved.primeInstructions === 'string') world.primeInstructions = saved.primeInstructions.slice(0, 2000);
  const wearing = fields(saved.wearing);
  const before = fields(wearing?.before);
  const line = (value: unknown) => (typeof value === 'string' ? value : '');
  if (wearing && before && line(wearing.name)) {
    world.wearing = { name: line(wearing.name), persona: line(wearing.persona), at: Number(wearing.at) || 0, before: { model: line(before.model), language: line(before.language) } };
  }
  // Kept even when it is not text, so that it is found unreadable and not taken for a first day.
  world.ledger = saved.ledger === null || saved.ledger === undefined ? null : String(saved.ledger);
  const all = await Promise.all(texts(saved.threads).map(async (id) => thread(await disk.read(fileOf(id)).catch(() => null))));
  world.threads = all.filter((t) => t !== null);
  const pending = fields(saved.management);
  if (pending) {
    const { actor, thread, target, action, name, value } = pending;
    if (typeof thread === 'string' && world.threads.some((t) => t.id === thread) && !world.retiredThreads?.includes(thread) &&
        typeof actor === 'string' && actor === (world.keptBots.find((b) => b.thread === thread)?.id ?? 'prime') &&
        typeof target === 'string' && typeof name === 'string' && name.trim() && name.length <= 64 &&
        typeof value === 'string' && value.length <= 2000 && typeof action === 'string' &&
        (action === 'create' ? !target && value.trim() :
          world.keptBots.some((b) => b.id === target && b.name === name) &&
          (action === 'retire' || action === 'rename' ||
            (actor === 'prime' && ['grant', 'revoke'].includes(action) && /^[a-z0-9_]+$/.test(value))))) {
      world.management = { actor, thread, target, action, name, value };
    }
  }
  if (typeof saved.current === 'string' && world.threads.some((t) => t.id === saved.current)) world.current = saved.current;
  // Work that never got to a computer is not going on anywhere.
  world.works = world.works.map((w) => (w.state === 'running' && !w.job ? { ...w, state: 'failed' } : w));
  return world;
}

/** Writes what changed since the last time: a long conversation is not written again for a word said in another. */
export function saver(disk: Disk, first: World) {
  let was = first;
  let busy: Promise<void> = Promise.resolve();
  return (world: World): Promise<void> => {
    busy = busy.catch(() => {}).then(async () => {
      if (world === was) return;
      const before = new Map(was.threads.map((t) => [t.id, t]));
      await Promise.all(world.threads.filter((t) => before.get(t.id) !== t).map((t) => disk.write(fileOf(t.id), JSON.stringify(t))));
      await disk.write(FILE, JSON.stringify({ ...world, threads: world.threads.map((t) => t.id) }));
      const now = new Set(world.threads.map((t) => t.id));
      await Promise.all([...before.keys()].filter((id) => !now.has(id)).map((id) => disk.remove(fileOf(id))));
      was = world;
    });
    return busy;
  };
}
