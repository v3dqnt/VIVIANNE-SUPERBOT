import { Ledger } from '../bot/ledger';
import { Waiting } from '../bot/needs_you';
import type { Json } from '../bot/rust';
import type { Bot as Computers } from '../client/bot';
import type { FileToSend, KeptFile, Message, VoiceNote } from '../client/types';
import type { ChatStore } from '../logic/chatStore';
import type { Composio } from './composio';
import type { Web } from './web';
import type { Disk } from './disk';
import type { MemoryClient } from './memory';
import type { Places } from './places';
import type { Bytes, Sarvam } from './sarvam';
import { type AccountThreads, unsent } from './threads';
import { empty, type Entry, load, MOST_MESSAGES, MOST_THREADS, type Placed, type Reminder, saver, type Thread, type World } from './world';

/** `call`: ring them. Asked for, it rings at any hour; for something urgent, only while they are up. */
export type Note = { title: string; body: string; thread: string; call?: 'asked' | 'urgent' };
/** What the phone has and the person set, asked each time since it can change. */
export type Deps = {
  /** Who is signed in. Their account and memory are used only while this phone's world is theirs. */
  user(): string | null;
  /** Their name as their account shows it, for what it signs for them, such as a message to another bot. */
  ownerName?(): string | null;
  /** This phone's signing key, for what it signs for them. `null`: nobody is signed in. */
  signer?(): Promise<{ key: string; sign(words: string): string } | null>;
  disk: Disk;
  uuid: () => string;
  now: () => number;
  /** The conversation on the screen. */
  chat: ChatStore;
  sarvam(): Sarvam | null;
  /** The model it thinks with: one of Sarvam's. */
  brain(): string;
  apps(): Composio | null;
  web(): Web | null;
  places: Places;
  /** Where the phone is, asked for only when something near them is wanted. `null`: not allowed, or not found. */
  where(): Promise<{ lat: number; lon: number } | null>;
  computers(): Computers | null;
  memory(): MemoryClient | null;
  account(): AccountThreads | null;
  /** The language it speaks. Empty: the one it is spoken to in. */
  language(): string;
  /** Whether it acts without asking in turns the person started. */
  auto(): boolean;
  /** Whether it looks back at the day each evening and asks about one change. */
  review(): boolean;
  /** How many model requests it may spend unasked in a day. */
  steps(): number;
  sound(note: VoiceNote): Promise<Bytes>;
  /** A file picked earlier, to be read again. */
  file(kept: KeptFile): FileToSend;
  notify(note: Note): void;
  /** The reminders as they are now, for the phone to ring even when the app is closed. */
  schedule(reminders: Reminder[]): void;
  /** The places it waits for, for the phone to watch even when the app is closed. Without it, it looks when it ticks. */
  fence?(placed: Placed[]): void;
  /** The thread the person is looking at right now. */
  looking(): string | null;
  /** Changes the model it thinks with or the language it speaks, as the person does in Settings. Missing: neither changes here. */
  choose?(part: { brain?: string; language?: string }): void;
};

/** Enough for the week Activity shows. */
const MOST_LOG = 400;
const SAVE_MS = 300;

/** The day and minute where the person is, as the bot's rules count them. */
export function clockOf(at: number): { day: number; minute: number } {
  const local = at - new Date(at).getTimezoneOffset() * 60_000;
  return { day: Math.floor(local / 86_400_000), minute: Math.floor((local % 86_400_000) / 60_000) };
}

/** What everything the assistant does shares: its world, the messages in it, and its limits. */
export async function openDesk(given: Deps, fresh = false) {
  let world = await load(given.disk);
  const write = saver(given.disk, world);
  // What another person left is not shown, and goes from the disk with the first write.
  if (fresh || (world.owner && given.user() && world.owner !== given.user())) world = empty();
  let closed = false;
  const mine = () => !closed && !!world.owner && world.owner === given.user();
  const deps: Deps = {
    ...given,
    account: () => (mine() ? given.account() : null),
    memory: () => (mine() ? given.memory() : null),
    computers: () => (mine() ? given.computers() : null),
    ownerName: () => (mine() ? (given.ownerName?.() ?? null) : null),
    signer: async () => (mine() ? ((await given.signer?.()) ?? null) : null),
    sarvam: () => (closed ? null : given.sarvam()),
    apps: () => (closed ? null : given.apps()),
    web: () => (closed ? null : given.web()),
    notify: (note) => void (closed || given.notify(note)),
    schedule: (reminders) => void (closed || given.schedule(reminders)),
    fence: (placed) => void (closed || given.fence?.(placed)),
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function set(part: Partial<World>) {
    if (closed) return;
    world = { ...world, ...part };
    if (part.placed) deps.fence?.(world.placed);
    timer ??= setTimeout(() => void save().catch(() => {}), SAVE_MS);
    listeners.forEach((run) => run());
  }
  /** Now, for what must not be lost or done twice. */
  function save(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (closed) return Promise.resolve();
    return write(world);
  }

  const thread = (id: string) => world.threads.find((t) => t.id === id);
  const change = (id: string, make: (t: Thread) => Thread) => set({ threads: world.threads.map((t) => (t.id === id ? make(t) : t)) });

  /** The oldest that are safe in the account go, so the phone does not fill up. */
  function room(threads: Thread[]): Thread[] {
    if (threads.length <= MOST_THREADS) return threads;
    const busy = new Set([world.current, ...world.works.filter((w) => w.state === 'running').map((w) => w.thread)]);
    const spare = threads.filter((t) => t.rev > 0 && !busy.has(t.id) && !unsent(t).length).sort((a, b) => a.at - b.at);
    const go = new Set(spare.slice(0, threads.length - MOST_THREADS).map((t) => t.id));
    return threads.filter((t) => !go.has(t.id));
  }

  function put(one: Thread) {
    const others = world.threads.filter((t) => t.id !== one.id);
    set({ threads: room([...others, one]) });
    if (!closed && one.id === world.current) deps.chat.reset(one.messages);
  }

  function open(id: string | null) {
    set({ current: id });
    deps.chat.reset((id && thread(id)?.messages) || []);
  }

  /** The conversation on the screen, made when there is none. */
  function here(): string {
    if (world.current && thread(world.current)) return world.current;
    const id = deps.uuid();
    set({ threads: room([...world.threads, { id, title: '', at: deps.now(), rev: 0, messages: [] }]), current: id });
    return id;
  }

  function add(id: string, message: Message): Message {
    change(id, (t) => ({
      ...t,
      at: message.at,
      title: t.title || (message.from === 'you' ? message.text.replace(/\s+/g, ' ').trim().slice(0, 80) : ''),
      messages: [...t.messages, message].slice(-MOST_MESSAGES),
    }));
    if (!closed && id === world.current) deps.chat.add(message);
    return message;
  }

  function patch(id: string, message: string, part: Partial<Message>) {
    change(id, (t) => ({ ...t, messages: t.messages.map((m) => (m.id === message ? { ...m, ...part } : m)) }));
    if (!closed && id === world.current) deps.chat.patch(message, part);
  }

  const say = (id: string, text: string, more: Partial<Message> = {}) => add(id, { id: deps.uuid(), from: 'bot', text, at: deps.now(), ...more });
  const log = (title: string, detail: string, state: Entry['state'] = 'done', id?: string) =>
    set({ log: [{ id: deps.uuid(), at: deps.now(), title, detail, state, ...(id ? { thread: id } : {}) }, ...world.log].slice(0, MOST_LOG) });

  /** `null`: today's limits cannot be read, so nothing is done unasked. */
  function limits<T>(ask: (ledger: Ledger, day: number, minute: number) => T): T | null {
    let ledger: Ledger;
    try {
      ledger = Ledger.load(world.ledger);
    } catch {
      return null;
    }
    const { day, minute } = clockOf(deps.now());
    const result = ask(ledger, day, minute);
    const saved = ledger.save();
    if (saved !== world.ledger) set({ ledger: saved });
    return result;
  }

  /** A call that waits for the person's yes. Gives the card's number. */
  function needs(tool: string, args: Json, id: string, why: string, files: FileToSend[] = [], earlier = '', silent = false): number {
    const waiting = new Waiting(world.waiting.next, [...world.waiting.items]);
    const made = waiting.ask('superbot', tool, args, deps.now());
    const kept = files.flatMap(({ name, size, path }) => (path ? [{ name, size, path }] : []));
    const items = waiting.open().map((n) => (n.id === made ? { ...n, thread: id, why, ...(kept.length ? { files: kept } : {}), ...(earlier ? { earlier } : {}) } : n));
    set({ waiting: { next: made, items } });
    if (!silent && deps.looking() !== id) deps.notify({ title: 'Superbot needs a yes', body: why || 'Something waits for you.', thread: id });
    return made;
  }

  /** The call the person said yes to. It is gone afterwards, so a second tap finds nothing. */
  function approved(id: number): World['waiting']['items'][number] | null {
    const items = [...world.waiting.items];
    const waiting = new Waiting(world.waiting.next, items);
    const owner = world.owner ?? 'this phone';
    const found = waiting.approve(id, owner, owner, deps.now());
    set({ waiting: { next: world.waiting.next, items } });
    return found;
  }

  if (given.user() && !world.owner) world = { ...world, owner: given.user() };
  deps.chat.reset(world.threads.find((t) => t.id === world.current)?.messages ?? []);
  return {
    deps, set, save, thread, change, put, open, here, add, patch, say, log, limits, needs, approved,
    world: () => world,
    closed: () => closed,
    /** From here on nothing that is still under way changes or shows anything. */
    async close() {
      clearTimeout(timer);
      const last = write(world);
      closed = true;
      listeners.clear();
      await last.catch(() => {});
    },
    subscribe(run: () => void) {
      listeners.add(run);
      return () => void listeners.delete(run);
    },
  };
}
export type Desk = Awaited<ReturnType<typeof openDesk>>;
